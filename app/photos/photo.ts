export type SlideshowPhoto = { key: string; uploader: string | null };
export type ManagedPhoto = SlideshowPhoto & { uploadedAt: string; earlierUpload?: boolean };

export const maxUploaderLength = 60;
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function uploaderName(value: unknown) {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").trim().replace(/\s+/g, " ");
  return name.length && name.length <= maxUploaderLength &&
    !Array.from(name).some((character) => character.charCodeAt(0) < 32)
    ? name
    : null;
}

export function photoSource(key: string) {
  return `/api/photos/image?key=${encodeURIComponent(key)}`;
}
