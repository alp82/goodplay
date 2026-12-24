// What the signs share. They are written for pixelfx (https://github.com/patch-gg/pixelfx) and drawn with it: `npm run signs`.
// A sheet has no colors of its own: red is how much of the area's first color is there, green how much of its second one, and blue how much white lies on top. So a new color needs no new sheet.
// A sign draws into `p`, which gets a dark edge, and its light into `g`, which lies behind it and has none.
import { createFrame, painterFor, ramp } from "../../core/index.js";

export const A = ramp(["#2c0000", "#5c0000", "#980000", "#c80000", "#f00000", "#ff0020", "#ff0070", "#ffffff"]);
export const B = ramp(["#002c00", "#005c00", "#009800", "#00c800", "#00f000", "#00ff20", "#00ff70", "#ffffff"]);
/** No color at all, from the night to white. */
export const N = ramp(["#000001", "#000030", "#000060", "#000090", "#0000b8", "#0000d8", "#0000f0", "#ffffff"]);
/** A star with four points, as one sees it for two or three pictures. */
export function wink(p, x, y, arm, c, tip = c) {
  [x, y] = [Math.round(x), Math.round(y)];
  for (let k = 1; k <= arm; k += 1) for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k]]) p.px(x + dx, y + dy, k > arm * 0.6 ? tip : c);
  if (arm > 3) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) p.px(x + dx, y + dy, tip);
  p.px(x, y, c);
}
/** A slice of a ring, thick in the middle and thin at its ends: bright outside, dark inside. `half` is how far it reaches to both sides of `a`. */
export function crescent(p, x, y, r, thick, a, half, C, heat = 0) {
  if (thick < 0.8 || r < 1) return;
  p.arc(x, y, r, (u) => Math.max(0, thick * Math.sin(Math.PI * u) ** 0.7), a - half, a + half, (u, v) => C[Math.min(7, Math.round(3.4 + 2.6 * v + heat))]);
}
/** A burst with uneven points, as a comic has it. `long` stretches it along `lies`. */
export function burst(p, r, long, lies, rng, C, D = C, points = 14) {
  const rs = Array.from({ length: points * 2 }, (_, k) => (k % 2 ? rng.range(0.4, 0.52) : rng.range(0.78, 1.05)));
  const [c, s] = [Math.cos(lies), Math.sin(lies)];
  const shape = (by) => rs.map((q, k) => {
    const a = (k / rs.length) * Math.PI * 2;
    const [u, v] = [Math.cos(a) * r * q * by, Math.sin(a) * r * q * by * long];
    return [u * c - v * s, u * s + v * c];
  });
  const own = (step) => (x, y) => (x * c + y * s < 0 ? C : D)[step];
  p.poly(shape(1), own(4));
  p.poly(shape(0.86), own(5));
  p.poly(shape(0.68), own(6));
  p.poly(shape(0.48), () => C[7]);
}
/** A streak with a thick white head and a thin colored tail. */
export function streak(p, x0, y0, x1, y1, w, C, heat = 0) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let k = 0; k <= n; k += 1) {
    const u = k / n;
    const own = Math.max(1, Math.round(w * u));
    p.rect(Math.round(x0 + (x1 - x0) * u - own / 2), Math.round(y0 + (y1 - y0) * u - own / 2), own, own, C[Math.min(7, Math.round((u > 0.72 ? 7 : u > 0.4 ? 5 : 4) + heat))]);
  }
}
/** Between the two colors. */
export const M = ramp(["#180c00", "#381c00", "#603000", "#884800", "#a86000", "#c07800", "#d09050", "#ffffff"]);

export const [WIDE, HIGH, OX, OY] = [112, 90, 54, 47];
export const FPS = 20;
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const seg = (t, from, to) => clamp((t - from) / (to - from));
const EASE = {
  line: (u) => u, in: (u) => u * u, in3: (u) => u ** 3, out: (u) => 1 - (1 - u) ** 2, out3: (u) => 1 - (1 - u) ** 3, io: (u) => u * u * (3 - 2 * u), snap: (u) => (u < 1 ? 0 : 1),
  back: (u) => 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2,
};
/** A value on its way through moments: `key(t, [0, 5], [0.3, 9, "out"], …)`. The third says how it gets there. */
export function key(t, ...list) {
  if (t <= list[0][0]) return list[0][1];
  for (let k = 1; k < list.length; k += 1) {
    const [[t0, v0], [t1, v1, how = "io"]] = [list[k - 1], list[k]];
    if (t < t1) return v0 + (v1 - v0) * EASE[how]((t - t0) / (t1 - t0));
  }
  return list.at(-1)[1];
}
/** Something that was hit: it swings out within `long` seconds. */
export const ring = (t, much, speed = 26, long = 0.4) => (t < 0 || t > long ? 0 : much * Math.cos(t * speed) * (1 - t / long) ** 1.6);
export const hash = (...list) => {
  let v = 7;
  for (const x of list) v = Math.sin(v * 12.9898 + x * 78.233 + 1.7) * 43758.5453 % 1000;
  return v - Math.floor(v);
};

