/** Renders public/brand/icon.svg into the PNG icons used by the manifest, iOS and the favicon. */
import sharp from "sharp";

const src = "public/brand/icon.svg";
const out: [string, number, number][] = [
  ["public/icons/icon-192.png", 192, 0],
  ["public/icons/icon-512.png", 512, 0],
  ["public/icons/maskable-512.png", 512, 0.12],
  ["src/app/apple-icon.png", 180, 0],
  ["src/app/icon.png", 64, 0],
];

async function main() {
  const { mkdirSync } = await import("node:fs");
  mkdirSync("public/icons", { recursive: true });
  for (const [file, size, pad] of out) {
    const inner = Math.round(size * (1 - pad * 2));
    const img = await sharp(src).resize(inner, inner).png().toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: "#ffffff" } })
      .composite([{ input: img, gravity: "center" }])
      .png()
      .toFile(file);
    console.log("wrote", file);
  }
}
main();
