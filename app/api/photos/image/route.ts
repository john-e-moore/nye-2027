import { json, requireSession } from "@/app/photos/auth";
import { photoImage, UnreadablePhoto } from "@/app/photos/storage";

export async function GET(request: Request) {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;

  const key = new URL(request.url).searchParams.get("key") ?? "";
  try {
    const image = await photoImage(key);
    if (!image) return json({ error: "Photo not found." }, 404);
    return new Response(image, {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof UnreadablePhoto) return json({ error: "Preview unavailable." }, 422);
    throw error;
  }
}
