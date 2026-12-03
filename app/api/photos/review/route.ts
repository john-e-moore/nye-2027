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
  const filename = body?.filename;
  const action = body?.action;
  if (typeof filename !== "string" || (action !== "approve" && action !== "remove")) {
    return json({ error: "Choose a photo and review action." }, 400);
  }

  const id = pendingId(filename);
  if (!id) return json({ error: "Invalid photo filename." }, 400);

  try {
    const found = await reviewPhoto(id, filename, action === "approve");
    if (!found) return json({ error: "This photo is no longer in the queue." }, 404);
    return json({ photos: await pendingPhotos() });
  } catch (error) {
    if (error instanceof UnreadablePhoto) {
      return json({ error: "This file couldn’t be opened as a supported photo. You can remove it from the queue." }, 422);
    }
    throw error;
  }
}
