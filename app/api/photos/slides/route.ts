import { json, requireSession } from "@/app/photos/auth";
import { slideshowPhotos } from "@/app/photos/storage";

export async function GET() {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;
  return json({ photos: await slideshowPhotos() });
}
