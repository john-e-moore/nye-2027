import { del, get, head, list, put, BlobNotFoundError, type ListBlobResultBlob } from "@vercel/blob";
import { cacheLife, cacheTag } from "next/cache";
import { isPhotoExtension, maxPhotoBytes } from "./formats";
import { uploaderName, uuidPattern, type ManagedPhoto } from "./photo";
import { toJpeg } from "./to-jpeg";

const removedPhoto = "x";
const encodedNamePattern = /^[A-Za-z0-9_-]{1,240}$/;

function options() {
  return { token: process.env.PHOTO_BLOB_READ_WRITE_TOKEN! };
}

function privateOptions() {
  return { ...options(), access: "private" as const };
}

function namedPhoto(key: string, folder: "gallery" | "incoming") {
  const [directory, id, filename, extra] = key.split("/");
  if (directory !== folder || extra !== undefined || !uuidPattern.test(id) || !filename) return null;

  const [encoded, extension, suffix] = filename.split(".");
  if (!encodedNamePattern.test(encoded) || suffix !== undefined || !extension ||
      (folder === "gallery" ? extension !== "jpg" : !isPhotoExtension(extension))) return null;

  const name = uploaderName(Buffer.from(encoded, "base64url").toString("utf8"));
  if (!name || Buffer.from(name).toString("base64url") !== encoded) return null;
  return { id, encoded, name };
}

function legacyId(key: string, folder: "pending" | "reviewed") {
  const [prefix, filename, extra] = key.split("/");
  if (prefix !== folder || extra !== undefined || !filename) return null;
  const [id, extension, suffix] = filename.split(".");
  if (!uuidPattern.test(id) || suffix !== undefined) return null;
  return (folder === "pending" ? extension && isPhotoExtension(extension) : extension === undefined) ? id : null;
}

function displayKey(key: string) {
  return Boolean(namedPhoto(key, "gallery") || legacyId(key, "reviewed"));
}

async function listPhotos(prefix: string) {
  const photos: ListBlobResultBlob[] = [];
  let cursor: string | undefined;
  do {
    const result = await list({ ...options(), prefix, cursor, limit: 1000 });
    photos.push(...result.blobs);
    cursor = result.hasMore ? result.cursor : undefined;
  } while (cursor);
  return photos;
}

function galleryEntries(blobs: ListBlobResultBlob[]): ManagedPhoto[] {
  return blobs.flatMap(({ pathname: key, size, uploadedAt }) => {
    const named = namedPhoto(key, "gallery");
    if (size <= removedPhoto.length || (!named && !legacyId(key, "reviewed"))) return [];
    return [{ key, uploader: named?.name ?? null, uploadedAt: uploadedAt.toISOString() }];
  });
}

function chronological(a: ManagedPhoto, b: ManagedPhoto) {
  return a.uploadedAt.localeCompare(b.uploadedAt) || a.key.localeCompare(b.key);
}

export const slideshowCacheTag = "photo-slideshow";

export async function slideshowPhotos() {
  "use cache: remote";
  // Playback polls frequently, while app writes invalidate this cached list immediately.
  cacheLife({ stale: 30, revalidate: 300, expire: 600 });
  cacheTag(slideshowCacheTag);
  const [gallery, legacy] = await Promise.all([listPhotos("gallery/"), listPhotos("reviewed/")]);
  return galleryEntries([...gallery, ...legacy]).sort(chronological)
    .map(({ key, uploader }) => ({ key, uploader }));
}

export async function managedPhotos() {
  const [gallery, legacy, pending] = await Promise.all([
    listPhotos("gallery/"), listPhotos("reviewed/"), listPhotos("pending/"),
  ]);
  const reviewed = new Set(legacy.map(({ pathname }) => legacyId(pathname, "reviewed")));
  const earlier = pending.flatMap(({ pathname: key, uploadedAt }) => {
    const id = legacyId(key, "pending");
    return id && !reviewed.has(id)
      ? [{ key, uploader: null, uploadedAt: uploadedAt.toISOString(), earlierUpload: true }]
      : [];
  });
  return [...galleryEntries([...gallery, ...legacy]), ...earlier].sort(chronological).reverse();
}

