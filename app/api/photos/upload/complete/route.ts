import { revalidateTag } from "next/cache";
import { json, readBody, requireSession } from "@/app/photos/auth";
import { storageUnavailable } from "@/app/photos/storage-error";
import { publishPhoto, slideshowCacheTag, UnreadablePhoto } from "@/app/photos/storage";

export async function POST(request: Request) {
  const unauthorized = await requireSession("guest");
  if (unauthorized) return unauthorized;
  const body = await readBody(request);
  if (typeof body?.pathname !== "string") return json({ error: "Choose a photo to upload." }, 400);

  try {
    const result = await publishPhoto(body.pathname);
    if (result === "published") {
      revalidateTag(slideshowCacheTag, { expire: 0 });
      return json({ ok: true });
    }
    if (result === "removed") return json({ error: "The host removed this photo." }, 410);
    if (result === "missing") return json({ error: "The upload expired. Please try again." }, 404);
    return json({ error: "Invalid photo upload." }, 400);
  } catch (error) {
    if (error instanceof UnreadablePhoto) {
      return json({ error: "This file couldn’t be opened as a supported photo." }, 422);
    }
    const unavailable = storageUnavailable(error);
    if (unavailable) return unavailable;
    throw error;
  }
}
