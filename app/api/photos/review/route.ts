import { json, readBody, requireSession } from "@/app/photos/auth";
import { pendingId, pendingPhotos, reviewPhoto, UnreadablePhoto } from "@/app/photos/storage";

export async function GET() {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;
  return json({ photos: await pendingPhotos() });
}

export async function POST(request: Request) {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;

  const body = await readBody(request);
  const id = typeof body?.filename === "string" ? pendingId(body.filename) : undefined;
  if (!id || (body.action !== "approve" && body.action !== "remove")) {
    return json({ error: "Choose a photo and review action." }, 400);
  }

  try {
    const found = await reviewPhoto(id, body.filename, body.action === "approve");
    if (!found) return json({ error: "This photo is no longer in the queue." }, 404);
    return json({ photos: await pendingPhotos() });
  } catch (error) {
    if (error instanceof UnreadablePhoto) {
      return json({ error: "This file couldn’t be opened as a supported photo. You can remove it from the queue." }, 422);
    }
    throw error;
  }
}
