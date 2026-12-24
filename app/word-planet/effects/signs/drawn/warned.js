import { at, B, dust, form, gone, halo, key, N, pressed, rays, ring, rush, seg, wink } from "./_lib.js";

// A warning sign that hangs on one nail. It warns of everything but that. It swings, falls onto its own foot, and climbs back.
const GROUND = 34;
const NAIL = [0, -28];
function post(p, a = 0) {
  at(p, 0, GROUND, a, (s) => {
    form(s, (q, c) => { q.rect(-3, -68, 6, 68, c); }, N, { base: 4, hi: 6, lo: 2 });
    for (const y of [-52, -31, -12]) s.rect(-2, y, 3, 1, N[2]);
  });
  form(p, (s, c) => s.ellipse(0, GROUND + 1, 21, 5, c), N, { base: 3, hi: 5, lo: 1, soft: false });
}
/** The sign: (0, 0) is its upper corner, through which the nail goes. */
function sign0(p, x, y, a, { heat = 5, squash = 1 } = {}) {
  pressed(p, x, y + 42, 2 - squash, squash, (d) => at(d, x, y, a, (s) => {
    const three = (q, k, c) => { q.poly([[0, -3 + k * 2], [26 - k * 1.7, 39 - k], [-26 + k * 1.7, 39 - k]], c); };
    form(s, (q, c) => { three(q, 0, c); q.circle(0, 0, 3.6, c); q.circle(-24, 38, 3.6, c); q.circle(24, 38, 3.6, c); q.beam(-24, 39, 24, 39, 5, c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
    three(s, 4.4, N[7]);
    s.poly([[-3.4, 13], [3.4, 13], [2, 26], [-2, 26]], heat > 5 ? B[4] : N[0]); s.rect(-2, 29, 4, 4, heat > 5 ? B[4] : N[0]);
    s.rect(-1, 0, 2, 2, N[0]);
  }));
}
const nail = (p) => { p.rect(NAIL[0] - 1, NAIL[1] - 1, 3, 3, N[7]); p.rect(NAIL[0] - 1, NAIL[1] + 1, 3, 1, N[3]); };
const HANG = 0.1;
export const sign = {
  area: "good", groups: ["Be warned"], long: { come: 0.6, stay: 3.1, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The post is rammed in, the sign thrown onto its nail.
    halo(g, 0, 0, 34, B, 0.24);
    const y = key(t, [0, -10], [0.1, 0, "in"]);
    p.ty += Math.round(y * 0.4); pressed(p, 0, GROUND, 1, key(t, [0, 0.4], [0.1, 1, "in"]), (s) => post(s)); p.ty -= Math.round(y * 0.4);
    dust(p, 0, GROUND, t - 0.1, { wide: 20, r: 4, long: 0.28 });
    if (t > 0.12) { const u = seg(t, 0.12, 0.3); sign0(p, 20 * (1 - u), NAIL[1] + 8 * (1 - u) , t < 0.3 ? 0.9 * (1 - u) : HANG + ring(t - 0.3, 0.3, 20, 0.3)); }
    if (t >= 0.3) nail(p);
    if (k === 6 || k === 7) rays(p, ...NAIL, 5, k === 6 ? 10 : 13, 8, N);
  },
  stay({ p, g, t }) {
    const SLIP = 1.3;
    const HIT = 1.62;
    const UP = 2.5;
    const e = t - HIT;
    halo(g, 0, 0, 34, B, 0.24 + (t < 0.5 && t > 0.1 ? 0.06 : 0));
    post(p, ring(e, 0.09, 26, 0.5));
    if (t < SLIP) {
      // It swings, and each time wider.
      const a = t < 0.45 ? HANG : HANG + Math.sin((t - 0.45) * 11.500) * (0.1 + (t - 0.45) * 0.34);
      sign0(p, ...NAIL, a, { heat: t > 0.12 && t < 0.4 ? 6 : 5 });
      nail(p);
      return;
    }
    nail(p);
    if (t < HIT) { const u = seg(t, SLIP, HIT); return sign0(p, NAIL[0] - 3 * u, NAIL[1] + 21 * u * u, 0.36 - u * 0.36); }
    if (t < UP) {
      // It stands there with its point beside the post, sees stars, and hopes that nobody has read it.
      const s = e < 0.05 ? 0.78 : e < 0.1 ? 1.08 : 1;
      const a = key(e, [0.1, 0], [0.24, 0.13, "out"], [0.36, -0.08], [0.46, 0]);
      sign0(p, -3, NAIL[1] + 21, a, { squash: t > UP - 0.12 ? 0.82 : s });
      dust(p, -3, GROUND, e, { wide: 30, r: 5, long: 0.4 });
      if (e < 0.1) rays(p, -3, GROUND - 40, 5, e < 0.05 ? 11 : 15, 9, N, { turn: Math.PI });
      if (e > 0.2 && e < 0.72) for (const q of [0, 1, 2]) { const b = Math.floor(e * 5) * 1.3 + q * 2.1; wink(p, -3 + Math.cos(b) * 15, -15 + Math.sin(b) * 4, Math.sin(b) > 0 ? 2 : 1, N[7], B[6]); }
      return;
    }
    // Up again in one jump, and a little crooked, as ever.
    const y = key(t, [UP, 21], [UP + 0.2, -5, "out"], [UP + 0.28, 0, "in"]);
    sign0(p, 0, NAIL[1] + y, t < UP + 0.28 ? 0 : HANG + ring(t - UP - 0.28, 0.16, 22, 0.3));
    nail(p);
    if (t > UP + 0.28 && t < UP + 0.38) rays(p, ...NAIL, 5, 9, 8, N);
  },
  go({ p, g, k }) {
    // The nail gives way for good.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], B, 0.22);
    if (k < 3) { pressed(p, 0, GROUND, 1, [1, 0.7, 0.3][k], (s) => post(s)); pressed(p, 0, 10, [1, 0.75, 0.35][k], [1, 0.75, 0.35][k], (s) => sign0(s, k * 3, NAIL[1] + k * 6, HANG + k * 0.7)); }
    gone(p, 6, 8, 28, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, B, 0.28);
    p.tx -= 4; post(p, 0.06); sign0(p, NAIL[0] + 4, NAIL[1], 0.3 + (k % 2) * 0.05); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
