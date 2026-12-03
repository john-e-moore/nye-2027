export const photoTypes = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  heic: "image/heic",
  heif: "image/heif",
} as const;

export type PhotoExtension = keyof typeof photoTypes;
export const maxPhotoBytes = 20 * 1024 * 1024;
export const maxBatchPhotos = 12;

export function isPhotoExtension(value: string): value is PhotoExtension {
  return Object.hasOwn(photoTypes, value);
}
