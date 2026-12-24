import { A, at, B, bits, dust, form, gone, halo, hash, key, M, N, pressed, ring, rush, TAU, wink } from "./_lib.js";

// A snow globe. Whoever shakes it gets another world: a forest, a desert, a city on another planet.
const [X, Y, R] = [0, -5, 29];
const FLOOR = 13;
const inside = (x, y) => (x - X) ** 2 + (y - Y) ** 2 < (R - 2) ** 2;
const only = (p, draw) => { const was = p.C.slice(); draw(p); for (let y = -47; y < 43; y += 1) for (let x = -54; x < 58; x += 1) { const i = (y + p.ty) * p.w + x + p.tx; if (!inside(x + 0.5, y + 0.5) && i >= 0 && i < p.C.length && x + p.tx >= 0 && x + p.tx < p.w) p.C[i] = was[i]; } };
const ground = (p, C, base) => { p.shade(X - R, Y, X + R, Y + R, (x, y) => (y > FLOOR + Math.sin(x * 0.17) * 1.6 ? C[y < FLOOR + 3 + Math.sin(x * 0.17) * 1.6 ? base + 1 : base] : 0)); };
const WORLDS = [
  (p) => { p.circle(X, Y, R - 2, (d, a) => B[a < -0.3 && a > -2.9 && d > 0.6 ? 3 : 2]); ground(p, N, 6); for (const [x, y, s] of [[-15, FLOOR + 2, 0.8], [13, FLOOR + 1, 0.86], [-1, FLOOR + 4, 1.150]]) { p.rect(x - 1, y - 3, 3, 5, M[1]); for (const [v, w] of [[-3, 10], [-11, 8], [-18, 5]]) { form(p, (q, c) => q.poly([[x - w * s, y + v * s], [x, y + (v - 12) * s], [x + w * s, y + v * s]], c), A, { base: 4, hi: 6, lo: 2 }); p.poly([[x - 3 * s, y + (v - 8) * s], [x, y + (v - 12) * s], [x + 3 * s, y + (v - 8) * s]], N[7]); } } },
  (p) => { p.circle(X, Y, R - 2, (d, a) => M[a < 0 ? 5 : 4]); p.circle(X + 12, Y - 13, 6, N[7]); p.shade(X - R, Y, X + R, Y + R, (x, y) => (y > 4 + Math.sin(x * 0.12 + 1) * 4 ? M[3] : 0)); ground(p, M, 5); form(p, (s, c) => { s.beam(-7, FLOOR + 5, -7, -10, 6, c); s.beam(-7, 3, -16, 3, 4.4, c); s.beam(-16, 3, -16, -5, 4.4, c); s.beam(-7, 7, 3, 7, 4.4, c); s.beam(3, 7, 3, -3, 4.4, c); }, A, { base: 4, hi: 6, lo: 2 }); p.rect(-9, -8, 1, 18, A[6]); p.circle(-7, -13, 2, N[7]); for (const [u, w] of [[13, 7], [19, 4]]) p.rect(u - w / 2, FLOOR + 5, w, 1, M[3]); },
  (p) => { p.circle(X, Y, R - 2, () => N[1]); for (const [x, y] of [[-17, -14], [-6, -25], [8, -21], [20, -6], [-21, 0]]) p.px(x, y, N[7]); p.circle(-11, -17, 5, (d, a) => B[a < 0 ? 6 : 4]); p.line(-20, -14, -3, -20, B[7]); ground(p, B, 3); for (const [x, w, h] of [[-15, 7, 13], [-6, 8, 24], [4, 7, 17], [13, 8, 28]]) { form(p, (s, c) => { s.rect(x, FLOOR + 4 - h, w, h, c); }, N, { base: 4, hi: 7, lo: 2, soft: false }); for (let v = 3; v < h - 2; v += 4) p.rect(x + 2, FLOOR + 4 - h + v, w - 4, 2, A[6]); p.rect(x + w / 2, FLOOR - 1 - h, 1, 5, N[6]); } form(p, (s, c) => { s.circle(-1, FLOOR + 5, 7, c); }, A, { base: 4, hi: 7, lo: 2 }); p.shade(-10, FLOOR + 5, 8, FLOOR + 14, () => B[3]); },
];
function glass(p) {
  p.ring(X, Y, R, 2, (v, a) => (a < -0.6 && a > -2.6 ? N[7] : a > 0.5 && a < 2.4 ? B[3] : B[5]));
  p.arc(X, Y, R - 5, 2.400, Math.PI + 0.35, Math.PI + 1.150, N[7]); p.arc(X, Y, R - 5, 2.400, Math.PI + 1.300, Math.PI + 1.450, N[7]);
}
function foot(p) {
  form(p, (s, c) => { s.poly([[-20, 20], [20, 20], [25, 34], [-25, 34]], c); s.rect(-28, 32, 56, 5, c); }, M, { base: 3, hi: 6, lo: 1 });
  p.rect(-8, 25, 16, 5, N[6]); p.rect(-6, 27, 12, 1, N[3]);
}
/** The snow: it whirls while it is shaken and sinks afterwards. */
function flakes(p, wild, t) {
  for (let k = 0; k < 18; k += 1) {
    const r = 4 + hash(k) * 21;
    const a = hash(k, 2) * TAU + (wild > 0.5 ? t * (9 + hash(k, 4) * 6) : 0);
    const x = X + Math.cos(a) * r + (wild > 0.5 ? 0 : (hash(k, Math.floor(t * 4)) > 0.5 ? 1 : 0));
    const y0 = Y + Math.sin(a) * r;
    const y = wild > 0.5 ? y0 : y0 + (1 - wild * 2) * (20 + hash(k, 3) * 28);
    if (y < FLOOR + 6) p.rect(Math.round(x), Math.round(y), k % 3 ? 2 : 3, 2, N[7]);
  }
}
const globe = (p, which, wild, t) => { only(p, (s) => { WORLDS[which](s); if (wild >= 1) s.circle(X, Y, R - 2, (d, a) => (Math.floor((a / TAU) * 6 + d * 3 - Math.floor(t * 10) * 2 + 60) % 3 ? N[6] : N[7])); if (wild > 0 && wild < 1) flakes(s, wild, t); }); glass(p); foot(p); };
export const sign = {
  area: "world", groups: ["Worlds"], shift: [0, -1], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // Set down so hard that it snows.
    halo(g, 0, 0, 36, B, 0.28);
    const y = key(t, [0, -7], [0.1, 0, "in"]);
    const s = key(t, [0, 0.7], [0.1, 0.86, "snap"], [0.2, 1.05, "out"], [0.28, 1]);
    pressed(p, 0, 37, 2 - s, s, (q) => globe(q, 0, key(t, [0.1, 0.5], [0.55, 0.32]), t), { dy: y });
    dust(p, 0, 37, t - 0.1, { wide: 26, r: 4, long: 0.3 });
    if (k > 6 && k < 10) wink(p, X - 15, Y - 19, [6, 4, 2][k - 7], N[7], B[6]);
  },
  stay({ p, g, t }) {
    const LONG = 1;
    const q = Math.min(2, Math.floor(t / LONG));
    const e = t - q * LONG;
    halo(g, 0, 0, 36, [B, A, B][q], 0.28);
    // It rests, is seized, shaken three times, and set down: another world, still full of snow.
    const SHAKE = 0.6;
    const v = e - SHAKE;
    const isShaken = v >= 0;
    const way = isShaken ? [-1, 1, -1, 1][Math.min(3, Math.floor(v / 0.1))] : 0;
    const a = isShaken ? way * 0.22 : ring(e, 0.1, 24, 0.2);
    const first = q === 0 && e < 0.4 ? 0.32 - e * 0.5 : 0.5 - e * 0.95;
    const wild = isShaken ? (v > 0.1 ? 1 : 0.8) : Math.max(0, first);
    at(p, way * 2, 34 - (isShaken ? 1 : 0), a, (s) => { at(s, 0, -34, 0, (d) => globeAt(d, v > 0.2 ? (q + 1) % 3 : q, wild, t)); });
    if (isShaken) for (const w of [-1, 1]) for (const [y, l] of [[-22, 5], [-12, 7], [-2, 5]]) p.line(w * 37 + way, y, w * (38 + l) + way, y - 1, N[7]);
  },
  go({ p, g, k }) {
    // It rolls off its foot and bursts, and all the snow is outside.
    halo(g, 0, 0, [36, 32, 18, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) { pressed(p, 0, 37, [1.06, 0.8, 0.4][k], [0.9, 0.7, 0.25][k], (s) => globe(s, 0, 0.8, k * 0.05)); }
    bits(p, X, Y, (k - 0.5) * 0.05, Array.from({ length: 12 }, (_, q) => [Math.cos(q * 0.9) * (70 + q * 6), Math.sin(q * 0.9) * 90 - 60, 3 + (q % 2), 7 - (q % 3)]), N, { long: 0.36, g: 240 });
    if (k > 2) gone(p, 0, Y, 20, -34, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, B, 0.3);
    p.tx -= 2; globe(p, 0, 0.8, k * 0.12); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.08 });
  },
};
/** The same when it lies at a slant: drawn upright, then turned by whole pixels. */
function globeAt(p, which, wild, t) {
  const [c, s] = [p.cs, p.sn];
  if (Math.abs(s) < 0.002) return globe(p, which, wild, t);
  const src = p.C.slice();
  const [tx, ty] = [p.tx, p.ty];
  p.C.fill(0);
  [p.cs, p.sn] = [1, 0];
  [p.tx, p.ty] = [54, 47];
  globe(p, which, wild, t);
  const own = p.C.slice();
  p.C.set(src);
  for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) {
    const [dx, dy] = [x + 0.5 - tx, y + 0.5 - ty];
    const [u, v] = [Math.floor(dx * c + dy * s + 54), Math.floor(-dx * s + dy * c + 47)];
    if (u >= 0 && v >= 0 && u < p.w && v < p.h && own[v * p.w + u]) p.C[y * p.w + x] = own[v * p.w + u];
  }
  [p.cs, p.sn, p.tx, p.ty] = [c, s, tx, ty];
}
