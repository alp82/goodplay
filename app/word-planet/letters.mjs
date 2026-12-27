// Draws every letter that the planet of words needs, as the distance to its edge, so that the graphics card can set it in any size.
// node app/word-planet/letters.mjs   (after the words or the font have changed; it needs the Chromium of Playwright)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { LOOK, PLACES } from "./groups.ts";
import { LANDS, ROUND_OF_WORDS } from "./words.ts";

const textsHere = [...ROUND_OF_WORDS.map(({ text }) => text), ...LANDS.map(({ name }) => name), ...PLACES.map((place) => LOOK[place].name)].map((text) => text.normalize("NFC"));
// The German names are those of another process, which only says them.
if (process.env.GOODPLAY_LANGUAGE === "de") {
  process.stdout.write(JSON.stringify(textsHere));
  process.exit();
}
const texts = { en: textsHere, de: JSON.parse(execFileSync(process.execPath, [new URL(import.meta.url).pathname], { env: { ...process.env, GOODPLAY_LANGUAGE: "de" }, maxBuffer: 1e8 }).toString()) };

const here = (name) => new URL(name, import.meta.url).pathname;
const ownSigns = PLACES.map((place) => LOOK[place].sign);
const charsIn = (all) => [...new Set(all.join(""))].filter((letter) => letter !== " ").sort();
// What only German needs lies behind everything else, so that the English letters and the signs never move.
const ownChars = charsIn(texts.en);
const laterChars = charsIn(texts.de).filter((letter) => !ownChars.includes(letter));
const ownPairs = [...new Set([...texts.en, ...texts.de].flatMap((text) => [...text].slice(1).map((letter, k) => [...text][k] + letter)))].filter((pair) => !pair.includes(" "));
// One cut for large words and one for small ones.
const LOOKS = [{ weight: 840, stretch: "expanded" }, { weight: 690, stretch: "semi-expanded" }];
const loadFace = (file) => `@font-face { font-family: "Mona Sans"; font-weight: 200 900; font-stretch: 75% 125%; src: url(data:font/woff2;base64,${readFileSync(here(`../fonts/${file}`)).toString("base64")}); }`;

