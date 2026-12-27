import type { Spoken, Subject } from "./subject.ts";
import sharp from "sharp";
import { AREA } from "../feel/areas.ts";
import { canSay, lettersOf, line, type Look } from "./letters.ts";
import { blend, blur, type Canvas, clamp, H, hex, maskOf, type Mask, mix, type Rgb, smooth, W } from "./paint.ts";
export { H, mix, smooth };
export type { Rgb };
const WHITE: Rgb = [1, 1, 1];
/** The site's night, and the ground of the wheel: the same violet, darker, at the left edge. */
export const NIGHT = hex("#17111f");
const SOFT = hex("#cbc2d6");
const toned = (area: string | null | undefined): Rgb | null => (area && area in AREA ? hex(AREA[area as keyof typeof AREA].color) : null);

/** A picture that has exactly the size at which it hangs, so that nothing is stretched or soft. */
export interface Art { w: number; h: number; data: Uint8Array; }
const LINEAR = Float32Array.from({ length: 256 }, (_, value) => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });

export async function artOf(file: Uint8Array, w: number, h: number, crisp = 0): Promise<Art> {

  let one = sharp(file).resize(w, h, { fit: "cover", kernel: "lanczos3" }).flatten({ background: "#17111f" }).toColourspace("srgb").removeAlpha();
  if (crisp > 0) one = one.sharpen({ sigma: crisp });
  const { data, info } = await one.raw().toBuffer({ resolveWithObject: true });
  if (info.channels === 3) return { w, h, data };
  const all = new Uint8Array(w * h * 3);
  for (let at = 0; at < w * h; at += 1) for (let k = 0; k < 3; k += 1) all[at * 3 + k] = data[at * info.channels]!;
  return { w, h, data: all };
}

/** The cover that is shared, whole and in its own shape, as large as it fits. A poor one hangs smaller before it turns soft. */
export async function sharedCover({ game }: Subject, wide: number, tall: number): Promise<Art | null> {
  const file = game?.file;
  if (!file) {
    if (!game || canSay(game.name)) return null;
    // Neither a cover nor letters for its name, as with some Japanese games: a cover of ours.
    const w = 2 * Math.round((tall * 3) / 8);
    return artOf(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${tall}" viewBox="0 0 300 400"><rect width="300" height="400" fill="#2c2239"/><g transform="translate(90 140) scale(1.2)" fill="none" stroke-width="12" stroke-linecap="round"><path d="M44 91.6A42 42 0 0 1 44 8.4" stroke="#8db8ff"/><path d="M56 91.6A42 42 0 0 0 56 8.4" stroke="#ffb43f"/><path d="M41 33.5v33L69 50z" fill="#fff"/></g></svg>`), w, tall);
  }
  const { width = 3, height = 4 } = await sharp(file).metadata();
  const shape = clamp(width / height, 0.62, 1.5);
  const own = Math.abs(shape - 0.75) < 0.045 ? 0.75 : shape;
  const h = Math.min(tall, wide / own);
  return artOf(file, 2 * Math.round((h * own) / 2), 2 * Math.round(h / 2));
}

/** Hangs a picture around a point, turned by an angle, with round corners. Its edge is worked out for each pixel, so it is clean at any angle. */
export function hang(canvas: Canvas, own: Art, { x: cx, y: cy, turn }: { x: number; y: number; turn: number }, { round, hair, alpha = 1 }: { round: number; hair: number; alpha?: number | ((x: number) => number) }): void {
  const { w, h } = own;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const [rx, ry] = [Math.abs(w * cos) / 2 + Math.abs(h * sin) / 2 + 1, Math.abs(w * sin) / 2 + Math.abs(h * cos) / 2 + 1];
  const [x0, x1, y0, y1] = [Math.max(0, Math.floor(cx - rx)), Math.min(W - 1, Math.ceil(cx + rx)), Math.max(0, Math.floor(cy - ry)), Math.min(H - 1, Math.ceil(cy + ry))];
  const c: Rgb = [0, 0, 0];
  for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) {
    const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
    const [lx, ly] = [dx * cos + dy * sin, dy * cos - dx * sin];
    const [qx, qy] = [Math.abs(lx) - w / 2 + round, Math.abs(ly) - h / 2 + round];
    const far = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - round;
    let inside = clamp(0.5 - far);
    if (inside <= 0) continue;
    inside *= typeof alpha === "function" ? alpha(x) : alpha;
    cubic(own, (lx / w + 0.5) * own.w - 0.5, (ly / h + 0.5) * own.h - 0.5, c);
    const rim = hair > 0 ? hair * clamp(far + 1.5) : 0;
    const at = (y * W + x) * 3;
    for (let k = 0; k < 3; k += 1) canvas.px[at + k] = mix(canvas.px[at + k]!, mix(c[k]!, 1, rim), inside);
  }
}
const weights = (t: number): [number, number, number, number] => [((-0.5 * t + 1) * t - 0.5) * t, (1.5 * t - 2.5) * t * t + 1, ((-1.5 * t + 2) * t + 0.5) * t, (0.5 * t - 0.5) * t * t];
function cubic({ w, h, data }: Art, x: number, y: number, to: Rgb): void {
  const [x0, y0] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - x0, y - y0];
  if (fx < 1e-4 && fy < 1e-4) { const at = (clamp(y0, 0, h - 1) * w + clamp(x0, 0, w - 1)) * 3; to[0] = LINEAR[data[at]!]!; to[1] = LINEAR[data[at + 1]!]!; to[2] = LINEAR[data[at + 2]!]!; return; }
  const [wx, wy] = [weights(fx), weights(fy)];
  let [r, g, b] = [0, 0, 0];
  for (let j = 0; j < 4; j += 1) {
    const row = clamp(y0 + j - 1, 0, h - 1) * w;
    for (let i = 0; i < 4; i += 1) { const at = (row + clamp(x0 + i - 1, 0, w - 1)) * 3; const much = wx[i]! * wy[j]!; r += data[at]! * much; g += data[at + 1]! * much; b += data[at + 2]! * much; }
  }
  to[0] = LINEAR[clamp(Math.round(r), 0, 255)]!; to[1] = LINEAR[clamp(Math.round(g), 0, 255)]!; to[2] = LINEAR[clamp(Math.round(b), 0, 255)]!;
}
/** What a thing in front takes from the light behind it. */
export function shade(canvas: Canvas, cx: number, cy: number, { w, h }: Art): void {
  const mask = new Float32Array(W * H);
  for (let y = 0, i = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, i += 1) {
    mask[i] = clamp(w / 2 - Math.abs(x + 0.5 - cx) + 0.5) * clamp(h / 2 - Math.abs(y + 0.5 - cy) + 0.5);
  }
  const own = blur(mask);
  for (let i = 0; i < own.length; i += 1) { const by = 1 - clamp(own[i]! * 0.8); canvas.px[i * 3]! *= by; canvas.px[i * 3 + 1]! *= by; canvas.px[i * 3 + 2]! *= by; }
}

