import { A, at, B, dust, form, gone, halo, key, N, pressed, puff, rays, ring, rush, shine, TAU } from "./_lib.js";

// A small car on its way. A bump throws it off its own wheels, and it comes back down on them.
const ROAD = 21;
function wheel(p, x, y, turn, r = 6.4) {
  p.circle(x, y, r, (d) => N[d > 0.66 ? 1 : 0]);
  p.arc(x, y, r, 1, 3.4, 5.2, N[4]);
  p.circle(x, y, r * 0.52, N[6]);
  for (let k = 0; k < 3; k += 1) { const a = turn + (k * TAU) / 3; p.line(x, y, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, N[2]); }
  p.px(x, y, N[7]);
}
function body(p, x, y, a = 0) {
  at(p, x, y, a, (s) => {
    s.rect(-26, 0, 52, 5, N[1]);
    // The room above, with its two windows.
    form(s, (q, c) => q.poly([[-17, -8], [-11, -21], [8, -21], [15, -8]], c), A, { base: 4, hi: 7, lo: 3 });
    s.poly([[-13, -9], [-9, -18], [-3, -18], [-3, -9]], N[1]);
    s.poly([[0, -9], [0, -18], [6.500, -18], [11, -9]], N[1]);
    s.poly([[-12, -10], [-9, -17], [-7, -17], [-10, -10]], N[5]);
    s.poly([[1, -10], [1, -17], [3, -17], [5, -10]], N[5]);
    form(s, (q, c) => { q.rect(-26, -9, 52, 13, c); q.rect(-24, -10, 48, 1, c); q.circle(22, -4, 5.500, c); }, A, { base: 4, hi: 7, lo: 2 });
    s.rect(-26, -3, 52, 3, B[4]);
    s.rect(-26, -3, 52, 1, B[6]);
    for (const wx of [-14, 14]) s.circle(wx, 5, 8, (d, b) => (b < 0.1 ? N[0] : 0));
    // Its light, its bumper, and a pipe.
    s.circle(24, -5, 2.700, N[7]);
    s.rect(24, 1, 5, 3, N[5]); s.rect(24, 1, 5, 1, N[7]);
    s.rect(-29, 1, 5, 3, N[5]); s.rect(-30, 2, 2, 2, N[2]);
    s.rect(-26, -8, 2, 4, B[6]);
    s.rect(3, -6, 4, 1, A[1]);
  });
}
function road(p, at0, w = 34) {
  p.rect(-w, ROAD, w * 2, 1, N[3]);
  for (let k = -3; k < 4; k += 1) { const x = ((k * 14 - at0) % 84 + 126) % 84 - 42; const l = Math.max(-w, x); const r = Math.min(w, x + 7); if (r > l) p.rect(l, ROAD + 3, r - l, 2, N[5]); }
}
const beam = (g, x, y) => { for (const [d, k] of [[13, 0.3], [8, 0.3]]) shine(g, [[x, y - 2], [x + d, y - 2 - d * 0.42], [x + d, y + 3 + d * 0.5], [x, y + 2]], A, k); };
export const sign = {
  area: "action", groups: ["Vehicles"], long: { come: 0.6, stay: 2.4, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The wheels come first. The rest falls on them.
    const wx = key(t, [-0.05, -28], [0.2, 0, "out"]);
    halo(g, 0, 0, key(t, [0, 10], [0.3, 38]), A, 0.26);
    road(p, 0, key(t, [0, 8], [0.25, 34, "out"]));
    const by = key(t, [0.05, -17], [0.1, -17], [0.25, 6, "in"], [0.3, 8, "out"], [0.42, 3, "out"], [0.55, 6]);
    if (k > 1) pressed(p, 0, by + 2, 1, k === 2 ? 0.3 : 1, (s) => body(s, 0, by + 2, key(t, [0.1, 0.18], [0.25, 0])), { white: k === 2 });
    for (const x of [-14, 14]) wheel(p, x + wx, 15, wx * 0.16);
    if (wx < -2) for (const y of [11, 16]) p.rect(wx - 24 - y * 0.2, y, 6, 1, N[5]);
    if (k === 5) rays(p, 0, 12, 30, 37, 14, N, { sy: 0.5 });
    dust(p, 0, ROAD, t - 0.25, { wide: 30, r: 5, long: 0.35 });
  },
  stay({ p, g, t, k }) {
    const HIT = 1.2;
    const LAND = 1.72;
    const e = t - HIT;
    const way = (t / 2.4) * 252;
    const isUp = e >= 0 && t < LAND;
    const y = isUp ? key(e, [0, 8], [0.05, 5], [0.27, -14, "out"], [0.35, -14], [LAND - HIT, 9, "in"]) : t >= LAND ? 8 + ring(t - LAND, 4, 24, 0.5) : 8 - (Math.floor(k / 2) % 3 === 0 ? 1 : 0);
    const a = isUp ? key(e, [0, -0.1], [0.25, 0.08], [0.45, 0.02]) : t >= LAND ? ring(t - LAND, 0.05, 22, 0.4) : 0;
    halo(g, 0, 0, 38, A, 0.26);
    beam(g, 28, y - 5);
    road(p, way);
    // The stone comes along the road.
    const sx = 38 - (t - (HIT - 0.3)) * 105 + 0;
    if (t > HIT - 0.3 && sx > -34) p.circle(sx, ROAD, 3.600, (d, b) => (b < 0 ? N[b < -1.2 ? 6 : 4] : 0));
    const bump = (x) => { const d = Math.abs(sx - x); return t > HIT - 0.3 && d < 8 ? -4 * (1 - d / 8) : 0; };
    if (isUp && e > 0.1) for (const x of [-14, 14]) { p.line(x, y + 5, x, 11, N[4]); for (let q = 0; q < 4; q += 1) { const yy = y + 5 + ((q + 0.5) / 4) * (10 - y); p.rect(x - 3, yy, 7, 1, N[q % 2 ? 6 : 4]); } }
    pressed(p, 0, ROAD, 1, t >= LAND && t < LAND + 0.05 ? 0.9 : 1, (s) => body(s, 0, y, a));
    for (const x of [-14, 14]) wheel(p, x, 15 + bump(x) + (isUp ? 0 : 0), way * 0.156);
    for (let q = 0; q < 3; q += 1) { const u = (t / 0.6 + q / 3) % 1; if (!isUp) puff(p, -32 - u * 6, y + 2 - u * 7, 3.500, 0.15 + u * 0.8, N, 4); }
    if (e >= 0 && e < 0.1) rays(p, 14, 18, 7, e < 0.05 ? 11 : 14, 8, N);
    dust(p, 0, ROAD, t - LAND, { wide: 28, r: 5, long: 0.45 });
    if (t >= LAND && t < LAND + 0.1) for (const x of [-14, 14]) rays(p, x, 20, 8, 12, 6, A, { turn: Math.PI });
  },
  go({ p, g, k }) {
    // A moment back on its hind wheels, and gone.
    halo(g, 0, 0, 36, A, 0.26);
    road(p, k * 9, [34, 34, 30, 22, 12, 5, 0][k]);
    for (let q = 0; q < 4; q += 1) puff(p, -22 - q * 4 + k * 2, 19 - q * 1.5 - k, 6 - q * 0.5, 0.12 + k * 0.13 + q * 0.03, N, 5);
    if (k > 2) return gone(p, -8, 8, 42, 6, k - 3, A);
    const x = [-4, -6, 6][k];
    pressed(p, x, 20, k === 2 ? 1.12 : 1, k === 2 ? 0.92 : 1, (s) => {
      body(s, x, 8, [-0.1, -0.16, -0.1][k]);
      for (const w of [-14, 14]) wheel(s, x + w, w > 0 ? 15 - [2, 4, 2][k] : 15, k * 2);
    });
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 40, A, 0.26, 0.6);
    at(p, -6, 0, 0, (s) => { body(s, 0, 8, -0.06); wheel(s, -14, 15, k * 1.7); wheel(s, 14, 14, k * 1.7); }, true);
    rush(p, g, k, n, { long: 24, stretch: 1.02 });
  },
};
