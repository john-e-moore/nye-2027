import { BlobError, BlobStoreSuspendedError } from "@vercel/blob";
import { json } from "./auth";

export function storageUnavailable(error: unknown) {
  if (error instanceof BlobStoreSuspendedError) {
    return json({ error: "Vercel has suspended photo storage. Photos are unavailable until access is restored." }, 503);
  }
  // Private Blob downloads can report a bare HTTP 403 instead of the suspension code.
  if (error instanceof BlobError && error.message.includes("Failed to fetch blob: 403")) {
    return json({ error: "Vercel is blocking access to photo storage." }, 503);
  }
}
