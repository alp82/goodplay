import { A, at, B, dust, form, gone, halo, key, N, pressed, puff, rays, rush, seg, TAU, wink } from "./_lib.js";

// A banana peel lies in wait. A fine top hat walks along, and everybody knows it but the hat.
const GROUND = 28;
function peel(p, x, y, a = 0, flat = 1) {
  at(p, x, y, a, (s) => {
    form(s, (q, c) => {
      for (const way of [-1, 1]) q.poly([[0, -11 * flat], [way * 7, -9 * flat], [way * 14, -5 * flat], [way * 18, 0], [way * 20, 3], [way * 14, 3], [way * 10, -1], [way * 4, -3]], c);
      q.poly([[-4, -10 * flat], [4, -10 * flat], [6, -3], [5, 3], [1, 4], [-3, 3], [-5, -3]], c);
      q.beam(0, -10 * flat, 3, -17 * flat, 4.4, c);
    }, B, { base: 5, hi: 7, lo: 3 });
    for (const way of [-1, 1]) { s.poly([[way * 6, -2], [way * 10, 0], [way * 13, 3], [way * 7, 3]], N[7]); s.line(way * 6, -7 * flat, way * 14, -2, B[3]); } s.line(0, -8 * flat, 0, 1, B[3]); s.rect(1, -19 * flat, 4, 3, N[1]);
  });
}
/** The hat: feet at (x, y). `step` moves its legs, `face` is what it thinks. */
function hat(p, x, y, a, { step = 0, face = "proud", kick = 0, legs = true } = {}) {
  at(p, x, y - 22, a, (s) => {
    if (legs) {
      const l = kick ? [9, 13] : [Math.sin(step) * 6, -Math.sin(step) * 6];
      const h = kick ? [14, 9] : [20 - Math.max(0, Math.cos(step)) * 4, 20 - Math.max(0, -Math.cos(step)) * 4];
      for (const q of [1, 0]) { s.beam(q ? 5 : -5, 6, (q ? 5 : -5) + l[q], h[q], 2.6, N[q ? 3 : 5]); form(s, (d, c) => d.ellipse((q ? 5 : -5) + l[q] + 2, h[q] + 1, 4.6, 2.6, c), B, { base: 3, hi: 5, lo: 1, soft: false }); }
    }
    form(s, (d, c) => { d.poly([[-14, -25], [14, -25], [12, 6], [-12, 6]], c); d.ellipse(0, -25, 14, 3, c); }, A, { base: 3, hi: 6, lo: 1 });
    s.ellipse(0, -25, 12, 1.8, A[2]);
    form(s, (d, c) => { d.beam(-19, 6, 19, 6, 6, c); d.beam(-21, 4, -20, 5, 4, c); d.beam(21, 4, 20, 5, 4, c); }, A, { base: 4, hi: 6, lo: 2, soft: false });
    s.poly([[-12, -4], [13, -4], [12, 3], [-12, 3]], B[4]); s.line(-12, -4, 12, -4, B[6]);
    // A face that has a high opinion of itself.
    if (face === "proud") { s.rect(-9, -15, 6, 2, N[7]); s.rect(-9, -13, 6, 1, A[1]); s.circle(5, -15, 5.500, N[7]); s.circle(5, -15, 4, A[0]); s.rect(5, -17, 3, 3, N[7]); s.line(10, -12, 12, -5, N[6]); }
    else if (face === "oh") { for (const q of [-6, 5]) { s.circle(q, -15, 5, N[7]); s.rect(q - 1, -16, 2, 3, N[0]); } }
    else for (const q of [-6, 5]) { s.line(q - 2, -16, q + 2, -12, N[7]); s.line(q + 2, -16, q - 2, -12, N[7]); }
    const m = face === "oh" ? -9 : -8;
    s.poly([[-13, m - 2], [-10, m], [-5, m - 2], [0, m], [5, m - 2], [10, m], [13, m - 2], [10, m + 3], [5, m + 3], [0, m + 2], [-5, m + 3], [-10, m + 3]], N[7]);
  });
}
const PEEL = [15, GROUND - 3];
const START = -17;
export const sign = {
  area: "mood", groups: ["Humor"], long: { come: 0.6, stay: 2.75, go: 0.35, fast: 4 },
  come({ p, g, t, k }) {
    // The peel is thrown away first. Then the hat is there.
    halo(g, 0, 0, 34, A, 0.3);
    const y = key(t, [0, -30], [0.2, 0, "in"], [0.28, -3, "out"], [0.34, 0, "in"]);
    peel(p, PEEL[0], PEEL[1] + y, t < 0.2 ? -3 + t * 15 : 0, t >= 0.2 && t < 0.25 ? 0.6 : 1);
    dust(p, PEEL[0], GROUND, t - 0.2, { wide: 14, r: 3, long: 0.25 });
    const h = key(t, [0.15, 0.1], [0.34, 1.14, "out"], [0.46, 1]);
    if (t > 0.15) pressed(p, START, GROUND, 2 - h, h, (s) => hat(s, START, GROUND, 0));
    if (k > 8 && k < 12) wink(p, START + 6, -14, [5, 3, 2][k - 9], N[7]);
  },
  stay({ p, g, t }) {
    const SLIP = 0.8;
    const LAND = 1.45;
    const UP = 1.95;
    halo(g, 0, 0, 34, A, 0.3);
    if (t < SLIP) {
      const x = key(t, [0.3, START], [SLIP, PEEL[0] - 5, "line"]);
      const step = t < 0.3 ? 0 : (t - 0.3) * 18;
      peel(p, ...PEEL);
      return hat(p, x, GROUND - Math.abs(Math.sin(step)) * 2, (Math.sin(step) > 0 ? 0.05 : -0.05), { step });
    }
    // It flies, hangs in the air for as long as it takes to understand, and falls.
    const e = t - SLIP;
    const u = seg(t, SLIP, LAND);
    const v = t - LAND;
    const py = key(t, [SLIP, PEEL[1]], [SLIP + 0.35, -20, "out"], [LAND + 0.05, -20], [LAND + 0.3, -14, "in"]);
    if (t < LAND) {
      const y = GROUND - key(t, [SLIP, 0], [SLIP + 0.25, 12, "out"], [SLIP + 0.42, 13], [LAND, 0, "in"]);
      hat(p, PEEL[0] - 5 - 12 * u, y, key(t, [SLIP, 0.2], [SLIP + 0.2, -1.1, "out"], [SLIP + 0.42, -1.25], [LAND, -1.57, "in"]), { face: "oh", kick: 1 });
      peel(p, PEEL[0] + 14 - e * 8, py + 6, e * 9);
      if (e < 0.15) for (const q of [0, 1, 2]) p.line(PEEL[0] + 8 + q * 3, GROUND - 2 - q * 3, PEEL[0] + 15 + q * 3, GROUND - 5 - q * 4, B[6]);
      return;
    }
    if (t < UP) {
      const x = PEEL[0] - 17;
      const s = v < 0.05 ? 0.7 : v < 0.1 ? 1.08 : 1;
      pressed(p, x, GROUND, 2 - s, s, (q) => hat(q, x + 4, GROUND + 6, -1.57, { face: v < 0.45 ? "gone" : "oh", kick: 1 }));
      if (v < 0.3) peel(p, x - 6 + 20 * (1 - v / 0.3), key(v, [0, -20], [0.3, 1, "in"]), v * 14 - 4);
      else peel(p, x - 6, key(v, [0.3, 3], [0.36, 1]), 0, v < 0.36 ? 0.6 : 0.9);
      if (v < 0.1) rays(p, x, GROUND - 6, 20, v < 0.05 ? 28 : 31, 10, N, { turn: Math.PI, sy: 0.5 });
      dust(p, x, GROUND, v, { wide: 24, r: 5, long: 0.25, many: 2 });
      for (let q = 0; q < 2; q += 1) if (v > 0.35) { const a = Math.floor(t * 4) * 1.400 + (q / 2) * TAU; wink(p, x - 8 + Math.cos(a) * 17, -13 + Math.sin(a) * 5, 1 + (Math.sin(a) > 0 ? 1 : 0), N[7], B[6]); }
      return;
    }
    // Up again as if nothing had been, the peel on its head. A shake, and it lies there for the next one.
    const w = t - UP;
    const x = key(t, [UP, PEEL[0] - 17], [UP + 0.2, START, "out"], [2.7, START]);
    const y = GROUND - key(w, [0, 0], [0.1, 9, "out"], [0.2, 0, "in"]);
    const throws = w - 0.55;
    const shake = w > 0.35 && w < 0.5 ? 0.16 : w > 0.35 && w < 0.6 ? -0.16 : 0;
    hat(p, x, y, key(w, [0, -1.2], [0.15, 0.1, "out"], [0.22, 0]) + shake);
    if (throws < 0) peel(p, x + shake * -20, y - 49 + (w < 0.2 ? 4 : 0), shake * 2);
    else { const j = Math.min(1, throws / 0.25); peel(p, x + (PEEL[0] - x) * j, (y - 49) * (1 - j * j) + PEEL[1] * j * j - Math.sin(j * Math.PI) * 5, j < 1 ? j * TAU : 0, j === 1 && throws < 0.3 ? 0.6 : 1); }
    if (w < 0.15) puff(p, x + 12, GROUND - 3, 4, 0.2 + w * 4);
  },
  go({ p, g, k }) {
    // It greets, and slips once more, out of the picture this time.
    halo(g, 0, 0, [34, 32, 26, 0, 0, 0, 0][k], A, 0.28);
    if (k < 3) { hat(p, START + [6, 16, 24][k], GROUND - [0, 7, 20][k], [0.15, -0.7, -1.7][k], { face: k ? "oh" : "proud", kick: k }); return peel(p, PEEL[0] - 3 - k * 9, PEEL[1] - k * 2, -k * 0.6); }
    puff(p, -12, GROUND - 3, 6, 0.3 + (k - 3) * 0.2); 
    gone(p, 12, -4, 34, -28, k - 3, A); if (k < 5) gone(p, -20, 20, -40, 14, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    hat(p, 2, 22 - (k % 2), -0.5, { face: "oh", kick: 1 });
    peel(p, -20, 24 + (k % 2), -0.3);
    rush(p, g, k, n, { long: 28, stretch: 1.06 });
  },
};
