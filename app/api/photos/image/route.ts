import { json, requireSession } from "@/app/photos/auth";
import { approvedImage, isPhotoId, pendingId, pendingJpeg, UnreadablePhoto } from "@/app/photos/storage";

export async function GET(request: Request) {
  const unauthorized = await requireSession("host");
  if (unauthorized) return unauthorized;

  const params = new URL(request.url).searchParams;
  const pending = params.get("pending") ?? "";
  const approved = params.get("approved") ?? "";

  try {
    const buffer = pendingId(pending) ? await pendingJpeg(pending, 640) : null;
    const image = buffer ? new Uint8Array(buffer) : isPhotoId(approved) ? await approvedImage(approved) : null;
    if (!image) return json({ error: "Photo not found." }, 404);
    return new Response(image, {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": pending ? "private, no-store" : "private, max-age=300",
      },
    });
  } catch (error) {
    if (error instanceof UnreadablePhoto) return json({ error: "Preview unavailable." }, 422);
    throw error;
  }
}
