// Writes the chosen app icon (option C, "place setting") in a light and a dark variant:
//   public/brand/icon-light.svg, public/brand/icon-dark.svg   → then `npm run icons` renders the PNGs.
import { readFileSync, writeFileSync } from "node:fs";

const S = 1024, MARK_W = 2154, MARK_H = 1386;
const markD = readFileSync("public/brand/logo.svg", "utf8").match(/ d="([^"]+)"/)[1];
const mark = (cx, cy, w, fill) => {
  const k = w / MARK_W, h = MARK_H * k;
  return `<g transform="translate(${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)}) scale(${k.toFixed(5)})"><path fill="${fill}" fill-rule="evenodd" d="${markD}"/></g>`;
};
const stroke = (color, sw) => `fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"`;
const fork = (x, y, size, color, sw) => `<g transform="translate(${x} ${y}) scale(${size / 24})" ${stroke(color, sw)}><path d="M9 2v7c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2V2"/><path d="M12 2v20"/></g>`;
const knife = (x, y, size, color, sw) => `<g transform="translate(${x} ${y}) scale(${size / 24})" ${stroke(color, sw)}><path d="M15 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></g>`;

const icon = ({ bgFrom, bgTo, plate, plateRing, rim, markFill, cutlery }, maskable = false) => `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bgFrom}"/><stop offset="1" stop-color="${bgTo}"/></linearGradient></defs>
  <rect width="${S}" height="${S}" fill="url(#bg)"/>
  <g${maskable ? ' transform="translate(512 512) scale(0.74) translate(-512 -512)"' : ""}>
  <circle cx="512" cy="512" r="300" fill="${plate}"${plateRing ? ` stroke="${plateRing}" stroke-width="10"` : ""}/>
  <circle cx="512" cy="512" r="258" fill="none" stroke="${rim}" stroke-width="6"/>
  ${mark(512, 516, 400, markFill)}
  ${fork(-54, 332, 360, cutlery, 1.6)}
  ${knife(706, 332, 360, cutlery, 1.6)}
  </g>
</svg>
`;

const LIGHT = { bgFrom: "#0a4aae", bgTo: "#032a6b", plate: "#ffffff", plateRing: null, rim: "rgba(4,59,148,0.14)", markFill: "#043b94", cutlery: "#ffffff" };
const DARK = { bgFrom: "#101a2e", bgTo: "#05080f", plate: "#0d47a8", plateRing: "#1d5fc9", rim: "rgba(255,255,255,0.16)", markFill: "#ffffff", cutlery: "#c9d6ee" };
// Light: the chosen design (brand-blue tile, white plate). Dark: near-black tile, blue plate, white mark.
// "-maskable" versions keep everything inside Android's safe zone (icons get cropped to circles etc.).
for (const [name, v] of [["light", LIGHT], ["dark", DARK]]) {
  writeFileSync(`public/brand/icon-${name}.svg`, icon(v));
  writeFileSync(`public/brand/icon-${name}-maskable.svg`, icon(v, true));
}
console.log("wrote public/brand/icon-{light,dark}[-maskable].svg");
