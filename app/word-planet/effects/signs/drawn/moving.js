import { A, at, B, dust, form, gone, halo, key, N, pressed, puff, rush, smoke } from "./_lib.js";

// Two shoes run without anybody in them. A thorn stands in their way, they jump, and look for something to stand on.
const GROUND = 24;
function shoe(p, x, y, a, near = true, wing = 0) {
  const base = near ? 4 : 3;
  // Drawn in the size of a foot, and shown a quarter larger.
  const L = 1.28;
  at(p, x, y, a, (q0) => {
    const s = { beam: (a0, b0, a1, b1, w, c) => q0.beam(a0 * L, b0 * L, a1 * L, b1 * L, w * L, c), rect: (rx, ry, w, h, c) => q0.rect(Math.round(rx * L), Math.round(ry * L), Math.round(w * L), Math.max(1, Math.round(h * L)), c), poly: (list, c) => q0.poly(list.map(([px, py]) => [px * L, py * L]), c) };
    if (wing) for (let q = 0; q < 3; q += 1) s.beam(-8, -8 - q * 1.5, -20 + q * 3.5, -10 - q * 3 + (wing > 0 ? -4 + q : 6 - q), 3.4 - q * 0.5, N[7 - q]);
    form(q0, (q, c) => q.poly([[-10, -3], [-10, -15], [0, -15], [2, -9], [9, -8], [13, -4], [13, 0], [-10, 0]].map(([px, py]) => [px * L, py * L]), c), A, { base, hi: near ? 7 : 5, lo: 2 });
    // The hole that nobody looks out of, the tongue, the laces, the stripe.
    s.rect(-9, -15, 8, 2, N[0]);
    s.rect(-9, -16, 9, 1, near ? A[6] : A[4]);
    for (const [lx, ly] of [[0, -12], [2, -10], [5, -9]]) s.rect(lx, ly, 3, 1, N[near ? 7 : 5]);
    s.poly([[-7, -4], [-1, -4], [2, -10], [-1, -11]], B[near ? 4 : 3]);
    s.rect(-10, 0, 24, 3, N[near ? 7 : 4]);
    s.rect(-10, 2, 24, 1, N[near ? 4 : 2]);
    s.rect(-10, -2, 3, 2, B[near ? 5 : 3]);
  });
}
/** A foot on its round: down and back over the ground, then up and forward. */
function step(u, high = 14, wide = 15) {
  // Whoever stands on the toes doesn't sink in.
  const up = (a) => (a > 0 ? -a * 13 : a * -9 * -1);
  u = ((u % 1) + 1) % 1;
  if (u < 0.45) { const a = u < 0.08 ? -0.3 : u > 0.36 ? 0.35 : 0; return [wide - (u / 0.45) * wide * 2, up(a), a]; }
  const v = (u - 0.45) / 0.55;
  const a = v < 0.4 ? 0.95 : v < 0.7 ? 0.3 : -0.32;
  return [-wide + v * wide * 2, Math.min(-Math.sin(v * Math.PI) * high, up(a)), a];
}
function ground(p, way, w = 34) {
  p.rect(-w, GROUND, w * 2, 1, A[3]);
  for (let k = 0; k < 5; k += 1) { const x = (((k * 17 - way) % 85) + 85) % 85 - 42; if (x > -w && x < w - 6) p.rect(x, GROUND + 2 + (k % 2) * 2, 6 - (k % 2) * 3, 1, A[k % 2 ? 2 : 4]); }
}
function thorn(p, x) {
  if (x < -36 || x > 38) return;
  form(p, (s, c) => { s.poly([[x - 7, GROUND], [x - 2, GROUND - 13], [x + 1, GROUND]], c); s.poly([[x - 1, GROUND], [x + 4, GROUND - 9], [x + 8, GROUND]], c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
}
const RATE = 0.4;
export const sign = {
  area: "action", groups: ["Moving"], long: { come: 0.5, stay: 2.4, go: 0.35, fast: 4 },
  come({ p, g, t, k }) {
    // One after the other they are thrown in, and fall into step.
    halo(g, 0, 0, 34, A, 0.24);
    ground(p, 0, key(t, [0, 6], [0.2, 34, "out"]));
    const one = key(t, [0, -34], [0.15, 0, "in"], [0.2, -4], [0.27, 0]);
    const two = key(t, [0.08, -36], [0.25, 0, "in"], [0.3, -3], [0.37, 0]);
    if (k > 1) shoe(p, 13, GROUND - 4 + two, key(t, [0.05, -1.4], [0.25, 0]), false);
    shoe(p, -10, GROUND - 4 + one, key(t, [0, 1.9], [0.15, 0]));
    if (k < 3) for (const x of [-15, -8, 0]) p.line(x, one - 6, x, one + 1, A[5]);
    dust(p, -6, GROUND, t - 0.15, { wide: 14, r: 4, long: 0.3 });
    dust(p, 11, GROUND, t - 0.25, { wide: 14, r: 4, long: 0.25 });
  },
  stay({ p, g, t, k }) {
    const JUMP = 1.0;
    const LAND = 1.8;
    const way = t * 105 * (85 * 3 / (2.4 * 105));
    halo(g, 0, 0, 34, A, 0.24);
    ground(p, way);
    // It comes as fast as the ground goes.
    thorn(p, 3 + (JUMP + 0.4 - t) * 85);
    if (t >= JUMP && t < LAND) {
      const e = t - JUMP;
      const y = key(e, [0, 0], [0.22, -20, "out"], [0.52, -21], [0.8, 0, "in"]);
      const beats = e > 0.2 && e < 0.62 ? (k % 2 ? 1 : -1) : 0;
      // They hang there and paddle.
      const swing = e > 0.2 && e < 0.62 ? Math.sin(e * 34) * 0.4 : 0;
      shoe(p, key(e, [0, 10], [0.2, 14], [0.8, 12]), GROUND - 5 + y, key(e, [0, -0.5], [0.3, -0.25], [0.8, 0.1]) + swing, false, beats);
      shoe(p, key(e, [0, -10], [0.2, -11], [0.8, -9]), GROUND - 2 + y, key(e, [0, 0.7], [0.3, 0.2], [0.8, -0.1]) - swing, true, -beats);
      if (e < 0.25) for (const x of [-12, 0, 12]) p.line(x, GROUND + y + 4, x - 3, GROUND - 1, A[5]);
      dust(p, -8, GROUND, e, { wide: 14, r: 4, long: 0.3 });
      return;
    }
    const isLow = t >= LAND && t < LAND + 0.12;
    const u = t < JUMP ? t / RATE : (t - LAND) / RATE + 1 + (1 - ((2.4 - LAND) / RATE) % 1);
    if (isLow) { for (const [x, near] of [[12, false], [-9, true]]) pressed(p, x, GROUND, 1.12, 0.78, (s) => shoe(s, x, GROUND - 4, 0, near)); }
    else for (const [off, near] of [[0.5, false], [0, true]]) { const [x, y, a] = step(u + off); shoe(p, x, GROUND - 4 + y, a, near); }
    dust(p, 2, GROUND, t - LAND, { wide: 24, r: 5, long: 0.4 });
    if (!isLow) for (const off of [0, 0.5]) { const v = (u + off) % 1; if (v > 0.35 && v < 0.85) puff(p, -16 - (v - 0.35) * 26, GROUND - 2 - (v - 0.35) * 8, 3.600, 0.2 + (v - 0.35) * 1.5, N, 5); }
    if (Math.floor(k / 3) % 2) { p.rect(-34, 2, 8, 1, N[6]); p.rect(-30, 11, 5, 1, A[5]); } else { p.rect(-31, -3, 6, 1, A[5]); p.rect(-36, 7, 8, 1, N[6]); }
  },
  go({ p, g, k }) {
    halo(g, 0, 0, 34, A, 0.24);
    ground(p, k * 8, [34, 32, 26, 16, 8, 2, 0][k]);
    if (k < 3) for (const [q, near] of [[1, false], [0, true]]) { const x = [-4, -7, 6][k] + q * 14; pressed(p, x, GROUND, k === 2 ? 1.3 : 1, k === 2 ? 0.8 : 1, (s) => shoe(s, x, GROUND - 4, [-0.1, -0.28, 0.12][k], near)); }
    else { gone(p, -6, 12, 40, 10, k - 3, A); }
    smoke(p, -14, GROUND - 4, k / 6.5, { many: 6, wide: 22, rise: 10, r: 7 });
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.26);
    at(p, -6, 0, 0, (s) => { for (const [off, near] of [[0.5, false], [0, true]]) { const [x, y, a] = step(k / n + off, 14, 17); shoe(s, x, GROUND - 8 + y, a, near); } }, true);
    rush(p, g, k, n, { long: 30, stretch: 1.04, squash: 1 });
  },
};
