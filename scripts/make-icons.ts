/**
 * Builds every app icon from the "B|P Meniul" artwork (design/logo/source-meniul.jpg, a rounded
 * square on black):
 *   - cuts the rounded square out of the black background (transparent PNG),
 *   - makes a full-bleed square copy whose corners are filled with the edge colour, for iOS and
 *     Android, which round the corners themselves,
 *   - writes the in-app logo, favicon, home-screen and maskable icons.
 * Run with `npm run icons`.
 */
import { mkdirSync, rmSync } from "node:fs";
import sharp from "sharp";

const SOURCE = "design/logo/source-meniul.jpg";

async function cutout() {
  const { data, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const out = Buffer.alloc(W * H * 4);
  const maxAt = (x: number, y: number) => {
    const i = (y * W + x) * 3;
    return Math.max(data[i], data[i + 1], data[i + 2]);
  };
  // Inside = brighter than the black backdrop. The artwork has no near-black pixels of its own.
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < W && y < H && maxAt(x, y) > 40;
  let minX = W, minY = H, maxX = 0, maxY = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const o = (y * W + x) * 4;
      const m = maxAt(x, y);
      let edge = false;
      for (let dy = -2; dy <= 2 && !edge; dy++) for (let dx = -2; dx <= 2 && !edge; dx++) if (inside(x + dx, y + dy) !== inside(x, y)) edge = true;
      // Edge pixels are the artwork blended with black: alpha from brightness, colour un-blended.
      const a = edge ? Math.min(1, Math.max(0, (m - 12) / 200)) : inside(x, y) ? 1 : 0;
      out[o + 3] = Math.round(a * 255);
      for (let c = 0; c < 3; c++) out[o + c] = a > 0 ? Math.min(255, Math.round(data[i + c] / Math.max(a, 0.35))) : 0;
      if (a > 0.5) {
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
    }
  const size = Math.max(maxX - minX, maxY - minY) + 1;
  return sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .extract({ left: minX, top: minY, width: size, height: size })
    .png()
    .toBuffer();
}

/** Corners filled by stretching the nearest edge pixel outwards, so a system mask never shows black. */
async function fullBleed(icon: Buffer, size: number) {
  const { data } = await sharp(icon).resize(size, size).raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.from(data);
  const c = (size - 1) / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      if (data[o + 3] === 255) continue;
      // Walk towards the centre until fully opaque artwork.
      const dx = c - x, dy = c - y, len = Math.hypot(dx, dy);
      for (let s = 1; s < len; s++) {
        const px = Math.round(x + (dx / len) * s), py = Math.round(y + (dy / len) * s);
        const p = (py * size + px) * 4;
        if (data[p + 3] === 255) {
          out[o] = data[p]; out[o + 1] = data[p + 1]; out[o + 2] = data[p + 2]; out[o + 3] = 255;
          break;
        }
      }
    }
  return sharp(out, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer();
}

async function main() {
  const icon = await cutout();
  const square = await fullBleed(icon, 1024);
  mkdirSync("design/logo", { recursive: true });
  await sharp(icon).png().toFile("design/logo/bp-meniul-icon.png");
  await sharp(icon).resize(512, 512).png().toFile("public/brand/app-icon.png");

  // Maskable: the artwork at 84% on a blurred copy of itself, so a circle mask keeps all of it.
  const inner = Math.round(512 * 0.84);
  const maskable = await sharp(await sharp(square).resize(512, 512).blur(30).toBuffer())
    .composite([{ input: await sharp(icon).resize(inner, inner).toBuffer(), gravity: "center" }])
    .png()
    .toBuffer();

  rmSync("public/icons", { recursive: true, force: true });
  mkdirSync("public/icons", { recursive: true });
  // One artwork for both themes (the manifests and <head> still pick light-* or dark-* by theme).
  for (const t of ["light", "dark"]) {
    await sharp(icon).resize(192, 192).png().toFile(`public/icons/${t}-192.png`);
    await sharp(icon).resize(512, 512).png().toFile(`public/icons/${t}-512.png`);
    await sharp(icon).resize(64, 64).png().toFile(`public/icons/${t}-favicon.png`);
    await sharp(square).resize(180, 180).flatten({ background: "#ffffff" }).png().toFile(`public/icons/${t}-apple-touch.png`);
    await sharp(maskable).toFile(`public/icons/${t}-maskable-512.png`);
  }
  console.log("icons written");
}
main();
