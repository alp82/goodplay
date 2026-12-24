import { A, at, B, bits, form, gone, halo, key, N, pressed, puff, rays, rush, wink } from "./_lib.js";

// An arm grows with every pull: more, more, too much. Then the air goes out of it.
function arm(p, { bulge = 0, bend = 0, fist = 0, tears = false } = {}) {
  const [ex, ey] = [-16, 15];
  const a = -1.42 + bend;
  const [hx, hy] = [ex + Math.cos(a) * 25, ey + Math.sin(a) * 25];
  // The upper arm with its muscle, and the shirt that it comes out of.
  form(p, (s, c) => {
    s.beam(24, 15, ex, ey, 15, c);
    s.circle(ex - 0.5, ey, 7.6, c);
    s.beam(ex, ey, hx, hy, 11, c);
    s.ellipse(ex + 2.5, ey - 9, 7, 9, c);
    s.ellipse(5, 12 - bulge * 0.72, 11 + bulge * 0.34, 7 + bulge, c);
    s.ellipse(4, 20, 14, 5 + bulge * 0.18, c);
  }, A, { base: 4, hi: 7, lo: 2 });
  // Where the muscle ends, and its shine.
  p.arc(5, 12 - bulge * 0.72, 10 + bulge * 0.5, 1.2, 0.35, 1.25, A[2]);
  if (bulge > 2) p.arc(5, 12 - bulge * 0.72, 7 + bulge * 0.72, 2, -1.75, -0.95, N[7]);
  p.arc(ex + 1, ey - 2, 7, 1.2, -0.3, 0.7, A[2]);
  form(p, (s, c) => { s.circle(hx + 1, hy - 5, 8.4 + fist, c); s.rect(hx - 4, hy - 6, 14, 9, c); }, A, { base: 4, hi: 7, lo: 2 });
  for (const q of [0, 1, 2]) p.rect(hx + 2, hy - 8 + q * 3, 5 + fist, 1, A[2]);
  p.beam(hx - 3, hy - 1, hx + 2, hy - 2, 3, A[6]);
  form(p, (s, c) => s.poly(tears ? [[22, 3], [34, 4], [34, 25], [21, 24], [25, 19], [20, 14], [25, 9]] : [[20, 5], [34, 4], [34, 25], [20, 24]], c), B, { base: 4, hi: 6, lo: 2 });
  p.rect(32, 6, 2, 18, B[2]);
}
const up = (p, x, y, C, w = 5) => { for (let q = 0; q < w; q += 1) { p.rect(x - q - 1, y + q, 2, 3, C); p.rect(x + q, y + q, 2, 3, C); } };
export const sign = {
  area: "action", groups: ["Getting stronger"], long: { come: 0.55, stay: 2.7, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It is thrown in from the side and pulls itself up.
    const x = key(t, [0, 26], [0.15, -3, "out"], [0.25, 0]);
    halo(g, 0, 0, 30, A, 0.28);
    pressed(p, 34, 15, key(t, [0, 0.45], [0.15, 1.05, "out"], [0.25, 1]), key(t, [0, 0.6], [0.15, 1]), (s) => arm(s, { bend: key(t, [0.1, 0.9], [0.3, -0.12, "out"], [0.45, 0.04]), bulge: key(t, [0.15, -2], [0.32, 3, "back"], [0.5, 0]) }));
    if (t < 0.15) for (const y of [2, 10, 18]) p.rect(-26 + x, y, 9, 1, A[5]);
    if (k === 6) wink(p, 8, -4, 5, N[7], A[6]);
  },
  stay({ p, g, t, k }) {
    const POP = 1.75;
    // Each pull takes back first and then goes further than the last one.
    const bulge = key(t, [0.1, 0], [0.2, -2], [0.32, 6, "back"], [0.6, 4], [0.72, 2], [0.84, 11, "back"], [1.12, 9], [1.24, 6], [1.38, 17, "back"], [POP - 0.12, 16.5], [POP, 19, "in"], [POP + 0.05, 13], [2.2, -3, "out"], [2.45, 1], [2.6, 0]);
    const bend = key(t, [0.1, 0.04], [0.2, 0.3], [0.32, -0.02, "out"], [0.6, 0.04], [0.72, 0.4], [0.84, -0.06, "out"], [1.12, 0], [1.24, 0.5], [1.38, 0.06, "out"], [POP, 0.02], [2.2, 0.42, "out"], [2.5, 0.04]);
    const shake = t > 1.4 && t < POP ? (k % 2 ? 1 : -1) : 0;
    const flat = t > POP + 0.05 && t < 2.2 ? (Math.floor(k) % 2 ? 1 : -1) : 0;
    halo(g, 0, 0, 34 + bulge * 0.4, A, 0.26 + Math.max(0, bulge) * 0.01);
    pressed(p, 28, 15, 1, 1, (s) => arm(s, { bulge: bulge + (shake ? 0.8 * shake : 0), bend, fist: bulge > 14 ? 1 : 0, tears: t > 0.84 && t < 2.35 }), { dx: shake, dy: flat });
    for (const [n, at0] of [0.32, 0.84, 1.38].entries()) {
      const e = t - at0;
      if (e < 0 || e > 0.42) continue;
      for (let q = 0; q <= n; q += 1) up(p, 18 + (q % 2) * 9 - n * 2, -13 - n * 2 - key(e, [0, 0], [0.4, 15, "out"]) + q * 6, e < 0.1 ? N[7] : e < 0.3 ? B[5] : B[3], e > 0.34 ? 3 : 4);
    }
    // The sleeve gives up, piece by piece.
    bits(p, 24, 6, t - 0.84, [[40, -50, 3, 5], [15, -70, 2, 6], [60, -20, 2, 4]], B, { long: 0.5 });
    if (t >= POP && t < 2.25) {
      const e = t - POP;
      for (let q = 0; q < 5; q += 1) { const v = (e * 3.2 + q / 5) % 1; if (e * 3.2 > v - 0.2) puff(p, 14 + v * 15, 0 - v * 17 + (q % 2) * 5, 3.500, 0.15 + v * 0.8, N, 5); }
      if (e < 0.05) rays(p, 6, 2, 16, 23, 12, N, { turn: 0.1 });
    }
    if (t > 2.4 && t < 2.6) { p.rect(-26, -9 + (t - 2.4) * 40, 2, 3, N[6]); }
  },
  go({ p, g, k }) {
    // One last blow straight up, and it is through the roof.
    halo(g, 0, 0, [32, 34, 30, 0, 0, 0, 0][k], A, 0.3);
    if (k < 3) return pressed(p, 0, 24, [1.08, 0.94, 0.7][k], [0.88, 1.06, 1.08][k], (s) => arm(s, { bulge: 6, bend: [0.4, 0, 0][k], fist: k }));
    gone(p, 0, 26, 0, -28, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    at(p, -4, 4, -0.18, (s) => arm(s, { bulge: 9, bend: 0.12 + (k % 2) * 0.05, fist: 1, tears: true }));
    rush(p, g, k, n, { long: 28, stretch: 1.02, squash: 0.92 });
  },
};
