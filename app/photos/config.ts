// Use a dedicated token so this feature never falls back to another Blob store.
export function photosEnabled() {
  return Boolean(
    process.env.VERCEL_ENV !== "production" &&
    process.env.PHOTO_BLOB_READ_WRITE_TOKEN &&
    process.env.PHOTO_PARTY_CODE &&
    process.env.PHOTO_HOST_PASSWORD &&
    process.env.PHOTO_SESSION_SECRET,
  );
}
