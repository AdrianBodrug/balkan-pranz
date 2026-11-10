/** Builds browser and home-screen PNG icons from the website's vector badge. */
import { mkdirSync } from "node:fs";
import sharp from "sharp";

const SOURCE = "public/brand/app-icon.svg";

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
  const icon = await sharp(SOURCE).png().toBuffer();
  const square = await fullBleed(icon, 1024);
  await sharp(icon).resize(512, 512).png().toFile("public/brand/app-icon.png");

  // Maskable: the artwork at 84% on a blurred copy of itself, so a circle mask keeps all of it.
  const inner = Math.round(512 * 0.84);
  const maskable = await sharp(await sharp(square).resize(512, 512).blur(30).toBuffer())
    .composite([{ input: await sharp(icon).resize(inner, inner).toBuffer(), gravity: "center" }])
    .png()
    .toBuffer();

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