/** How a line of letters really lies: the ink, without the air that a font puts beside it. In sizes of one. */
function inkOf(text: string, look: Look): { left: number; right: number; top: number; low: number } {
  const all = { left: 1e9, right: -1e9, top: 1e9, low: -1e9 };
  for (const { d, x } of lettersOf(text, look).glyphs) {
    const numbers = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
    for (let at = 0; at + 1 < numbers.length; at += 2) {
      const [px, py] = [Number(numbers[at]) + x, Number(numbers[at + 1])];
      if (px < all.left) all.left = px; if (px > all.right) all.right = px; if (py < all.top) all.top = py; if (py > all.low) all.low = py;
    }
  }
  return all.left > all.right ? { left: 0, right: 0, top: -0.7, low: 0 } : all;
}
/** The letters of the words on the wheel. */
const WORDS: Look = { weight: 840, width: 125, tight: -0.006 };
const LEAD = 0.98;
export interface Said { lines: { text: string; color: Rgb }[]; size: number; look: Look }
interface Part { text: string; color: Rgb }
/** All ways in which these parts can stand in up to `most` lines. Each part begins a line of its own. */
function waysToBreak(parts: Part[], most: number): Part[][] {
  const ways: Part[][] = [];
  const go = (part: number, at: number, lines: Part[]) => {
    if (part === parts.length) { ways.push(lines); return; }
    if (lines.length >= most || ways.length > 3000) return;
    const { text, color } = parts[part]!;
    const words = text.split(/\s+/).filter(Boolean);
    for (let to = words.length; to > at; to -= 1) {
      if (words[to] === "+") continue;
      const next = [...lines, { text: words.slice(at, to).join(" "), color }];
      if (to === words.length) go(part + 1, 0, next); else go(part, to, next);
    }
  };
  go(0, 0, []);
  return ways.length > 0 ? ways : [parts];
}
const tallOf = (lines: number, size: number) => (0.74 + (lines - 1) * LEAD) * size;
/** Lines as large as they fit. `room` says how large the letters may be for lines that are so wide at a size of one. */
export function setIn(parts: Part[], room: (wides: number[]) => number, { biggest = 240, most = 4 } = {}): Said {
  let best: Said & { worth: number } = { lines: parts, size: 0, look: WORDS, worth: 0 };
  for (const [step, width] of [125, 112, 100].entries()) for (const lines of waysToBreak(parts, most)) {
    const look = { ...WORDS, width };
    const inks = lines.map(({ text }) => inkOf(text, look));
    const size = Math.min(biggest, room(inks.map(({ left, right }) => right - left)));
    // Fewer lines and wide letters are calmer. A line with a letter or two on it looks forgotten.
    const alone = lines.some(({ text }, at) => text.length < 3 && at > 0 && lines[at - 1]!.color === lines[at]!.color);
    const ragged = 1 - Math.min(...inks.map(({ left, right }) => right - left)) / Math.max(...inks.map(({ left, right }) => right - left));
    const worth = size * (1 - (lines.length > parts.length ? ragged * 0.12 : 0)) * (1 - step * 0.12) * (1 - (lines.length - parts.length) * 0.05) * (alone ? 0.6 : 1);
    if (worth > best.worth) best = { lines, size, look, worth };
  }
  return best;
}
/** A room of straight walls. */
export const inBox = (wide: number, tall: number) => (wides: number[]) => Math.min(wide / Math.max(...wides), tall / tallOf(wides.length, 1));
/** Sets the lines by what the eye sees: each by its ink, and the block by the height of its letters. */
export async function say(canvas: Canvas, { lines, size, look }: Said, x: number, middle: number): Promise<void> {
  const [first, last] = [inkOf(lines[0]!.text, look), inkOf(lines.at(-1)!.text, look)];
  // A low word such as "calm" has its middle between that of its small letters and that of the high ones.
  const top = mix(-0.517, Math.min(-0.517, first.top), 0.6) * size;
  const low = (lines.length - 1) * LEAD * size + mix(0, Math.max(0, last.low), 0.35) * size;
  const from = middle - (top + low) / 2;
  await Promise.all(lines.map(async ({ text, color }, at) => {
    const ink = inkOf(text, look);
    // The diagonal of the y leaves more air than the straight stem of the F.
    const inset = at === 1 && text === "you" && lines[0]?.text === "For" ? 0.045 : 0;
    const left = x - (ink.left + inset) * size;
    canvas.over(await letters(line(text, left, from + at * LEAD * size, size, look)), color);
  }));
}