/** Draws elsewhere, as `p` stands now, and gives the frame back. */
export function apart(p, draw) {
  const f = createFrame(p.w, p.h, p.ox, p.oy);
  const s = painterFor(f);
  Object.assign(s, { tx: p.tx, ty: p.ty, fx: p.fx, cs: p.cs, sn: p.sn });
  draw(s);
  return f;
}
/** Draws with another origin, turned by `angle`, and maybe mirrored. */
export function at(p, x, y, angle, draw, flip = false) {
  const was = [p.tx, p.ty, p.fx, p.cs, p.sn];
  const [X, Y] = [p.toX(x, y), p.toY(x, y)];
  const turn = Math.atan2(p.sn, p.cs) + angle * p.fx;
  p.place(X, Y, flip ? p.fx > 0 : p.fx < 0, turn);
  draw(p);
  [p.tx, p.ty, p.fx, p.cs, p.sn] = was;
}
/**
 * A body with an edge of light above and left, and one of shadow below and right, whatever its outline is. `draw` fills the outline with any color.
 * `base` is its tone, `hi` and `lo` those of its edges. `soft` gives it a second, weaker step inside.
 */
export function form(p, draw, C, { base = 4, hi = Math.min(7, base + 2), lo = Math.max(0, base - 2), soft = true, white = false } = {}) {
  const f = apart(p, (s) => draw(s, 0xffffffff));
  const has = (x, y) => x >= 0 && y >= 0 && x < f.w && y < f.h && f.color[y * f.w + x] !== 0;
  for (let y = 0; y < f.h; y += 1) for (let x = 0; x < f.w; x += 1) {
    if (!has(x, y)) continue;
    let tone = base;
    if (soft && (!has(x, y + 2) || !has(x + 2, y))) tone = base - 1;
    if (soft && (!has(x, y - 2) || !has(x - 2, y))) tone = Math.max(tone, base + 1);
    if (!has(x, y + 1) || (!has(x + 1, y) && has(x, y - 1))) tone = lo;
    else if (!has(x, y - 1) || !has(x - 1, y)) tone = hi;
    p.C[y * p.w + x] = white ? N[7] : C[clamp(tone, 0, 7)];
  }
  return f;
}
/** A round body in the light from above and left. `draw(nx, ny, tone)` may give another color for a point of it. */
export function ball(p, x, y, rx, ry, C, { base = 4, paint } = {}) {
  p.ellipse(x, y, rx, ry, (d, a) => {
    const [nx, ny] = [Math.cos(a) * d, Math.sin(a) * d];
    const l = -nx * 0.55 - ny * 0.7 + Math.sqrt(Math.max(0, 1 - d * d)) * 0.42;
    const tone = l > 0.86 ? base + 2 : l > 0.42 ? base + 1 : l > -0.12 ? base : l > -0.5 ? base - 1 : base - 2;
    return paint?.(nx, ny, clamp(tone, 0, 7)) || C[clamp(tone, 0, 7)];
  });
}
/** The light that a sign throws: it lies around whatever is drawn, in clean steps. `r` says how far it reaches (36 is usual), `k` how strong it is. */
export function halo(g, x, y, r, C = A, k = 0.3) {
  const was = g.frame.light0;
  if (r > 1 && (!was || was.k < k)) g.frame.light0 = { k, far: r / 36, c: C[4] };
}
/** A field of light with an edge, such as the one in front of a lamp. */
export function shine(g, pts, C = A, k = 0.3) {
  const f = apart(g, (s) => s.poly(pts, C[5]));
  for (let i = 0; i < f.color.length; i += 1) if (f.color[i]) g.blendPx(i % f.w, Math.floor(i / f.w), f.color[i], k);
}
/** Gone, as far things go: a stroke along the way, which runs out into a star. `k` is the picture, from 0. */
export function gone(p, x0, y0, x1, y1, k, C = A) {
  if (k < 0 || k > 3) return;
  const [u0, u1] = [[0, 0.75], [0.45, 1], [0.92, 1], [1, 1]][k];
  if (k < 3) streak(p, x0 + (x1 - x0) * u0, y0 + (y1 - y0) * u0, x0 + (x1 - x0) * u1, y0 + (y1 - y0) * u1, [5, 3, 1][k], C, 1);
  if (k > 0) wink(p, x1, y1, [0, 3, 6, 2][k], N[7], C[6]);
}
/** Rays or lines that jump out of a point: from `r0` to `r1`. */
export function rays(p, x, y, r0, r1, many, C, { turn = 0, w = 1, sy = 1, heat = 7 } = {}) {
  for (let k = 0; k < many; k += 1) {
    const a = turn + (k / many) * TAU;
    const long = k % 2 ? 0.8 : 1;
    const [c, s] = [Math.cos(a), Math.sin(a) * sy];
    if (w > 1) p.beam(x + c * r0, y + s * r0, x + c * r1 * long, y + s * r1 * long, w, C[heat]);
    else p.line(x + c * r0, y + s * r0, x + c * r1 * long, y + s * r1 * long, C[heat]);
  }
}
/** A puff of dust: round, light above, dark below, and it is over when `u` is 1. */
export function puff(p, x, y, r, u, C = N, base = 5) {
  if (u <= 0 || u >= 1) return;
  const own = r * (u < 0.3 ? 0.5 + u * 1.7 : 1 - ((u - 0.3) / 0.7) ** 2);
  if (own >= 0.8) p.circle(x, y, own, (d, a) => C[a < -0.3 && a > -2.9 && d > 0.35 ? base + 1 : a > 0.4 && a < 2.7 && d > 0.55 ? base - 2 : base]);
}
/** A few puffs together, that rise and thin out. No two are as large. */
export function smoke(p, x, y, u, { many = 5, wide = 14, rise = 16, r = 5.5, lean = 0, C = N, base = 5, seed = 1 } = {}) {
  if (u <= 0 || u >= 1.4) return;
  for (let k = 0; k < many; k += 1) {
    const v = clamp(u * (0.8 + hash(seed, k) * 0.5) + hash(seed, k, 2) * 0.12);
    puff(p, x + (hash(seed, k, 3) - 0.5) * wide * (0.7 + v) + lean * v, y - v * rise * (0.5 + hash(seed, k, 4)) , r * (0.55 + hash(seed, k, 5) * 0.6), 0.12 + v * 0.88, C, base);
  }
}
/** Dust to both sides where something landed. `t` is the time since then. */
export function dust(p, x, y, t, { wide = 16, r = 4, long = 0.45, many = 3, C = N, base = 5 } = {}) {
  if (t < 0 || t >= long) return;
  const u = t / long;
  for (const way of [-1, 1]) for (let k = 0; k < many; k += 1) puff(p, x + way * (4 + (wide * (k + 1)) / many * EASE.out3(u)), y - k % 2 - 3 * u - r * 0.4, r - k * 0.7, clamp(u * 1.05 + k * 0.08), C, base);
}
/** Pieces that fly off and fall. */
export function bits(p, x, y, t, list, C, { g = 170, long = 0.6 } = {}) {
  if (t < 0 || t > long) return;
  for (const [k, [vx, vy, size = 2, tone = 5]] of list.entries()) {
    const own = t > long * 0.75 ? size - 1 : size;
    if (own > 0 && !(t > long * 0.6 && (k + Math.floor(t * FPS)) % 2)) p.rect(Math.round(x + vx * t - own / 2), Math.round(y + vy * t + (g * t * t) / 2 - own / 2), own, own, C[tone]);
  }
}
/** Draws something and lays it down squeezed, mirrored or cut: `sx` and `sy` around (x, y). For the one or two pictures in which it is hit, and for what turns around itself. */
export function pressed(p, x, y, sx, sy, draw, { white = false, dx = 0, dy = 0 } = {}) {
  if (Math.abs(sx) < 0.02 || Math.abs(sy) < 0.02) return;
  const f = apart(p, draw);
  const [X, Y] = [Math.round(p.toX(x, y)), Math.round(p.toY(x, y))];
  for (let py = 0; py < p.h; py += 1) for (let px = 0; px < p.w; px += 1) {
    const fx = Math.floor(X + (px + 0.5 - dx - X) / sx);
    const fy = Math.floor(Y + (py + 0.5 - dy - Y) / sy);
    if (fx < 0 || fy < 0 || fx >= p.w || fy >= p.h) continue;
    const c = f.color[fy * f.w + fx];
    if (c) p.C[py * p.w + px] = white ? N[7] : c;
  }
}
/** Everything that was drawn becomes white, for the one picture of a blow. */
export function whiten(p) {
  for (let i = 0; i < p.C.length; i += 1) if (p.C[i]) p.C[i] = N[7];
}
/**
 * As if it rushed past to the left: every few rows it is drawn out to another length, the lights in it become lines, and it leaves streaks to the right.
 * `k` is which of the pictures it is; they run in a round of `many`.
 */
