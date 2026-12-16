import { json, requireSession } from "@/app/photos/auth";
import { storageUnavailable } from "@/app/photos/storage-error";
import { slideshowPhotos } from "@/app/photos/storage";

export async function GET() {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;
  try {
    return json({ photos: await slideshowPhotos() });
  } catch (error) {
    const unavailable = storageUnavailable(error);
    if (unavailable) return unavailable;
    throw error;
  }
}
