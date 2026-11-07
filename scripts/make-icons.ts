/** Renders the light and dark app icons (public/brand/icon-*.svg) into the PNGs used by manifests, iOS and the tab. */
import { mkdirSync, rmSync } from "node:fs";
import sharp from "sharp";

const jobs: [src: string, out: string, size: number][] = [];
for (const t of ["light", "dark"]) {
  jobs.push(
    [`public/brand/icon-${t}.svg`, `public/icons/${t}-192.png`, 192],
    [`public/brand/icon-${t}.svg`, `public/icons/${t}-512.png`, 512],
    [`public/brand/icon-${t}-maskable.svg`, `public/icons/${t}-maskable-512.png`, 512],
    [`public/brand/icon-${t}.svg`, `public/icons/${t}-apple-touch.png`, 180],
    [`public/brand/icon-${t}.svg`, `public/icons/${t}-favicon.png`, 64],
  );
}

async function main() {
  rmSync("public/icons", { recursive: true, force: true });
  mkdirSync("public/icons", { recursive: true });
  for (const [src, out, size] of jobs) {
    await sharp(src, { density: 300 }).resize(size, size).png().toFile(out);
    console.log("wrote", out);
  }
}
main();
