import { del, get, head, list, put, BlobNotFoundError, type ListBlobResultBlob } from "@vercel/blob";
import { isPhotoExtension, maxPhotoBytes } from "./formats";
import { toJpeg } from "./to-jpeg";

const removedPhoto = "x";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function options() {
  return { token: process.env.PHOTO_BLOB_READ_WRITE_TOKEN! };
}

function privateOptions() {
  return { ...options(), access: "private" as const };
}

function reviewedPath(id: string) {
  return `reviewed/${id}`;
}

export function isPhotoId(id: string) {
  return uuidPattern.test(id);
}

export function pendingId(filename: string) {
  const [id, extension, extra] = filename.split(".");
  if (extra === undefined && isPhotoId(id) && extension && isPhotoExtension(extension)) return id;
}

async function listPhotos(prefix: string) {
  const photos: ListBlobResultBlob[] = [];
  let cursor: string | undefined;
  do {
    const result = await list({ ...options(), prefix, cursor, limit: 1000 });
    photos.push(...result.blobs);
    cursor = result.hasMore ? result.cursor : undefined;
  } while (cursor);
  return photos.sort((a, b) =>
    a.uploadedAt.getTime() - b.uploadedAt.getTime() || a.pathname.localeCompare(b.pathname));
}

export async function pendingPhotos() {
  const [pending, reviewed] = await Promise.all([listPhotos("pending/"), listPhotos("reviewed/")]);
  const decisions = new Set(reviewed.map((photo) => photo.pathname.slice("reviewed/".length)));
  return pending.reverse().flatMap((photo) => {
    const filename = photo.pathname.slice("pending/".length);
    const id = pendingId(filename);
    return id && !decisions.has(id) ? [{ filename, uploadedAt: photo.uploadedAt.toISOString() }] : [];
  });
}

export async function approvedPhotos() {
  return (await listPhotos("reviewed/")).flatMap((photo) => {
    const id = photo.pathname.slice("reviewed/".length);
    return isPhotoId(id) && photo.size > removedPhoto.length ? [id] : [];
  });
}

export class UnreadablePhoto extends Error {}

export async function pendingJpeg(filename: string, width: number) {
  const result = await get(`pending/${filename}`, { ...privateOptions(), useCache: false });
  if (result?.statusCode !== 200) return null;
  if (result.blob.size > maxPhotoBytes) {
    await result.stream.cancel();
    throw new UnreadablePhoto();
  }

  const input = Buffer.from(await new Response(result.stream).arrayBuffer());
  try {
    return await toJpeg(input, width);
  } catch {
    throw new UnreadablePhoto();
  }
}

async function hasDecision(pathname: string) {
  try {
    await head(pathname, options());
    return true;
  } catch (error) {
    if (error instanceof BlobNotFoundError) return false;
    throw error;
  }
}

export async function reviewPhoto(id: string, filename: string, approve: boolean) {
  const destination = reviewedPath(id);
  const source = `pending/${filename}`;
  if (!(await hasDecision(destination))) {
    const body = approve ? await pendingJpeg(filename, 2560) : removedPhoto;
    if (body === null) return false;

    // One immutable key records the first review decision, including concurrent reviews.
    try {
      await put(destination, body, {
        ...privateOptions(),
        allowOverwrite: false,
        contentType: approve ? "image/jpeg" : "text/plain",
      });
    } catch (error) {
      if (!(await hasDecision(destination))) throw error;
    }
  }

  // The decision stays in effect even if removing the original needs a retry.
  try {
    await del(source, options());
  } catch (error) {
    console.error("Could not remove reviewed photo original", error);
  }
  return true;
}

export async function approvedImage(id: string) {
  const result = await get(reviewedPath(id), privateOptions());
  if (result?.statusCode !== 200) return null;
  if (result.blob.contentType === "image/jpeg") return result.stream;
  await result.stream.cancel();
  return null;
}
