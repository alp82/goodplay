import type { Place } from "../../groups.ts";
import type { Color } from "../../paint/looks.ts";
import { clamp, smooth } from "../../play.ts";
import type { Paper } from "./paper.ts";
import { type Act, bump, EMBER, GOLD, hash, LONG, out, sunAt } from "./tools.ts";

const HEART = [".a.a.", "aawaa", "aaaaa", ".aaa.", "..a.."];
const MOON = [".www.", "ww...", "ww...", "ww..w", ".www."];
const MOONLIGHT: Color = [0.8, 0.84, 1];
const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const SLANTS = [[1, 1], [-1, -1], [1, -1], [-1, 1]] as const;
/** Where a bullet hits, for a moment: how far to the side and down, and how white. */
const FLASH = [[0, 0, 0.9], [1, 0, 0.6], [-1, 0, 0.6], [0, -1, 0.6], [2, -1, 0], [-2, -1, 0], [0, -2, 0.2], [0, -3, 0], [3, -2, 0], [-3, 0, 0], [3, 0, 0]] as const;

/** One leaves the last letter. */
function shoots(p: Paper, own: number): void {
  const last = p.shape.letters.at(-1)!;
  const [x, y] = [last.x1 + 2, last.top + 4];
  // Fire first, as wide as each of these.
  if (own > 0 && own < 0.12) for (const [k, high] of [0, 1, 2, 2, 1, 1, 0].entries()) for (let q = -high; q <= high; q += 1) p.px(x + k, y + q, k < 4 && Math.abs(q) < 2 ? p.a : EMBER, 1, k < 3 && q === 0 ? 0.9 : 0);
  if (own > 0.05 && own < 0.3) for (let q = 0; q < 6; q += 1) p.px(x + own * 130 - q, y, p.a, 1 - q / 6, q === 0 ? 0.9 : 0.2);
}
/** One comes down at a slant onto the head of a letter, and goes off it. */
function hits(p: Paper, own: number, n: number): void {
  const { letters, far, head } = p.shape;
  const { x0, x1 } = letters[Math.min(letters.length - 1, 1 + (n % 3))]!;
  const x = Math.round((x0 + x1) / 2);
  let y = head;
  while (y < p.h - 1 && far[y * p.w + x]! > 0.6) y += 1;
  if (own < 0) {
    const away = -own * 175;
    if (away < 44) for (let q = 0; q < 8; q += 1) p.px(x - (away + q) * 0.92, y - (away + q) * 0.38, q === 0 ? p.a : GOLD, 1 - q / 8, q === 0 ? 0.9 : 0.1);
    return;
  }
  if (own < 0.09) for (const [dx, dy, light] of FLASH) p.px(x + dx, y + dy, p.a, 1, light);
  if (own < 0.24) for (let q = 0; q < 7; q += 1) p.px(x + own * 150 - q * 0.7, y - own * 105 + q * 0.5, q === 0 ? p.a : GOLD, (1 - q / 7) * (1 - own / 0.26), q === 0 ? 0.9 : 0);
  for (let q = 0; q < 6; q += 1) {
    const u = own / (0.35 + 0.25 * hash(q, n));
    if (u < 1) p.px(x + (hash(q, 31) * 2 - 0.7) * 24 * own, y - (14 + 26 * hash(q, 32)) * own + 62 * own * own, u < 0.4 ? p.a : EMBER, 1 - u * u, u < 0.3 ? 0.6 : 0);
  }
}

