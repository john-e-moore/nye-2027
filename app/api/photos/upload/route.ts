import { randomUUID } from "node:crypto";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { json, readBody, requireSession } from "@/app/photos/auth";
import { uploaderName, uuidPattern } from "@/app/photos/photo";
import { isPhotoExtension, maxPhotoBytes, photoTypes } from "@/app/photos/formats";

export async function POST(request: Request) {
  const unauthorized = await requireSession("guest");
  if (unauthorized) return unauthorized;
  const body = await readBody(request);
  if (typeof body?.extension !== "string" || !isPhotoExtension(body.extension)) {
    return json({ error: "Choose a supported image format." }, 400);
  }

  const name = uploaderName(body.name);
  if (!name) return json({ error: "Enter the name you’d like shown on the slideshow." }, 400);

  const encodedName = Buffer.from(name).toString("base64url");
  // Keep the same destination even when a delayed upload needs a fresh token.
  const id = body.retryId ?? randomUUID();
  if (typeof id !== "string" || !uuidPattern.test(id)) return json({ error: "Invalid upload ID." }, 400);
  const pathname = `incoming/${id}/${encodedName}.${body.extension}`;
  const domain = process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const token = await generateClientTokenFromReadWriteToken({
    token: process.env.PHOTO_BLOB_READ_WRITE_TOKEN,
    pathname,
    allowedContentTypes: [photoTypes[body.extension]],
    maximumSizeInBytes: maxPhotoBytes,
    validUntil: Date.now() + 10 * 60 * 1000,
    addRandomSuffix: false,
    allowOverwrite: false,
    ttlDays: 1,
    onUploadCompleted: domain ? {
      callbackUrl: `https://${domain}/api/photos/upload/recover`,
      tokenPayload: pathname,
    } : undefined,
  });
  return json({ id, pathname, token });
}
