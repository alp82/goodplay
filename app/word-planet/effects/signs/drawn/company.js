import { A, at, B, bits, form, gone, halo, key, N, rays, ring, rush, seg, TAU, whiten } from "./_lib.js";

// Two mugs meet. They clink so heartily that each goes home with the other one's mustache.
function lip(p, x, y, C, kind) {
  if (kind) form(p, (s, c) => { s.poly([[x, y - 1], [x + 4, y - 3], [x + 9, y - 1], [x + 12, y - 5], [x + 11, y + 1], [x + 5, y + 3], [x, y + 1], [x - 5, y + 3], [x - 11, y + 1], [x - 12, y - 5], [x - 9, y - 1], [x - 4, y - 3]], c); }, C, { base: 3, hi: 5, lo: 1, soft: false });
  else form(p, (s, c) => { s.ellipse(x - 4, y + 1, 5, 4, c); s.ellipse(x + 4, y + 1, 5, 4, c); s.rect(x - 9, y, 18, 4, c); }, C, { base: 3, hi: 5, lo: 1, soft: false });
}
function mug(p, x, y, a, C, way, { beard = null, look = 0, happy = false, foam = 0, shut = false } = {}) {
  at(p, x, y, a, (s) => {
    s.arc(way * 13, 1, 10, 4.500, way > 0 ? -1.700 : Math.PI - 1.440, way > 0 ? 1.700 : Math.PI + 1.700, (u, v) => C[v > 0.7 ? 5 : v < 0.25 ? 2 : 4]);
    form(s, (d, c) => { d.rect(-13, -13, 26, 28, c); d.ellipse(0, 15, 13, 3, c); }, C, { base: 4, hi: 6, lo: 2 });
    s.rect(-10, -9, 2, 20, C[6]);
    form(s, (d, c) => { for (const [u, v, r] of [[-10, -14, 5], [-3, -17 - foam, 6.5], [5, -15, 5.5], [11, -13, 4.500]]) d.circle(u, v, r, c); d.rect(-13, -14, 26, 4, c); }, N, { base: 6, hi: 7, lo: 4 });
    s.beam(way * -9, -11, way * -9, -5, 4, N[6]);
    for (const q of [-5, 5]) {
      if (happy) { s.line(q - 3, -2, q, -5, N[0]); s.line(q, -5, q + 3, -2, N[0]); }
      else if (shut) s.rect(q - 2, -3, 5, 1, N[0]);
      else { s.ellipse(q + 0.5, -3, 3, 3.600, N[7]); s.rect(q + look, -4, 2, 3, N[0]); }
    }
    s.poly([[-5, 8], [5, 8], [3, 12], [-3, 12]], happy ? N[0] : 0); if (!happy) s.rect(-3, 9, 6, 1, N[0]);
    if (beard) lip(s, 0, 5, beard[0], beard[1]);
  });
}
const X = 18;
const OWN = [[N, 1], [N, 0]];
export const sign = {
  area: "mood", groups: ["Company"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // Both slide along the bar, brake, and are glad to see each other.
    halo(g, 0, 0, 36, B, 0.28);
    const v = key(t, [0, 14], [0.2, -3, "out"], [0.32, 0]);
    const lean = key(t, [0, 0.3], [0.16, 0.24], [0.26, -0.16, "out"], [0.4, 0]);
    mug(p, -X - v, 4, lean, A, -1, { beard: OWN[0], look: 1, happy: k > 7 });
    mug(p, X + v, 4, -lean, B, 1, { beard: OWN[1], look: -1, happy: k > 7 });
    if (t < 0.2) for (const way of [-1, 1]) for (const y of [-6, 4, 14]) p.rect(way > 0 ? X + v + 17 : -X - v - 23, y, 6, 1, way > 0 ? B[5] : A[5]);
  },
  stay({ p, g, t, k }) {
    const HIT = 0.75;
    const BACK = 2.35;
    const u = key(t, [0.3, 0], [0.55, -1, "out"], [HIT, 1, "in3"], [HIT + 0.1, 1], [HIT + 0.35, 0, "out"], [BACK - 0.2, 0], [BACK - 0.1, -0.5, "out"], [BACK, 1, "in3"], [BACK + 0.05, 1], [BACK + 0.25, 0, "out"]);
    const e = t - HIT;
    const e2 = t - BACK;
    halo(g, 0, 0, 36, B, (e >= 0 && e < 0.1) || (e2 >= 0 && e2 < 0.1) ? 0.5 : 0.28);
    const swapped = t >= HIT && t < BACK;
    // The mustaches cross in the air.
    const fly = seg(t, HIT, HIT + 0.35);
    const home = seg(t, BACK, BACK + 0.35);
    const isAir = (fly > 0 && fly < 1) || (home > 0 && home < 1);
    const notes = t > 1.25 && t < 2;
    const look = notes ? (t < 1.6 ? 1 : 0) : 1;
    const x = X - Math.max(0, u) * 4.500 + Math.max(0, -u) * 3;
    const a = Math.max(0, u) * 0.36 - Math.max(0, -u) * 0.24;
    const happy = t < 0.3 || (t > HIT + 0.05 && t < 1.2) || (t > 2 && t < 2.2) || t > BACK + 0.35;
    const y = 4 + (notes ? 0 : [0, -1][Math.floor(t * 3.34) % 2]);
    mug(p, -x, y, a + ring(t - HIT - 0.35, 0.1, 28, 0.3), A, -1, { beard: isAir ? null : swapped ? OWN[1] : OWN[0], look, happy, foam: e > 0 && e < 0.2 ? 5 : 0 });
    mug(p, x, y, -a - ring(t - HIT - 0.35, 0.1, 28, 0.3), B, 1, { beard: isAir ? null : swapped ? OWN[0] : OWN[1], look: -look, happy, foam: e > 0.05 && e < 0.2 ? 4 : 0, shut: t > 1.65 && t < 1.72 });
    if (isAir) {
      const f = fly < 1 ? fly : home;
      const from = fly < 1 ? -1 : 1;
      const h = Math.sin(f * Math.PI) * 24;
      at(p, from * (X - 2 * X * f), 9 - h, f * TAU, (s) => lip(s, 0, 0, ...OWN[0]));
      at(p, -from * (X - 2 * X * f), 9 - h * 0.35, -f * TAU, (s) => lip(s, 0, 0, ...OWN[1]));
    }
    for (const q of [e, e2]) if (q >= 0 && q < 0.6) {
      if (q < 0.05) whiten(p);
      if (q < 0.12) rays(p, 0, -13, 5, q < 0.05 ? 14 : 18, 9, N, { turn: -0.3, sy: 0.9, w: q < 0.05 ? 2 : 1 });
      bits(p, 0, -18, q, [[-62, -90, 4, 7], [-34, -118, 5, 6], [-10, -132, 3, 7], [18, -124, 5, 7], [40, -100, 3, 6], [66, -84, 4, 7]], N, { g: 460, long: 0.55 });
    }
    if (notes && k % 6 < 4) p.sprite(t < 1.6 ? ["aaa", "..a", ".a.", "...", ".a."] : ["a", "a", "a", ".", "a"], { a: N[7] }, t < 1.6 ? -1 : 0, -24);
  },
  go({ p, g, k }) {
    // Emptied in one go, and off they slide again, arm in arm.
    halo(g, 0, 0, [36, 34, 28, 0, 0, 0, 0][k], B, 0.28);
    if (k < 3) { const d = [-3, 4, 14][k]; mug(p, -X + 3 + d, 4, [-0.2, 0.2, 0.3][k], A, -1, { beard: OWN[0], happy: true }); mug(p, X - 3 + d, 4, [-0.2, 0.2, 0.3][k], B, 1, { beard: OWN[1], happy: true }); if (k) for (const y of [-8, 2, 12]) p.rect(-38 + d, y, 6 + k * 2, 1, A[5]); return; }
    gone(p, 2, 0, 36, -6, k - 3, A); gone(p, 0, 10, 40, 8, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, B, 0.3);
    mug(p, -19, 4 + (k % 2), -0.2, A, -1, { beard: OWN[0], happy: true }); mug(p, 13, 4 - (k % 2), -0.2, B, 1, { beard: OWN[1], happy: true });
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
