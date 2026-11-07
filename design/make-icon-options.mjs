// Generates app-icon concepts from the traced B|P mark, plus a comparison sheet.
//   node design/make-icon-options.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const sharp = require("sharp");

const BLUE = "#043b94";
const DEEP = "#032a6b";
const SKY = "#2f7fe0";
const MARK_W = 2154, MARK_H = 1386;
const markD = readFileSync("public/brand/logo.svg", "utf8").match(/ d="([^"]+)"/)[1];
const S = 1024; // icon canvas

/** B|P mark placed at (cx, cy) with given width. */
const mark = (cx, cy, w, fill) => {
  const k = w / MARK_W, h = MARK_H * k;
  return `<g transform="translate(${(cx - w / 2).toFixed(1)} ${(cy - h / 2).toFixed(1)}) scale(${k.toFixed(5)})"><path fill="${fill}" fill-rule="evenodd" d="${markD}"/></g>`;
};
// Fork and knife (24×24 line icons), drawn with round strokes
const fork = (x, y, size, color, sw = 2) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2v7c0 1.1.9 2 2 2h2a2 2 0 0 0 2-2V2"/><path d="M12 2v20"/></g>`;
const knife = (x, y, size, color, sw = 2) =>
  `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="M15 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/></g>`;
const svg = (body, defs = "") => `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><defs>${defs}</defs>${body}</svg>`;
const grad = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BLUE}"/><stop offset="1" stop-color="${DEEP}"/></linearGradient>`;

const options = {
  "A-mark-on-white": {
    title: "A · Clean mark",
    note: "Blue B|P on white. Calm and corporate, closest to the company logo.",
    svg: svg(`<rect width="${S}" height="${S}" fill="#fff"/>${mark(S / 2, S / 2, 760, BLUE)}`),
  },
  "B-white-on-blue": {
    title: "B · Bold blue",
    note: "White B|P on the brand blue. Stands out most on a phone's home screen.",
    svg: svg(`<rect width="${S}" height="${S}" fill="url(#g)"/>${mark(S / 2, S / 2, 740, "#fff")}`, grad),
  },
  "C-plate": {
    title: "C · Place setting",
    note: "B|P on a white plate, with a fork and a knife on either side. Says “lunch” without a cartoon tray.",
    svg: svg(
      `<rect width="${S}" height="${S}" fill="url(#g)"/>
       <circle cx="${S / 2}" cy="${S / 2}" r="300" fill="#fff"/>
       <circle cx="${S / 2}" cy="${S / 2}" r="262" fill="none" stroke="${BLUE}" stroke-opacity=".14" stroke-width="6"/>
       ${mark(S / 2, S / 2 + 4, 400, BLUE)}
       ${fork(-54, 332, 360, "#fff", 1.6)}
       ${knife(706, 332, 360, "#fff", 1.6)}`,
      grad,
    ),
  },
  "D-badge": {
    title: "D · Mark + lunch badge",
    note: "The company mark first, with a small round fork-and-knife badge in the corner.",
    svg: svg(
      `<rect width="${S}" height="${S}" fill="#fff"/>
       ${mark(S / 2 - 30, S / 2 - 40, 700, BLUE)}
       <circle cx="770" cy="770" r="150" fill="${SKY}"/><circle cx="770" cy="770" r="150" fill="none" stroke="#fff" stroke-width="22"/>
       ${fork(647, 680, 180, "#fff", 2.2)}${knife(712, 680, 180, "#fff", 2.2)}`,
    ),
  },
  "E-split-wordmark": {
    title: "E · Split with name",
    note: "Your dad's layout, cleaned up: real B|P on white above, “Prânz” on a blue band below.",
    svg: svg(
      `<rect width="${S}" height="${S}" fill="#fff"/>
       ${mark(S / 2, 330, 560, BLUE)}
       <path d="M0 610 C 260 560, 760 560, ${S} 610 V ${S} H 0 Z" fill="url(#g)"/>
       <text x="${S / 2}" y="842" text-anchor="middle" font-family="Helvetica Neue, Arial, sans-serif" font-weight="700" font-size="190" fill="#fff" letter-spacing="2">Prânz</text>`,
      grad,
    ),
  },
};

const out = "design/icon-options";
for (const [name, o] of Object.entries(options)) {
  writeFileSync(`${out}/${name}.svg`, o.svg);
  await sharp(Buffer.from(o.svg)).resize(512, 512).png().toFile(`${out}/${name}.png`);
}

// Comparison sheet: each option large, as an iPhone home-screen icon (rounded), and tiny.
const names = Object.keys(options);
const colW = 380, W = colW * names.length + 40, H = 820;
const rounded = (size) => Buffer.from(`<svg width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * 0.225}" fill="#fff"/></svg>`);
const tiles = [];
for (let i = 0; i < names.length; i++) {
  const o = options[names[i]];
  const x = 40 + i * colW;
  const big = await sharp(Buffer.from(o.svg)).resize(300, 300).composite([{ input: rounded(300), blend: "dest-in" }]).png().toBuffer();
  const home = await sharp(Buffer.from(o.svg)).resize(120, 120).composite([{ input: rounded(120), blend: "dest-in" }]).png().toBuffer();
  const tiny = await sharp(Buffer.from(o.svg)).resize(60, 60).composite([{ input: rounded(60), blend: "dest-in" }]).png().toBuffer();
  tiles.push({ input: big, left: x, top: 90 }, { input: home, left: x, top: 470 }, { input: tiny, left: x + 150, top: 500 });
  const words = (s, n) => s.split(" ").reduce((l, w) => ((l.at(-1) + " " + w).length > n ? l.push(w) : (l[l.length - 1] = (l.at(-1) + " " + w).trim()), l), [""]);
  tiles.push({
    input: Buffer.from(`<svg width="${colW - 30}" height="200"><style>text{font-family:Helvetica Neue,Arial,sans-serif}</style>
      <text x="0" y="28" font-size="24" font-weight="700" fill="#0f172a">${o.title}</text>
      ${words(o.note, 38).map((l, j) => `<text x="0" y="${64 + j * 26}" font-size="18" fill="#475569">${l.replace(/&/g, "&amp;")}</text>`).join("")}
    </svg>`),
    left: x,
    top: 610,
  });
}
const bg = Buffer.from(`<svg width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#eef2f7"/>
  <text x="40" y="56" font-family="Helvetica Neue,Arial,sans-serif" font-size="30" font-weight="700" fill="#0f172a">Prânz Balkan — app icon options</text>
  <text x="40" y="452" font-family="Helvetica Neue,Arial,sans-serif" font-size="16" fill="#64748b">Home screen size · small</text></svg>`);
await sharp(bg).composite(tiles).png().toFile(`${out}/_compare.png`);
console.log("wrote", names.length, "options and", `${out}/_compare.png`);
