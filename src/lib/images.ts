import "server-only";
import sharp from "sharp";

const MAX_SIDE = 1600;
const MAX_INPUT_PIXELS = 50_000_000; // ~50 MP; refuses "decompression bomb" files

/**
 * Decodes an uploaded file and re-encodes it as a fresh JPEG.
 * - Anything that is not a real image fails to decode and is rejected (returns null).
 * - All metadata (EXIF, GPS location, camera info, embedded thumbnails) is dropped.
 * - Phone photos are rotated upright, then shrunk to at most 1600 px.
 */
export async function sanitizeImage(input: Buffer): Promise<Buffer | null> {
  try {
    const img = sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: "error" });
    const meta = await img.metadata();
    if (!meta.width || !meta.height || !["jpeg", "png", "webp", "heif", "avif"].includes(meta.format ?? "")) return null;
    return await img
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    return null;
  }
}