export class UnreadablePhoto extends Error {}

async function readIncomingJpeg(key: string, width: number) {
  const result = await get(key, { ...privateOptions(), useCache: false });
  if (result?.statusCode !== 200) return null;
  if (result.blob.size > maxPhotoBytes) {
    await result.stream.cancel();
    throw new UnreadablePhoto("Choose a photo under 20 MB.");
  }

  const input = Buffer.from(await new Response(result.stream).arrayBuffer());
  if (input.length > maxPhotoBytes) throw new UnreadablePhoto("Choose a photo under 20 MB.");
  if (result.blob.size && input.length !== result.blob.size) throw new Error("Incomplete photo download");
  try {
    return await toJpeg(input, width);
  } catch (error) {
    if (error instanceof Error && /pixel limit|Photo is too large/i.test(error.message)) {
      throw new UnreadablePhoto("This photo exceeds 55 megapixels. Choose a lower-resolution copy.");
    }
    if (error instanceof Error && /out of memory|allocation failed|ENOMEM/i.test(error.message)) throw error;
    throw new UnreadablePhoto("Couldn’t open this image. Try saving a new copy as a JPEG.");
  }
}

async function photoMetadata(key: string) {
  try {
    return await head(key, options());
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    throw error;
  }
}

async function removeOriginal(key: string) {
  try {
    await del(key, options());
  } catch (error) {
    console.error("Could not remove original photo", error);
  }
}

export async function publishPhoto(key: string, recovery = false) {
  const incoming = namedPhoto(key, "incoming");
  if (!incoming) return "invalid";
  // The browser normally finishes first and removes the original.
  if (recovery && !(await photoMetadata(key))) return "missing";
  // The private JPEG key stores its uploader alongside the image without a separate record.
  const destination = `gallery/${incoming.id}/${incoming.encoded}.jpg`;

  let existing = await photoMetadata(destination);
  if (!existing) {
    let jpeg;
    try {
      jpeg = await readIncomingJpeg(key, 2560);
    } catch (error) {
      if (error instanceof UnreadablePhoto) await removeOriginal(key);
      throw error;
    }

    if (jpeg) {
      try {
        await put(destination, jpeg, { ...privateOptions(), allowOverwrite: false, contentType: "image/jpeg" });
        await removeOriginal(key);
        return "published";
      } catch (error) {
        existing = await photoMetadata(destination);
        if (!existing) throw error;
      }
    } else {
      // A concurrent request may have published and deleted the original.
      existing = await photoMetadata(destination);
    }
  }

  if (!existing) return "missing";
  await removeOriginal(key);
  return existing.contentType === "image/jpeg" ? "published" : "removed";
}

export async function removePhoto(key: string) {
  const pendingId = legacyId(key, "pending");
  if (pendingId) {
    const destination = `reviewed/${pendingId}`;
    if (!(await photoMetadata(key))) return false;
    await put(destination, removedPhoto, { ...privateOptions(), allowOverwrite: true, contentType: "text/plain" });
    await removeOriginal(key);
    return true;
  }
  if (!displayKey(key)) return false;

  const existing = await photoMetadata(key);
  if (!existing) return false;
  if (existing.contentType === "image/jpeg") {
    // Replacing the bytes also blocks a delayed completion request from restoring the photo.
    await put(key, removedPhoto, { ...privateOptions(), allowOverwrite: true, contentType: "text/plain" });
  }
  return true;
}

export async function photoImage(key: string) {
  const pendingId = legacyId(key, "pending");
  if (pendingId) {
    if (await photoMetadata(`reviewed/${pendingId}`)) return null;
    const buffer = await readIncomingJpeg(key, 640);
    return buffer ? new Uint8Array(buffer) : null;
  }
  if (!displayKey(key)) return null;

  const result = await get(key, { ...privateOptions(), useCache: false });
  if (result?.statusCode !== 200) return null;
  if (result.blob.contentType === "image/jpeg") return result.stream;
  await result.stream.cancel();
  return null;
}