export function rush(p, g, k, many, { long = 28, stretch = 1.16, squash = 0.94, x0 = 0, y0 = 0 } = {}) {
  const src = p.C.slice();
  p.C.fill(0);
  g.frame.isTail = true;
  const [cx, cy] = [p.tx + x0, p.ty + y0];
  let y = 0;
  let band = 0;
  while (y < p.h) {
    const high = 1 + Math.floor(hash(band, 3) * 2.99);
    const beat = (hash(band, 5) + k / many) % 1;
    const pull = 0.35 + 0.65 * Math.sin(beat * Math.PI) ** 2;
    const hold = 1 + Math.floor(hash(band, 9) * 3);
    for (let h = 0; h < high && y < p.h; h += 1, y += 1) {
      const sy = Math.floor(cy + (y + 0.5 - cy) / squash);
      if (sy < 0 || sy >= p.h) continue;
      let last = -1;
      let color = 0;
      const lag = Math.round(1.6 * pull);
      let runs = 0;
      for (let x = 0; x < p.w; x += 1) {
        const from = x - lag;
        let sx = Math.floor(cx + (from + 0.5 - cx) / stretch);
        if (sx < 0 || sx >= p.w) continue;
        // Its front stays sharp. Behind it one pixel stands for several.
        const own = src[sy * p.w + sx];
        const held = src[sy * p.w + Math.max(0, sx - (sx % hold))];
        const c = own && held ? held : own;
        if (!c) continue;
        p.C[y * p.w + x] = c;
        runs = last === x - 1 ? runs + 1 : 1;
        [last, color] = [x, c];
      }
      if (last < 0) continue;
      // What is thin leaves little behind it.
      const reach = Math.round(Math.min(long, 6 + runs * 1.4) * pull);
      for (let q = 1; q <= reach; q += 1) {
        const u = q / reach;
        // Its first piece still belongs to it. The rest is light.
        const x = last + q;
        if (x >= p.w - 1 || (u > 0.66 && u < 0.78)) continue;
        if (u < 0.22) p.C[y * p.w + x] = color;
        else g.C[y * p.w + x] = ((color & 0xffffff) | (Math.round((u < 0.45 ? 0.8 : u < 0.67 ? 0.5 : 0.28) * 255) << 24)) >>> 0;
      }
    }
    band += 1;
  }
}
/** Seen from the side for a moment while it turns around: 1 is its front, 0 its edge, -1 its back. */
export const turned = (u) => { const c = Math.cos(u * Math.PI); return Math.abs(c) < 0.08 ? 0.08 : c; };
/** Two eyes that look somewhere. `shut` closes them, `wide` opens them. */
export function eyes(p, x, y, { gap = 4, rx = 2.6, ry = 3.4, look = 0, up = 0, shut = false, sad = false, happy = false, ink = N[0], white = N[7] } = {}) {
  for (const way of [-1, 1]) {
    const ex = Math.round(x + way * gap);
    if (happy) { p.line(ex - 2, y + 1, ex, y - 1, ink); p.line(ex, y - 1, ex + 2, y + 1, ink); continue; }
    if (shut) { p.rect(ex - 2, y, 4, 1, ink); continue; }
    p.ellipse(ex, y, rx + 0.9, ry + 0.9, ink);
    p.ellipse(ex, y, rx, ry, white);
    p.rect(ex - 1 + look, Math.round(y - 1 + up), 2, 2, ink);
    if (sad) p.line(ex + way * 3, y - ry + 1, ex - way * 2, y - ry - 1, ink);
  }
}
/** A straight thing that somebody draws in one go, from its foot. */
export const grown = (t, from, long = 0.18) => key(t, [from, 0], [from + long * 0.65, 1.12, "out"], [from + long, 1]);
