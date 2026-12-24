import { A, B, bits, form, gone, halo, key, M, N, pressed, rays, rush, seg, smoke, at } from "./_lib.js";

// A fuse burns across the calendar until its day is blown off. Under it is the next one, and the next fuse.
const [L, T, W, H] = [-26, -24, 52, 56];
// The way of the fuse over the days, to the one that matters.
const WAY = [[-34, 33], [-22, 27], [-14, 21], [-3, 24], [8, 23], [17, 17], [13, 9], [2, 10], [-10, 12], [-18, 7], [-15, -1], [-5, -2], [3, 0]];
const FULL = WAY.slice(1).reduce((sum, [x, y], k) => sum + Math.hypot(x - WAY[k][0], y - WAY[k][1]), 0);
const on = (u) => { let rest = u * FULL; for (let k = 1; k < WAY.length; k += 1) { const [a, b] = [WAY[k - 1], WAY[k]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (rest <= l) return [a[0] + ((b[0] - a[0]) * rest) / l, a[1] + ((b[1] - a[1]) * rest) / l, k]; rest -= l; } return [...WAY.at(-1), WAY.length]; };
const DAY = [7, 1];
/** The page: its days, and a stick of trouble on one of them. */
function page(p) {
  form(p, (s, c) => s.rect(L, T + 10, W, H - 10, c), N, { base: 7, hi: 7, lo: 4, soft: false });
  form(p, (s, c) => s.rect(L, T, W, 12, c), B, { base: 4, hi: 6, lo: 2, soft: false });
  p.rect(L + 13, T + 5, W - 26, 3, N[7]);
  for (let r = 0; r < 4; r += 1) for (let q = 0; q < 5; q += 1) p.rect(L + 4 + q * 9, T + 16 + r * 10, 7, 7, q === 4 ? N[5] : N[6]);
}
const bomb = (p, beat) => { const [x, y] = DAY; form(p, (s, c) => { s.circle(x, y, 9, c); }, A, { base: 2, hi: 5, lo: 0 }); p.rect(x - 5, y - 6, 3, 3, N[7]); p.rect(x - 1, y - 3, 3, 6, beat % 2 ? B[6] : N[7]); p.rect(x - 1, y + 4, 3, 2, beat % 2 ? B[6] : N[7]); form(p, (s, c) => s.rect(x - 9, y - 4, 3, 5, c), N, { base: 4, soft: false }); };
/** What is left of the fuse, and its spark. */
function fuse(p, u, beat) {
  const [x, y, k] = on(u);
  const pts = [[x, y], ...WAY.slice(k)];
  for (let q = 1; q < pts.length; q += 1) p.beam(...pts[q - 1], ...pts[q], 3.4, A[1]);
  for (let q = 1; q < pts.length; q += 1) p.line(...pts[q - 1], ...pts[q], M[5]);
  if (u < 1) { rays(p, x, y, 3, beat % 2 ? 8 : 6, 7, B, { turn: beat * 0.7, heat: 5 }); p.circle(x, y, 3.2, B[6]); p.circle(x, y, 2, N[7]); }
}
/** The board that carries it all, with its rings. */
const back = (p) => { form(p, (s, c) => s.rect(L - 3, T - 3, W + 6, H + 6, c), A, { base: 3, hi: 5, lo: 1, soft: false }); for (const [dy, tone] of [[0, 4], [2, 5]]) p.rect(L, T + H - dy, W, 1, N[tone]); };
const rings = (p) => { for (const x of [-17, -6, 5, 16]) { p.rect(x - 1, T - 7, 4, 11, N[0]); p.rect(x, T - 6, 2, 9, N[7]); p.rect(x + 1, T - 5, 1, 8, N[4]); } };
export const sign = {
  area: "story", groups: ["Events"], long: { come: 0.55, stay: 2.8, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It is hung up, swings, and somebody has already lit it.
    halo(g, 0, 0, 34, A, 0.28);
    const s = key(t, [0, 0.3], [0.13, 1.1, "out"], [0.2, 1]);
    pressed(p, 0, T - 6, 1, s, (q) => { back(q); page(q); rings(q); });
    if (t > 0.15) { bomb(p, 0); fuse(p, 0, k); }
  },
  stay({ p, g, t, k }) {
    const BOOM = 1.85;
    const beat = Math.floor(k / 2);
    const e = t - BOOM;
    halo(g, 0, 0, 34 + (e > 0 && e < 0.12 ? 12 : 0), e > 0 && e < 0.15 ? B : A, e > 0 && e < 0.12 ? 0.45 : 0.28);
    if (e < 0) {
      // The nearer it comes, the more the whole thing trembles.
      const shake = t > 1.45 ? (beat % 2 ? 1 : -1) : 0;
      p.tx += shake; back(p); page(p); bomb(p, t > 1.1 ? beat : 0); fuse(p, key(t, [0, 0], [BOOM, 1, "line"]), beat); rings(p); p.tx -= shake;
      return;
    }
    back(p);
    page(p);
    // The new page is quiet for a breath. Then the next fuse is there.
    if (e > 0.42) bomb(p, 0);
    if (e > 0.55) fuse(p, 0, beat);
    rings(p);
    if (e < 0.05) return p.circle(...DAY, 27, (d) => (d > 0.8 ? B[5] : N[7]));
    if (e < 0.1) rays(p, ...DAY, 14, 36, 14, B, { w: 3, heat: 5 });
    if (e < 0.1) p.circle(...DAY, 18, (d) => (d > 0.7 ? B[6] : N[7]));
    // The old page flies towards us, black in the middle.
    if (e < 0.55) {
      const u = seg(e, 0.05, 0.55);
      pressed(p, 0, 0, 1 - u * 0.55, (1 - u * 0.45) * Math.cos(u * 5), (q) => at(q, 0, 0, u * 0.8, (s) => { form(s, (d, c) => { d.rect(-22, -20, 44, 42, c); }, N, { base: 6, hi: 7, lo: 3, soft: false }); s.circle(4, 0, 12, B[4]); s.circle(4, 0, 9.5, N[0]); s.rect(-22, -20, 44, 7, B[4]); }), { dx: Math.round(u * 26), dy: Math.round(-26 * Math.sin(u * 2.6) + u * 24) });
    }
    bits(p, ...DAY, e - 0.05, [[-90, -60, 4, 5], [-50, -110, 3, 7], [20, -120, 4, 6], [80, -70, 3, 5], [-70, 10, 3, 4]], B, { long: 0.45 });
    smoke(p, DAY[0], DAY[1] + 6, (e - 0.08) / 0.45, { many: 5, wide: 26, rise: 18, r: 5 });
  },
  go({ p, g, k }) {
    // Taken off its nail, page after page after page.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) pressed(p, 0, T - 6, [1, 0.9, 0.7][k], [0.95, 0.5, 0.18][k], (q) => { back(q); page(q); rings(q); });
    bits(p, 0, 0, (k - 1) / 20, [[-80, -90, 6, 7], [-30, -130, 5, 6], [30, -110, 6, 7], [80, -80, 5, 6]], N, { long: 0.25 });
    gone(p, 0, -6, 26, -38, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 3; back(p); page(p); bomb(p, k); fuse(p, 0.55 + k * 0.03, k); rings(p); p.tx += 3;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
