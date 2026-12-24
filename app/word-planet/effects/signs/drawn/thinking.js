import { A, at, B, dust, eyes, form, gone, halo, key, N, pressed, rays, ring, rush, wink } from "./_lib.js";

// A brain at the weights. One more, and one more, and there it is: another fold.
const [X, Y] = [0, 8];
const LUMPS = [[-15, -2, 9], [-10, -10, 9], [-1, -13, 9.500], [9, -11, 9], [15, -3, 9], [13, 6, 7.500], [-13, 6, 7.500], [0, 2, 13]];
function brain(p, x, y, big = 0, { face = "calm" } = {}) {
  form(p, (s, c) => { for (const [u, v, r] of LUMPS) s.circle(x + u * (1 + big * 0.06), y + v * (1 + big * 0.05), r + big * 0.8, c); s.rect(x - 8, y + 8, 16, 6, c); if (big > 0.5) s.circle(x + 3, y - 20, 7 * big, c); }, A, { base: 4, hi: 7, lo: 2 });
  // The folds. One of them is new.
  const F = A[2];
  p.line(x, y - 21, x - 1, y - 5, F);
  for (const [cx, cy, r, a0, a1] of [[-12, -8, 6, 0.4, 3.2], [-8, -13, 4, 3.6, 6], [-18, -1, 4, 5, 7.6], [11, -10, 6, 0, 2.7], [8, -14, 4, 3.4, 5.9], [18, 0, 4, 1.8, 4.6]]) { p.arc(x + cx, y + cy, r, 1.2, a0, a1, F); p.arc(x + cx, y + cy + 1, r, 1, a0 + 0.3, a1 - 0.3, A[5]); }
  if (big > 0.5) { p.arc(x + 3, y - 20, 5, 1.300, 0.2, 4.4, B[5]); p.arc(x + 3, y - 20, 2, 1, 1, 4, B[6]); }
  // A band against the sweat.
  form(p, (s, c) => s.poly([[x - 23, y - 4], [x + 23, y - 4], [x + 23, y], [x - 23, y]], c), B, { base: 4, hi: 6, lo: 2, soft: false });
  if (face === "hard") { for (const w of [-1, 1]) { p.line(x + w * 9, y + 3, x + w * 4, y + 5, N[0]); p.line(x + w * 4, y + 5, x + w * 9, y + 7, N[0]); } p.rect(x - 4, y + 9, 9, 3, N[0]); p.rect(x - 3, y + 10, 7, 1, N[7]); }
  else eyes(p, x, y + 5, { gap: 6, rx: 2.4, ry: 3, happy: face === "glad", up: face === "up" ? -1 : 0 });
  if (face === "glad") p.poly([[x - 3, y + 9], [x + 4, y + 9], [x + 1, y + 13]], N[0]);
  else if (face !== "hard") p.rect(x - 2, y + 10, 4, 1, N[0]);
}
/** The dumbbell and the two arms that hold it. `h` is how high: 0 before the chest, 1 up. */
function lift(p, x, y, h, tilt = 0) {
  const by = y + 4 - h * 34;
  for (const way of [-1, 1]) {
    const hy = by + way * tilt * 14;
    const ex = x + way * (29 - h * 4);
    const ey = y + 8 - h * 10;
    p.beam(x + way * 18, y + 8, ex, ey, 3.4, A[3]); p.beam(ex, ey, x + way * 15, hy, 3.4, A[4]);
  }
  at(p, x, by, tilt, (s) => {
    form(s, (d, c) => d.rect(-26, -1, 52, 3, c), N, { base: 5, hi: 7, lo: 3, soft: false });
    for (const way of [-1, 1]) { form(s, (d, c) => { d.rect(way * 26 - 3, -9, 6, 18, c); }, B, { base: 4, hi: 6, lo: 2 }); form(s, (d, c) => { d.rect(way * 31 - 2, -6, 4, 12, c); }, B, { base: 3, hi: 5, lo: 1 }); s.circle(way * 15, 0.5, 3, A[5]); }
  });
}
const legs = (p, x, y, bend = 0) => { for (const way of [-1, 1]) { p.beam(x + way * 5, y + 13, x + way * (8 + bend), y + 19, 3, A[3]); form(p, (s, c) => s.ellipse(x + way * (10 + bend), y + 21, 5, 2.6, c), N, { base: 5, hi: 7, lo: 3 }); } };
export const sign = {
  area: "brains", groups: ["Thinking"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It hops in, and the weight is thrown to it.
    halo(g, 0, 0, 36, A, 0.28);
    const s = key(t, [0, 0.3], [0.12, 1.12, "out"], [0.18, 0.92], [0.24, 1]);
    pressed(p, X, 30, 2 - s, s, (q) => { legs(q, X, Y); brain(q, X, Y, 0, { face: t < 0.3 ? "up" : "calm" }); });
    dust(p, X, 30, t - 0.1, { wide: 16, r: 3, long: 0.25 });
    if (t > 0.16) lift(p, X, Y, key(t, [0.16, 1.15], [0.32, 1], [0.38, 0.9], [0.5, 1]), key(t, [0.16, 0.5], [0.32, 0]));
    if (k === 7) rays(p, X, Y - 30, 16, 22, 8, N, { sy: 0.5 });
  },
  stay({ p, g, t, k }) {
    const DONE = 2.02;
    const e = t - DONE;
    halo(g, 0, 0, 36, e >= 0 && e < 0.15 ? B : A, e >= 0 && e < 0.15 ? 0.5 : 0.28);
    // Down and up, down and up more slowly, and the third one hangs halfway.
    const h = key(t, [0.2, 1], [0.4, 0, "io"], [0.6, 1, "out"], [0.72, 1], [0.95, 0, "io"], [1.3, 1.02, "io"], [1.4, 1], [1.55, 0, "in"], [1.68, 0.5, "out"], [1.9, 0.5], [DONE, 1.06, "in"], [2.6, 1]);
    const hard = t > 1.55 && t < DONE;
    const shake = hard ? (Math.floor(k / 2) % 2 ? 1 : -1) : 0;
    const bend = (1 - Math.min(1, h)) * 3;
    const big = key(t, [DONE, 0], [DONE + 0.08, 1.35, "out"], [DONE + 0.18, 1], [2.72, 1], [2.85, 0, "in"]);
    legs(p, X, Y, bend);
    const y = Y + Math.round(bend * 0.8);
    brain(p, X + shake, y, big, { face: hard ? "hard" : e > 0.1 && t < 2.75 ? (t < 2.35 ? "up" : "glad") : "calm" });
    lift(p, X + shake, y, h, shake * 0.07 + ring(e, 0.08, 28, 0.35));
    if (hard) for (let q = 0; q < 3; q += 1) { const v = ((t - 1.55) * 2.4 + q / 3) % 1; p.rect(X + [-27, 25, 28][q], y - 6 + v * 16 - q * 4, 2, 3, N[7]); }
    if (e >= 0 && e < 0.15) rays(p, X + 3, y - 20, 9, e < 0.05 ? 15 : 18, 9, e < 0.05 ? N : B);
    if (e > 0.2 && e < 0.36) wink(p, X + 9, y - 24, e < 0.3 ? 5 : 2, N[7], B[6]);
  },
  go({ p, g, k }) {
    // Too heavy after all: down goes the weight, up goes the brain.
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pressed(p, X, 30, [1.06, 0.8, 0.5][k], [0.86, 1.1, 1.05][k], (s) => { legs(s, X, Y); brain(s, X, Y, 0, { face: "up" }); }, { dy: [0, -6, -18][k] }); lift(p, X, Y, [0.4, -0.3, -0.5][k]); }
    dust(p, X, 30, (k - 1) * 0.07, { wide: 34, r: 5, many: 4, long: 0.4 });
    if (k > 2) gone(p, X, -8, 10, -36, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; legs(p, X, Y, k % 2 ? 3 : 0); brain(p, X, Y, 0, { face: "hard" }); lift(p, X, Y, 1, -0.1); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
