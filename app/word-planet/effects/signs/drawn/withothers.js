import { A, at, B, burst, form, gone, halo, key, N, pressed, rays, ring, rush, whiten } from "./_lib.js";
import { Rng } from "../../core/index.js";

// Two hands clap in the air. The second time one of them isn't there any more.
function hand(p, x, y, a, C, flip, { spread = 1, wag = 0, isFist = false } = {}) {
  at(p, x, y, a, (s) => {
    // The sleeve, then the hand itself, its fingers one beside the other.
    form(s, (q, c) => q.rect(-5, 12, 11, 15, c), C, { base: 4, hi: 6, lo: 2 });
    form(s, (q, c) => q.rect(-6, 10, 13, 5, c), N, { base: 6, hi: 7, lo: 4, soft: false });
    form(s, (q, c) => {
      q.rect(-6, -3, 13, 13, c); q.rect(-5, 9, 11, 2, c);
      if (isFist) { q.rect(-6, -6, 13, 5, c); q.beam(-1.500, -5, -1.500 + wag * 3, -18, 4, c); }
      else for (const [n, h] of [11, 14, 13, 9].entries()) q.beam(-4.500 + n * 3.600, -2, -4.500 + n * 3.600 + (n - 1.500) * spread * 1.300, -3 - h, 3.700, c);
      q.beam(-5, 6, -11, -1 + (isFist ? 5 : 0), 4.400, c);
    }, C, { base: 5, hi: 7, lo: 3, soft: false });
    // Lines between the fingers and in the palm.
    if (!isFist) for (let n = 0; n < 3; n += 1) s.line(-2.500 + n * 3.600, -2, -2.500 + n * 3.600 + (n - 1) * spread, -9, C[2]);
    else for (let n = 0; n < 4; n += 1) s.line(-3 + n * 3, -5, -3 + n * 3, -1, C[3]);
    s.line(-3, 4, 3, 2, C[3]); s.line(-1, 7, 4, 6, C[3]);
  }, flip);
}
const REST = [20, 6, 0.34];
export const sign = {
  area: "action", groups: ["With others"], long: { come: 0.5, stay: 2.7, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // They shoot up from below, swing back, and are ready.
    halo(g, 0, 0, 32, A, 0.26);
    const y = key(t, [0, 24], [0.15, 1, "out"], [0.3, 6]);
    const a = key(t, [0, 0], [0.2, 0.5, "out"], [0.4, REST[2]]);
    for (const [way, C, late] of [[-1, A, 0], [1, B, 1]]) pressed(p, way * 20, 30, 1, k === 0 ? 0.55 : k === 1 ? 1.08 : 1, (s) => hand(s, way * REST[0], y + late * 2, way * a, C, way > 0, { spread: k < 3 ? 0.2 : 1 }));
  },
  stay({ p, g, t }) {
    const CLAP = 0.42;
    const MISS = 1.32;
    // How far each has swung in: 0 at rest, 1 where they meet, below 0 taken back.
    const left = key(t, [0.05, 0], [0.25, -0.45, "out"], [0.32, -0.45], [CLAP, 1, "in"], [CLAP + 0.15, 1], [0.8, 0, "out"], [0.95, 0], [1.14, -0.5, "out"], [1.2, -0.5], [MISS, 1.5, "in"], [1.5, 2.1, "out"], [1.7, 2.1], [1.9, 0], [2.6, 0]);
    const right = key(t, [0.05, 0], [0.25, -0.45, "out"], [0.32, -0.45], [CLAP, 1, "in"], [CLAP + 0.15, 1], [0.8, 0, "out"], [0.95, 0], [1.14, -0.5, "out"], [1.2, -0.5], [MISS, -1.1, "out"], [1.6, -1], [1.8, 0, "out"], [2.6, 0]);
    halo(g, 0, 0, 34, A, t >= CLAP && t < CLAP + 0.1 ? 0.5 : 0.26);
    const isWag = t > 1.62 && t < 2.35;
    const wag = isWag ? [0, 1, 0, -1][Math.floor((t - 1.6) * 10 + 0.01) % 4] : 0;
    const place = (way, u) => [way * (REST[0] - u * 12.500), REST[1] - (u > 0 ? Math.min(1, u) * 5 : u * 7), way * (REST[2] - u * 0.42)];
    const [lx, ly, la] = place(-1, left);
    const [rx, ry, ra] = place(1, right);
    const isMiss = t >= MISS && t < 1.95;
    hand(p, rx, ry + (isMiss && t < 1.6 ? 3 : 0), ra, B, true, { isFist: isWag, wag, spread: 0.8 });
    hand(p, lx, ly, la + (t > 1.45 && t < 1.75 ? ring(t - 1.45, 0.12, 30, 0.3) : 0), A, false, { spread: isMiss ? 1.9 : 1 });
    const e = t - CLAP;
    if (e >= 0 && e < 0.05) whiten(p);
    if (e >= 0 && e < 0.15) {
      if (e >= 0.05 && e < 0.1) at(p, 0, -8, 0, (s) => burst(s, 13, 1, 0, new Rng(3), A, B, 9));
      rays(p, 0, -8, 15 + e * 60, 23 + e * 80, 12, e < 0.05 ? N : A, { turn: 0.13, w: e < 0.05 ? 2 : 1, sy: 0.9 });
    }
    // Only wind where the other hand was.
    const m = t - MISS;
    if (m >= 0 && m < 0.2) for (const [n, y] of [-14, -7, 0].entries()) p.line(-24 + m * 60 + n * 2, y + 4, -8 + m * 100 + n * 3, y, m < 0.1 ? N[7] : A[5]);
    if (m > 0.2 && m < 0.65) for (let n = 0; n < 3; n += 1) p.rect(-20 + n * 4, -24 - (Math.floor(m * 12) % 3 === n ? 2 : 0), 2, 2, N[6]);
  },
  go({ p, g, k }) {
    // One more, a good one, and both are off.
    halo(g, 0, 0, 34, A, [0.26, 0.5, 0.3, 0, 0, 0, 0][k]);
    if (k === 0) { for (const [way, C] of [[1, B], [-1, A]]) hand(p, way * 25, 9, way * 0.5, C, way > 0); return; }
    if (k < 3) {
      for (const [way, C] of [[1, B], [-1, A]]) hand(p, way * 7.500, 1, -way * 0.08, C, way > 0);
      if (k === 1) whiten(p);
      return rays(p, 0, -8, 14 + k * 5, 22 + k * 5, 12, k === 1 ? N : A, { turn: 0.13, w: 3 - k });
    }
    for (const [way, C] of [[1, B], [-1, A]]) gone(p, way * 9, 4, way * 34, -26, k - 3, C);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.28);
    hand(p, 12, 3, 0.3 + (k % 2) * 0.05, B, true);
    hand(p, -14, 2, -0.42 - (k % 2) * 0.05, A, false);
    rush(p, g, k, n, { long: 30, stretch: 1.06 });
  },
};
