import { A, B, ball, dust, form, gone, halo, key, N, pressed, rays, ring, rush, TAU, whiten, wink } from "./_lib.js";

// A loudspeaker gives all it has, and more, until its own cone hangs out on a spring.
const [X, Y] = [0, 27];
function box(p, w = 1) {
  form(p, (s, c) => s.rect(X - 19 * w, Y - 56, 38 * w, 56, c), A, { base: 3, hi: 6, lo: 1 });
  p.rect(X - 15, Y - 52, 30, 48, A[2]);
  for (const [x, y] of [[-17, -54], [15, -54], [-17, -4], [15, -4]]) p.rect(X + x, Y + y, 2, 2, N[6]);
  p.rect(X - 14, Y, 7, 2, N[1]); p.rect(X + 7, Y, 7, 2, N[1]);
}
const tweeter = (p, push) => { p.circle(X, Y - 43, 7, N[1]); p.circle(X, Y - 43, 5.500, B[3]); ball(p, X, Y - 43, 3 + push, 3 + push, B, { base: 5 }); };
/** The large cone. `push` moves it towards us: the ring opens and the middle grows. */
function cone(p, x, y, push, isOut = false) {
  p.circle(x, y, 14.5, N[isOut ? 0 : 1]);
  p.circle(x, y, 13 + push * 0.6, (d, a) => (d > 0.82 ? N[3 + (a < -0.4 && a > -2.6 ? 1 : 0)] : B[a > 0.3 && a < 2.8 ? 4 : 2]));
  p.ring(x, y, 9.500 + push * 0.5, 1, B[1]);
  ball(p, x, y, 5 + push * 1.3, 5 + push * 1.3, N, { base: 5 });
}
const waves = (p, k, heat, many = 2) => { for (const way of [-1, 1]) for (let q = 0; q < many; q += 1) { const r = 26 + q * 7 + (k % 2) * 3; const a = way > 0 ? 0 : Math.PI; p.arc(X, Y - 20, r, 2, a - 0.42 - q * 0.04, a + 0.42 + q * 0.04, (q % 2 ? A : B)[Math.min(7, 5 + heat)]); } };
/** The spring, seen from the side, from the hole to the cone. */
function spring(p, x0, y0, x1, y1) {
  const n = 9;
  const [dx, dy] = [(x1 - x0) / n, (y1 - y0) / n];
  const l = Math.hypot(dx, dy) || 1;
  const pts = Array.from({ length: n * 2 + 1 }, (_, k) => { const w = k === 0 || k === n * 2 ? 0 : k % 2 ? 5 : -5; return [x0 + (dx * k) / 2 - (dy / l) * w, y0 + (dy * k) / 2 + (dx / l) * w]; });
  for (let k = 1; k < pts.length; k += 1) p.beam(...pts[k - 1], ...pts[k], 2.2, N[k % 2 ? 7 : 4]);
}
export const sign = {
  area: "mood", groups: ["Sound"], long: { come: 0.55, stay: 2.8, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It lands with a thud, coughs once, and is on.
    halo(g, 0, 0, 36, A, 0.3);
    const y = key(t, [0, -15], [0.15, 0, "in"], [0.25, -4, "out"], [0.32, 0, "in"]);
    const s = key(t, [0.14, 1], [0.15, 0.82, "snap"], [0.24, 1.05, "out"], [0.32, 1]);
    pressed(p, X, Y, 2 - s, s, (q) => { box(q); tweeter(q, 0); cone(q, X, Y - 19, t > 0.4 && t < 0.48 ? 2.5 : 0); }, { dy: y });
    dust(p, X, Y + 1, t - 0.15, { wide: 24, r: 4, long: 0.3 });
    if (t > 0.4) waves(p, k, 0, t > 0.45 ? 2 : 1);
  },
  stay({ p, g, t, k }) {
    const POP = 1.4;
    const IN = 2.45;
    const e = t - POP;
    const isOut = e >= 0 && t < IN;
    // Five beats, and each is louder than the one before.
    const n = Math.floor(t / 0.28);
    const v = (t % 0.28) / 0.28;
    const loud = t < POP ? n * 0.25 : 0;
    const push = isOut ? 0 : t >= IN ? ring(t - IN, 3, 24, 0.35) : key(v, [0, 1.5 + loud * 2], [0.5, -0.6, "out"], [1, 0]);
    const shake = !isOut && t < POP && v < 0.36 && n > 1 ? (k % 2 ? 1 : -1) * (n - 1) * 0.6 : 0;
    halo(g, 0, 0, 36, isOut ? A : B, isOut ? 0.24 : v < 0.4 ? 0.32 + loud * 0.1 : 0.26);
    const swell = !isOut && t < POP ? 1 + (v < 0.4 ? 0.03 + loud * 0.03 : 0) : 1;
    pressed(p, X, Y, swell, swell, (s) => { box(s); tweeter(s, isOut ? 0 : push * 0.4); if (isOut) { s.circle(X, Y - 19, 14.5, N[1]); s.circle(X, Y - 19, 11, N[0]); } else cone(s, X, Y - 19, push); }, { dx: Math.round(shake) });
    if (!isOut && t < POP && v < 0.72) waves(p, Math.floor(v * 4), v < 0.3 ? 2 : 0, v < 0.2 ? 1 : 2);
    if (isOut) {
      // Out it shoots, bounces on its spring, hangs, and looks sorry.
      const far = key(e, [0, 4], [0.1, 32, "out"], [0.25, 21], [0.4, 28], [0.55, 24], [0.82, 24], [0.9, 30, "out"], [1.05, 0, "in"]);
      const sag = key(e, [0.1, -4], [0.4, 3], [0.55, 8], [0.7, 6], [0.9, 6], [1.05, 0]);
      const [cx, cy] = [X + far, Y - 19 + sag + ring(e - 0.1, 5, 22, 0.6)];
      spring(p, X, Y - 19, cx, cy);
      form(p, (s, c) => { s.ellipse(cx + 1, cy, 7, 13, c); }, N, { base: 3, hi: 5, lo: 1 });
      p.ellipse(cx + 3, cy, 5, 10.5, (d, a) => B[a > 0.3 && a < 2.8 ? 4 : 2]); ball(p, cx + 4, cy, 3.4, 4.6, N, { base: 5 });
      if (e < 0.05) whiten(p);
      if (e < 0.15) rays(p, X, Y - 19, 17, e < 0.05 ? 25 : 29, 12, N, { w: e < 0.05 ? 2 : 1 });
      if (e > 0.3 && e < 0.8) for (const q of [0, 1]) p.arc(cx + 2, cy, 17 + q * 0, 1, q ? 1.9 : -1.9 + TAU / 2 + 1.1, q ? 2.3 : -1.9 + TAU / 2 + 1.5, A[5]);
    }
    if (t >= IN && t < IN + 0.1) { rays(p, X, Y - 19, 17, 23, 10, A, { turn: 0.3 }); wink(p, X + 13, Y - 50, 4, N[7]); }
  },
  go({ p, g, k }) {
    // One last beat, and it blows itself up to nothing.
    halo(g, 0, 0, [38, 36, 26, 0, 0, 0, 0][k], B, [0.5, 0.3, 0.26, 0, 0, 0, 0][k]);
    if (k < 3) pressed(p, X, -2, [1.1, 0.8, 0.36][k], [1.06, 0.84, 0.4][k], (s) => { box(s); tweeter(s, 0); cone(s, X, Y - 19, [4, 0, 0][k]); });
    if (k > 0 && k < 5) for (const q of [0, 1]) p.ring(X, -2, 14 + k * 5 + q * 6, k < 3 ? 2 : 1, (_, a) => (Math.sin(a * 5 + q * 2) > -0.2 + k * 0.2 ? (q ? A : B)[6] : 0));
    if (k > 2) gone(p, 0, 0, 0, -2, k - 3 + 1, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 40, A, 0.34);
    box(p); tweeter(p, k % 2); cone(p, X, Y - 19, (k % 2) * 2.5);
    rush(p, g, k, n, { long: 30, stretch: 1.1 });
  },
};