/** Letters as a browser puts them: in linear light alone white ones would turn out fatter. */
const letters = async (inner: string): Promise<Mask> => { const mask = await maskOf(inner); for (let at = 0; at < mask.length; at += 1) if (mask[at]! > 0 && mask[at]! < 1) mask[at] = mask[at]! ** 1.6; return mask; };

/** Our logo as the header has it, to the pixel: 1.36 for the mark, 0.4 between, and letters of 1. */
const LOGO: Look = { weight: 860, width: 120, tight: -0.045 };
const mark = (d: string, x: number, y: number, size: number, isLine: boolean): Promise<Mask> => maskOf(`<g transform="translate(${x} ${y}) scale(${size / 100})"><path d="${d}" ${isLine ? 'fill="none" stroke="#000" stroke-width="12" stroke-linecap="round"' : ""}/></g>`);
export async function logo(canvas: Canvas, from: number, middle: number, size: number): Promise<void> {
  const box = 1.36 * size;
  const [blue, amber, play, name] = await Promise.all([
    mark("M44 91.6A42 42 0 0 1 44 8.4", from, middle - box / 2, box, true), mark("M56 91.6A42 42 0 0 0 56 8.4", from, middle - box / 2, box, true), mark("M41 33.5v33L69 50z", from, middle - box / 2, box, false),
    letters(line("GoodPlay", from + 1.76 * size, middle + 0.385 * size, size, LOGO)),
  ]);
  canvas.over(blue, hex("#8db8ff")); canvas.over(amber, hex("#ffb43f")); canvas.over(play, WHITE); canvas.over(name, WHITE);
}

/** The first part of a very long name. All of it stands beside the picture anyway. */
function shortly(name: string, most = 46): string {
  if (name.length <= most) return name;
  const pieces = name.split(/(?=: | - | & | \/ | \()/);
  let said = pieces[0]!;
  for (const piece of pieces.slice(1)) { if ((said + piece).length > most) break; said += piece; }
  if (said.length <= most) return said;
  const words = said.slice(0, most).split(" ").slice(0, -1);
  while (words.length > 1 && words.at(-1)!.length < 4) words.pop();
  return `${words.join(" ")}…`;
}
/** What stands on a picture in letters where no cover says it: the page's own name first, then what was chosen on it. */
export function saidOn(subject: Spoken): Part[] {
  const { kind, words, year, game, says } = subject;
  const white = (text: string): Part => ({ text, color: WHITE });
  if (kind === "word") return [white(words.map(({ text }) => text).join(" + "))];
  if (kind === "group") return [white(words[0]!.text)];
  if (kind === "top") {
    const tone = toned(words[0]?.area);
    const chosen = words.length > 0 ? words.map(({ text }) => text).join(" + ") : year ? String(year) : "";
    return [white(says.top), ...(chosen ? [{ text: chosen, color: tone ? blend(tone, WHITE, 0.45) : SOFT }] : [])];
  }
  if (kind === "game") return [white(game ? shortly(game.name) : says.veiled)];
  return [white(kind === "you" ? says.you : says.all)];
}
