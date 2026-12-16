import { revalidateTag } from "next/cache";
import { json, readBody, requireSession } from "@/app/photos/auth";
import { storageUnavailable } from "@/app/photos/storage-error";
import { managedPhotos, removePhoto, slideshowCacheTag } from "@/app/photos/storage";

export async function GET() {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;
  try {
    return json({ photos: await managedPhotos() });
  } catch (error) {
    const unavailable = storageUnavailable(error);
    if (unavailable) return unavailable;
    throw error;
  }
}

export async function POST(request: Request) {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;

  const body = await readBody(request);
  if (typeof body?.key !== "string") return json({ error: "Choose a photo to remove." }, 400);
  try {
    if (!(await removePhoto(body.key))) return json({ error: "This photo is no longer available." }, 404);
    revalidateTag(slideshowCacheTag, { expire: 0 });
    return json({ photos: await managedPhotos() });
  } catch (error) {
    const unavailable = storageUnavailable(error);
    if (unavailable) return unavailable;
    throw error;
  }
}
