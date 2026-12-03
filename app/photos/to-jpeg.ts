import sharp from "sharp";
import heic from "heic-decode";

const maxPixels = 55_000_000;
const rasterFormats = new Set(["jpeg", "png", "webp", "heif"]);

export async function toJpeg(input: Buffer, width: number) {
  let image = sharp(input, { limitInputPixels: maxPixels });
  const metadata = await image.metadata();
  if (!rasterFormats.has(metadata.format)) throw new Error("Unsupported photo format");

  // The bundled libvips decodes AVIF but has no HEVC decoder for iPhone HEIC.
  if (metadata.format === "heif" && metadata.compression === "hevc") {
    const frames = await heic.all({ buffer: input });
    try {
      const frame = frames[0];
      if (!frame || frame.width * frame.height > maxPixels) throw new Error("Photo is too large");
      const { data } = await frame.decode();
      image = sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
        raw: { width: frame.width, height: frame.height, channels: 4 },
        limitInputPixels: maxPixels,
      });
    } finally {
      frames.dispose();
    }
  }

  return image.autoOrient()
    .resize({ width, height: width, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#141316" })
    .jpeg({ quality: 86 })
    .toBuffer();
}