const browser = await chromium.launch({ channel: "chromium" });
const page = await browser.newPage();
await page.setContent(`<style>${loadFace("mona-sans-latin.woff2")}</style>`);
const made = await page.evaluate(async ({ chars, later, pairs, signs, looks, sizes: [EM, BY, PAD, WIDE, UP, DOWN] }) => {
  const font = '"Mona Sans", sans-serif';
  for (const w of [840, 700]) for (const t of ["AaĀ", "Žž"]) await document.fonts.load(`${w} 60px "Mona Sans"`, t);
  const high = Math.ceil((UP + DOWN + PAD * 2) * EM);
  const places = [];
  let [x, y] = [0, 0];
  const faces = [0, 1].map(() => ({ glyphs: {}, kern: {} }));
  const ink = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const set = (own, { weight, stretch }, size) => { own.font = `${weight} ${size}px ${font}`; own.fontStretch = stretch; own.fontKerning = "normal"; };
  const widthOf = (f, text) => (set(ink, looks[f], 1000), ink.measureText(text).width / 1000);
  const lay = (c, wide, what) => {
    const w = Math.ceil((wide + PAD * 2) * EM);
    if (x + w > WIDE) [x, y] = [0, y + high];
    places.push({ c, ...what, x, y, w });
    x += w;
    return [x - w / 2, y + (PAD + UP) * EM, +wide.toFixed(4)];
  };
  const layAll = (f, all) => { for (const c of all) faces[f].glyphs[c] = lay(c, widthOf(f, c), { f }); };
  for (const f of looks.keys()) {
    layAll(f, chars);
    faces[f].space = widthOf(f, " ");
    for (const p of pairs) {
      const [a, b] = [...p];
      const k = widthOf(f, p) - widthOf(f, a) - widthOf(f, b);
      if (Math.abs(k) > 0.003) faces[f].kern[p] = +k.toFixed(3);
    }
  }
  // The signs stand in the same picture, as letters of their own.
  for (const [k, sign] of signs.entries()) {
    const c = String.fromCharCode(0xe000 + k);
    const place = lay(c, 1, { sign });
    for (const face of faces) face.glyphs[c] = place;
  }
  for (const f of looks.keys()) layAll(f, later);
  const tall = Math.ceil((y + high) / 32) * 32;
  const all = new Uint8Array(WIDE * tall * 3);
  // The distance to the nearest point that is set, squared, along one line and then along the other.
  const line = (f, d, v, z, n) => {
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) ** 2; }
  };
  const far = (grid, w, h) => {
    const n = Math.max(w, h); const [f, d, v, z] = [new Float64Array(n), new Float64Array(n), new Int32Array(n), new Float64Array(n + 1)];
    for (let i = 0; i < w; i++) { for (let j = 0; j < h; j++) f[j] = grid[j * w + i]; line(f, d, v, z, h); for (let j = 0; j < h; j++) grid[j * w + i] = d[j]; }
    for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) f[i] = grid[j * w + i]; line(f, d, v, z, w); for (let i = 0; i < w; i++) grid[j * w + i] = d[i]; }
  };
  const B = EM * BY;
  const draw = ({ c, f, sign, w }) => {
    const [W, H] = [w * BY, high * BY];
    const own = new OffscreenCanvas(W, H).getContext("2d", { willReadFrequently: true });
    own.fillStyle = own.strokeStyle = "#fff";
    if (sign) {
      // A sign is 24 wide, and stands a little below the middle of a small letter.
      const by = (B * 1.0) / 24;
      own.translate(W / 2 - 12 * by, (PAD + UP - 0.36) * B - 12 * by); own.scale(by, by); own.lineWidth = 2.2; own.lineJoin = own.lineCap = "round"; own.stroke(new Path2D(sign));
    } else { set(own, looks[f], B); own.textAlign = "center"; own.fillText(c, W / 2, (PAD + UP) * B); }
    return own.getImageData(0, 0, W, H).data;
  };
  // How far a point of the picture is from the edge of its letter, in parts of the letter's size: the mean of all points that it stands for.
  const meanOf = (out, inn, W, i, j) => {
    let s = 0;
    for (let k = 0; k < BY * BY; k++) {
      const at = (j * BY + Math.floor(k / BY)) * W + i * BY + (k % BY);
      const [o, n] = [Math.sqrt(out[at]), Math.sqrt(inn[at])];
      s += o > 0 ? -(o - 0.5) : n - 0.5;
    }
    return s / (BY * BY) / B;
  };
  for (const place of places) {
    const [{ x: px, y: py, w }, data] = [place, draw(place)];
    const [W, H] = [w * BY, high * BY];
    const [out, inn] = [new Float64Array(W * H), new Float64Array(W * H)];
    for (let k = 0; k < W * H; k++) { const on = data[k * 4 + 3] > 127; out[k] = on ? 0 : 1e12; inn[k] = on ? 1e12 : 0; }
    far(out, W, H); far(inn, W, H);
    for (let j = 0; j < high; j++) for (let i = 0; i < w; i++) {
      const em = meanOf(out, inn, W, i, j);
      all.set([em / 0.16 + 0.5, 1 + em / PAD].map((part) => Math.max(0, Math.min(255, Math.round(part * 255)))), ((py + j) * WIDE + px + i) * 3);
    }
  }
  let text = ""; for (let k = 0; k < all.length; k += 32768) text += String.fromCharCode(...all.subarray(k, k + 32768));
  return { wide: WIDE, tall, em: EM, pad: PAD, up: UP, down: DOWN, faces, bytes: btoa(text) };
}, { chars: ownChars, later: laterChars, pairs: ownPairs, signs: ownSigns, looks: LOOKS, sizes: [72, 5, 0.3, 2048, 0.98, 0.3] });
await browser.close();
const { bytes, ...rest } = made;
// The distance has to be right, because every edge is read from it, and what is near to it is as good. The light around is soft, so it may lose more.
const data = Buffer.from(bytes, "base64");
const kinds = { distance: { nearLossless: true, quality: 60 }, light: { quality: 90 } };
const sizes = await Promise.all(Object.entries(kinds).map(async ([kind, how], channel) => {
  const grey = Buffer.from(Uint8Array.from({ length: rest.wide * rest.tall }, (_, k) => data[k * 3 + channel]));
  const picture = await sharp(grey, { raw: { width: rest.wide, height: rest.tall, channels: 1 } }).toColourspace("b-w").webp({ ...how, effort: 6 }).toBuffer();
  writeFileSync(here(`letters-${kind}.webp`), picture);
  return `${kind} ${Math.round(picture.length / 1024)} kB`;
}));
writeFileSync(here("letters.json"), `${JSON.stringify(rest)}\n`);
console.log(`${ownChars.length} letters and ${laterChars.length} for German (${laterChars.join("")}), ${ownPairs.length} pairs, ${rest.wide} x ${rest.tall}, ${sizes.join(", ")}`);
