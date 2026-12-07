import { json, readBody, requireSession } from "@/app/photos/auth";
import { managedPhotos, removePhoto } from "@/app/photos/storage";

export async function GET() {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;
  return json({ photos: await managedPhotos() });
}

export async function POST(request: Request) {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;

  const body = await readBody(request);
  if (typeof body?.key !== "string") return json({ error: "Choose a photo to remove." }, 400);
  if (!(await removePhoto(body.key))) return json({ error: "This photo is no longer available." }, 404);
  return json({ photos: await managedPhotos() });
}
