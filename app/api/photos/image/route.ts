import { json, requireSession } from "@/app/photos/auth";
import { storageUnavailable } from "@/app/photos/storage-error";
import { photoImage, UnreadablePhoto } from "@/app/photos/storage";

export async function GET(request: Request) {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;

  const params = new URL(request.url).searchParams;
  const key = params.get("key") ?? "";
  try {
    const image = await photoImage(key);
    if (!image) return json({ error: "Photo not found." }, 404);
    return new Response(image, {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": params.has("playback") ? "private, max-age=600" : "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof UnreadablePhoto) return json({ error: "Preview unavailable." }, 422);
    const unavailable = storageUnavailable(error);
    if (unavailable) return unavailable;
    throw error;
  }
}
