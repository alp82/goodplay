import { A, at, B, bits, form, gone, halo, key, M, N, pressed, rays, ring, rush, seg, wink } from "./_lib.js";

// A float, still water, and then a pull that nearly takes the rod along. It is a very small fish, and it is very proud.
const WATER = 14;
const FLOAT = [18, WATER];
function sea(p, k) {
  form(p, (s, c) => s.poly([[-36, WATER], [36, WATER], [31, WATER + 17], [22, WATER + 20], [-22, WATER + 20], [-31, WATER + 17]], c), B, { base: 3, hi: 6, lo: 1, soft: false });
  for (const [q, x, y, l] of [[0, -20, 5, 9], [1, 2, 9, 12], [2, -10, 14, 10], [3, 16, 5, 8], [4, 12, 15, 7]]) { const m = Math.round(Math.sin(k * 0.8 + q * 2) * 2); p.rect(x + m, WATER + y, l, 1, B[5]); p.rect(x + m + 2, WATER + y + 1, l - 4, 1, B[2]); }
  // The bank, a boot and a bucket on it.
  form(p, (s, c) => s.poly([[-38, WATER + 14], [-38, WATER - 8], [-30, WATER - 10], [-18, WATER - 8], [-14, WATER], [-18, WATER + 9], [-28, WATER + 15]], c), A, { base: 4, hi: 6, lo: 2 });
  form(p, (s, c) => s.poly([[-36, WATER - 19], [-24, WATER - 19], [-26, WATER - 7], [-34, WATER - 7]], c), N, { base: 5, hi: 7, lo: 3 });
  p.ellipse(-30, WATER - 19, 5.500, 1.600, N[1]); p.arc(-30, WATER - 20, 6, 1, Math.PI + 0.1, Math.PI * 2 - 0.1, N[4]);
}
/** The rod from the bank to its tip. `bend` pulls it down. Returns where the line begins. */
function rod(p, bend) {
  const pts = Array.from({ length: 9 }, (_, k) => { const u = k / 8; return [-24 + 42 * u - bend * u * u * 5, WATER - 12 - 30 * u + bend * u ** 2.4 * 26]; });
  for (let k = 1; k < 9; k += 1) p.beam(...pts[k - 1], ...pts[k], k < 3 ? 4 : k < 6 ? 2.600 : 1.600, k < 3 ? M[3] : k % 2 ? A[5] : A[4]);
  form(p, (s, c) => s.circle(pts[1][0] + 1, pts[1][1] + 5, 4, c), N, { base: 5, hi: 7, lo: 3 });
  return pts[8];
}
function float(p, x, y, a = 0) {
  at(p, x, y, a, (s) => { form(s, (d, c) => d.circle(0, 0, 5, c), N, { base: 7, hi: 7, lo: 4 }); s.circle(0, 0, 5, (d, b) => (b < 0.1 && b > -3.24 ? B[d < 0.6 && b < -1.5 ? 6 : 4] : 0)); s.rect(-1, -9, 2, 5, B[5]); s.rect(-5, 0, 10, 1, N[1]); });
}
function fish(p, x, y, a, { proud = false, beat = 0 } = {}) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => { d.ellipse(0, 0, 7, 5, c); d.poly([[5, 0], [11, -5], [9, 0], [11, 5]], c); d.poly([[-2, -4], [3, -8], [4, -3]], c); }, A, { base: 5, hi: 7, lo: 3 });
    s.ellipse(-1, 2, 5, 2, A[6]);
    if (proud) { s.rect(-5, -2, 3, 1, N[0]); s.beam(2, 1, 3 + (beat % 2), 6, 2.400, A[3]); s.arc(-4, 1, 2.400, 1, 0.3, 2.2, N[0]); } else { s.circle(-3, -1, 2, N[7]); s.rect(-4, -1, 1, 2, N[0]); }
  });
}
const line = (p, a, b, sag = 0) => { const m = [(a[0] + b[0]) / 2 + sag, (a[1] + b[1]) / 2 + Math.abs(sag) * 0.4]; p.line(a[0], a[1], m[0], m[1], N[7]); p.line(m[0], m[1], b[0], b[1], N[7]); };
const ringOn = (p, x, u, w = 12) => { if (u > 0 && u < 1) { p.rect(x - 4 - u * w, WATER + 2, 4, 1, N[7]); p.rect(x + u * w, WATER + 2, 4, 1, N[7]); } };
export const sign = {
  area: "world", groups: ["Pastimes"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The rod swings, and the float is thrown out: plop.
    halo(g, 0, 0, 36, B, 0.28);
    const s = key(t, [0, 0.3], [0.14, 1.08, "out"], [0.2, 1]);
    pressed(p, 0, WATER + 20, 1, s, (q) => sea(q, k));
    const bend = key(t, [0.1, -0.5], [0.28, 0.5, "in"], [0.4, -0.12, "out"], [0.5, 0]);
    if (t > 0.08) {
      const tip = rod(p, bend);
      const u = seg(t, 0.2, 0.42);
      const f = [tip[0] - 12 + (FLOAT[0] - tip[0] + 12) * u, -28 + (WATER + 28) * u * u - Math.sin(u * Math.PI) * 8];
      line(p, tip, [f[0], f[1] - 9], 2 - u * 2); float(p, ...f, (1 - u) * -1);
    }
    if (t >= 0.42) { bits(p, FLOAT[0], WATER, t - 0.42, [[-34, -70, 2, 7], [0, -90, 3, 6], [34, -70, 2, 7]], B, { long: 0.18, g: 500 }); ringOn(p, FLOAT[0], (t - 0.38) * 4); }
  },
  stay({ p, g, t, k }) {
    const BITE = 0.95;
    const PULL = 1.35;
    const DROP = 2.45;
    halo(g, 0, 0, 36, B, 0.28);
    const beat = Math.floor(k / 3);
    sea(p, beat);
    const bob = Math.round(Math.sin(t * 6.6) * 1);
    const up = t >= PULL && t < DROP;
    if (!up) {
      const dip = key(t, [0.6, 0], [0.66, 4, "out"], [0.76, 0], [BITE, 0], [BITE + 0.08, 13, "in"], [PULL, 15], [DROP, 0]);
      const bend = key(t, [0.6, 0], [0.66, 0.15], [0.76, 0], [BITE, 0], [BITE + 0.15, 1, "out"], [PULL - 0.05, 1.15], [PULL, 0, "in"]) + (t > BITE + 0.15 && t < PULL ? (k % 2) * 0.06 : 0);
      const back = seg(t, DROP, DROP + 0.25);
      const tip = rod(p, bend);
      const y = t >= DROP ? key(back, [0, -8], [1, WATER, "in"]) : WATER + bob + dip;
      line(p, tip, [FLOAT[0], Math.min(y - 9, WATER)], 0);
      if (dip < 9) float(p, FLOAT[0], y, bob * 0.08);
      // What is under water, one does not see.
      if (dip > 0) for (let q = -7; q < 8; q += 1) for (let r = 1; r < 14; r += 1) if (dip >= 9) p.rect(FLOAT[0] + q, WATER + r, 1, 1, r === 5 ? B[5] : B[3]);
      ringOn(p, FLOAT[0], (t - 0.62) * 3); ringOn(p, FLOAT[0], (t - BITE) * 3.4, 16); ringOn(p, FLOAT[0], (t - DROP - 0.25) * 3);
      if (t > BITE + 0.1 && t < PULL) for (const q of [0, 1, 2]) p.rect(FLOAT[0] - 5 + q * 4, WATER - 2 - ((k + q * 2) % 5) * 2, 2, 2, B[7]);
      if (t > BITE && t < BITE + 0.3) { p.rect(-31, WATER - 33, 2, 6, N[7]); p.rect(-31, WATER - 25, 2, 2, N[7]); }
      if (t >= DROP + 0.25) bits(p, FLOAT[0], WATER, t - DROP - 0.25, [[-30, -70, 2, 7], [30, -70, 2, 7]], B, { long: 0.2, g: 500 });
      return;
    }
    // Out it comes, on far too much of a swing.
    const e = t - PULL;
    const tip = rod(p, -0.18 + ring(e, 0.4, 20, 0.5));
    const a = key(e, [0, 0.2], [0.12, -0.7, "out"], [0.34, 0.5], [0.5, 0]);
    const far = key(e, [0, 30], [0.12, 16, "out"], [0.4, 20]);
    const [fx, fy] = [tip[0] + Math.sin(a) * far, tip[1] + Math.cos(a) * far + 4];
    line(p, tip, [fx, fy - 5], a * -4);
    const isProud = e > 0.45;
    fish(p, fx, fy + 1, isProud ? 0 : a + 1.2, { proud: isProud, beat });
    bits(p, FLOAT[0], WATER, e, [[-60, -130, 3, 6], [-30, -170, 4, 7], [4, -190, 3, 6], [36, -160, 4, 7], [62, -120, 3, 6]], B, { g: 620, long: 0.5 });
    if (isProud) { const q = Math.floor((e - 0.45) * 6); if (q < 3) wink(p, fx + [9, -10, 8][q], fy + [-8, -5, 7][q], 4, N[7], A[6]); if (e < 0.58) rays(p, fx, fy, 11, 16, 9, N, { turn: 0.3 }); }
  },
  go({ p, g, k }) {
    // Reeled in, and the lake is drunk up.
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) { pressed(p, 0, WATER + 10, [1.02, 0.7, 0.3][k], [0.9, 0.5, 0.2][k], (s) => sea(s, k)); if (k < 2) { const tip = rod(p, -0.3); float(p, tip[0] + 2, tip[1] + 10 - k * 4, -0.5); } }
    for (const x of [-14, 0, 13]) if (k > 1 && k < 6) p.rect(x, WATER + 4 - k * 2, 6 - k, 6 - k, B[6]);
    if (k > 2) gone(p, 0, WATER, 28, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, B, 0.3);
    p.tx -= 2; sea(p, k); const tip = rod(p, 0.35); line(p, tip, [20, WATER - 8], 3); float(p, 20, WATER, 0.5); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
