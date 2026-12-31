import { setTimeout as delay } from "node:timers/promises";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { revalidateTag } from "next/cache";
import { json } from "@/app/photos/auth";
import { photosEnabled } from "@/app/photos/config";
import { publishPhoto, slideshowCacheTag, UnreadablePhoto } from "@/app/photos/storage";

// Blob can finish an upload even if the guest closes the page after sending it.
export async function POST(request: Request) {
  if (!photosEnabled()) return json({ error: "Photos are unavailable." }, 404);
  const body: HandleUploadBody | null = await request.json().catch(() => null);
  if (body?.type !== "blob.upload-completed") return json({ error: "Invalid event." }, 400);

  let pathname: string | undefined;
  try {
    await handleUpload({
      token: process.env.PHOTO_BLOB_READ_WRITE_TOKEN,
      request,
      body,
      onBeforeGenerateToken: async () => { throw new Error("Unexpected token request"); },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        if (blob.pathname === tokenPayload) pathname = blob.pathname;
      },
    });
  } catch {
    return json({ error: "Invalid upload notification." }, 400);
  }
  if (!pathname) return json({ error: "Invalid path." }, 400);

  // Give the normal completion request a head start to avoid converting twice.
  await delay(5000);
  try {
    if (await publishPhoto(pathname, true) === "published") {
      revalidateTag(slideshowCacheTag, { expire: 0 });
    }
  } catch (error) {
    // Blob retries server errors. An invalid image won't improve with another try.
    if (!(error instanceof UnreadablePhoto)) throw error;
  }
  return json({ ok: true });
}