/** One small thing that happens to the name of each area, about a second long. */
export const DETAILS: Record<Place, Act> = {
  action(p, t, n) {
    if (n % 2 === 1) shoots(p, t - 0.3);
    else hits(p, t - 0.42, n);
  },
  /** Two letters are welded together. */
  building(p, t, n) {
    const { letters, foot } = p.shape;
    const at = 1 + ((n * 3) % (letters.length - 1));
    const [x, y] = [Math.round((letters[at - 1]!.x1 + letters[at]!.x0) / 2 + 0.5), foot + 1];
    const own = t - 0.35;
    if (own < 0 || own > 1.1) return;
    const beat = Math.floor(own * 26);
    if (own < 0.7 && hash(beat, n) > 0.22) {
      p.px(x, y, p.b, 1, 1);
      const long = 1 + Math.floor(2.2 * hash(beat, 41));
      for (let q = 1; q <= long; q += 1) for (const [dx, dy] of CROSS) p.px(x + dx * q, y + dy * q, p.b, 1 - 0.25 * q, q === 1 ? 0.75 : 0.35);
    }
    for (let q = 0; q < 13; q += 1) {
      const since = own - 0.055 * q;
      const u = since / 0.5;
      if (u <= 0 || u >= 1) continue;
      p.px(x + (hash(q, 42) * 2 - 1) * 17 * since, y - 9 * hash(q, 43) * since + 46 * since * since, u < 0.35 ? GOLD : EMBER, 1 - u * u, u < 0.2 ? 0.7 : 0);
    }
  },
  /** A thought jumps from letter to letter, and on the last one it is an idea. */
  brains(p, t) {
    const { letters } = p.shape;
    const own = (t - 0.2) / 0.2;
    if (own < 0) return;
    const [k, last] = [Math.floor(own), letters.length - 1];
    const spot = (q: number) => { const one = letters[Math.min(q, last)]!; return [(one.x0 + one.x1) / 2, one.top - 3] as const; };
    const [[x0, y0], [x1, y1]] = [spot(k), spot(k + 1)];
    for (let q = 0; q < 4; q += 1) {
      const u = own - k - q * 0.09;
      if (u >= 0 && k < last) p.px(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u - 26 * u * (1 - u), p.b, 1 - q * 0.26, q === 0 ? 0.6 : 0);
    }
    const since = own - last;
    if (since < 0 || since > 2.6) return;
    p.px(x0, y0, p.b, 1 - smooth(1.6, 2.6, since), 0.7);
    if (since >= 1.7) return;
    const [far, near] = [Math.round(2 + 1.5 * since), Math.round(1.6 * since)];
    for (const [dx, dy] of CROSS) p.px(x0 + dx * far, y0 + dy * far, p.b, 1 - since / 1.8, 0.2);
    for (const [dx, dy] of SLANTS) p.px(x0 + dx * near, y0 + dy * near, p.b, 1 - since / 1.8, 0.2);
  },
  /** A small heart comes up. */
  mood(p, t, n) {
    const { letters, head } = p.shape;
    const u = (t - 0.25) / 1.2;
    if (u <= 0 || u >= 1) return;
    const { x0, x1, top } = letters[(n * 2 + 1) % letters.length]!;
    p.stamp(HEART, { x: (x0 + x1) / 2 + 1.6 * Math.sin(u * 7), y: Math.max(head, top) - 2 - 9 * out(u) }, smooth(0, 0.14, u) * (1 - smooth(0.6, 1, u)));
  },
  /** It goes on: three points after it, one after the other. */
  story(p, t) {
    const { letters, foot } = p.shape;
    const [x, gone] = [letters.at(-1)!.x1 + 4, 1 - smooth(1.35, 1.65, t)];
    for (let q = 0; q < 3; q += 1) {
      const own = t - 0.45 - q * 0.22;
      if (own < 0) continue;
      const y = foot - 2 - (own < 0.12 ? 1 : 0);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) p.px(x + q * 4 + dx, y + dy, p.a, gone, 0.75 - clamp(own, 0, 0.4));
    }
  },
  /** A flower opens on a letter, and one of its leaves flies away. */
  world(p, t, n) {
    const { letters } = p.shape;
    const { x0, x1, top } = letters[[2, 4, 1][n % 3]!]!;
    const x = Math.round((x0 + x1) / 2);
    const long = Math.round(6 * out((t - 0.15) / 0.4) * (1 - smooth(1.35, 1.65, t)));
    for (let q = 0; q < long; q += 1) p.px(x + (q > 3 ? 1 : 0), top - 1 - q, p.a, 1, -0.2);
    if (long > 3) p.px(x - 1, top - 3, p.a, 1, 0.2);
    if (long < 5) return;
    const [fx, fy, isOpen] = [x + 1, top - 1 - long, t > 0.5];
    p.px(fx, fy, isOpen ? GOLD : p.b, 1, 0.3);
    if (isOpen) for (const [dx, dy] of CROSS) p.px(fx + dx, fy + dy, p.b, 1, 0.35);
    const u = (t - 0.75) / 0.85;
    if (u > 0 && u < 1) p.px(fx + 2 + 15 * u, fy - 2 + 2.4 * Math.sin(u * 9) + 5 * u * u, p.b, 1 - u * u, 0.35);
  },
  /** The sun itself. In the evening it is the moon. */
  good(p, t) {
    if (t < 0.02) return;
    const { x, y, late } = sunAt(p, t);
    const much = Math.min(1, 6 * bump(t / LONG));
    if (late > 0.75) {
      for (const [j, row] of MOON.entries()) for (const [i, sign] of [...row].entries()) if (sign === "w") p.px(Math.round(x) - 2 + i, Math.round(y) - 2 + j, MOONLIGHT, much, i < 2 ? 0.6 : 0.2);
      return;
    }
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const far = Math.abs(dx) + Math.abs(dy);
        if (far <= 3) p.px(x + dx, y + dy, late > 0.2 ? p.b : GOLD, much, far < 2 ? 0.6 : 0.15);
      }
    }
  },
};
