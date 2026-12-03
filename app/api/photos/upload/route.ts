import { randomUUID } from "node:crypto";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { json, readBody, requireSession } from "@/app/photos/auth";
import { isPhotoExtension, maxPhotoBytes, photoTypes } from "@/app/photos/formats";

export async function POST(request: Request) {
  const unauthorized = await requireSession("guest");
  if (unauthorized) return unauthorized;
  const body = await readBody(request);
  if (typeof body?.extension !== "string" || !isPhotoExtension(body.extension)) {
    return json({ error: "Choose a supported image format." }, 400);
  }

  const pathname = `pending/${randomUUID()}.${body.extension}`;
  const token = await generateClientTokenFromReadWriteToken({
    token: process.env.PHOTO_BLOB_READ_WRITE_TOKEN,
    pathname,
    allowedContentTypes: [photoTypes[body.extension]],
    maximumSizeInBytes: maxPhotoBytes,
    validUntil: Date.now() + 10 * 60 * 1000,
    addRandomSuffix: false,
    allowOverwrite: false,
  });
  return json({ pathname, token });
}
