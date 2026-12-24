import { A, at, B, form, gone, halo, hash, key, M, N, pressed, puff, ring, rush, wink } from "./_lib.js";

// Somebody rides towards a mountain. The land rolls out in front of them like a carpet, always a little further than they are.
const GROUND = 24;
const WIDE = 60;
const HILLS = [[0, 9, 13], [15, 13, 9], [31, 8, 14], [46, 14, 11]];
/** The far land: it moves slowly, and the large mountain not at all. */
function far(p, x, right) {
  const cut = (pts) => pts.map(([u, v]) => [Math.min(right, Math.max(-36, u)), v]);
  form(p, (s, c) => s.poly(cut([[-14, GROUND - 6], [2, -20], [6, -17], [11, -28], [16, -20], [20, -22], [34, GROUND - 6]]), c), B, { base: 3, hi: 5, lo: 2 });
  p.poly([[2, -20], [6, -17], [11, -28], [16, -20], [18, -14], [13, -17], [10, -12], [7, -16], [2, -12], [-1, -14]], N[7]);
  p.poly([[11, -28], [16, -20], [18, -14], [13, -17], [12, -15]], N[5]);
  for (let turn = -1; turn < 2; turn += 1) for (const [u, w, h] of HILLS) { const cx = u - (x * 0.5) % WIDE + turn * WIDE - 6; if (cx > -36 - w && cx < right + w) form(p, (s, c) => s.poly(cut([[cx - w * 1.5, GROUND - 2], [cx - w * 0.5, GROUND - 2 - h * 0.8], [cx + w * 0.3, GROUND - 2 - h], [cx + w * 1.4, GROUND - 2]]), c), A, { base: 2, hi: 4, lo: 1 }); }
}
function near(p, x, right) {
  form(p, (s, c) => s.poly([[-37, GROUND - 3], [right, GROUND - 3], [right, GROUND + 9], [-33, GROUND + 9]], c), A, { base: 4, hi: 6, lo: 2 });
  for (let k = 0; k < 12; k += 1) {
    const u = ((k * 11 - x) % 132 + 132) % 132 - 40;
    if (u < -34 || u > right - 4) continue;
    if (k % 4 === 1) { const h = Math.min(1, (right - 4 - u) / 12); p.rect(u, GROUND - 4 - 6 * h, 2, 6 * h + 1, M[2]); form(p, (s, c) => { s.circle(u + 1, GROUND - 4 - 10 * h, 6 * h, c); }, A, { base: 3, hi: 6, lo: 1 }); }
    else { p.rect(u, GROUND + 1 + hash(k) * 5, 4 + (k % 3) * 2, 1, A[k % 2 ? 6 : 2]); }
  }
}
/** The roll itself, and what it has not told yet. */
function carpet(p, x, a, r = 8) {
  p.circle(x, GROUND + 9 - r, r + 1, A[0]);
  p.circle(x, GROUND + 9 - r, r, (d, b) => { const v = (d * 2.6 + (b - a) / (Math.PI * 2) + 9) % 1; return v < 0.24 ? A[1] : d > 0.8 && b < -0.4 ? A[7] : A[v > 0.6 ? 5 : 4]; });
}
function rider(p, x, y, beat, { rear = 0, look = 1 } = {}) {
  at(p, x, y, -rear * 0.6 + [0.05, -0.02, -0.07, 0][beat % 4], (s) => {
    const l = [[-9, -4, 5, 10], [-4, -2, 2, 6], [2, 0, -1, 1], [-5, -7, 6, 4]][beat % 4];
    for (const [q, u] of [[0, -7], [1, -5], [2, 5], [3, 7]]) s.beam(u, -7, u + (rear && q > 1 ? 5 : l[q] * 0.7), rear && q > 1 ? -5 : 0, 2.2, N[q % 2 ? 6 : 4]);
    form(s, (d, c) => { d.ellipse(0, -10, 10, 5, c); d.poly([[5, -12], [10, -22], [15, -21], [18, -17], [16, -15], [12, -16], [9, -8]], c); }, N, { base: 6, hi: 7, lo: 4 });
    s.poly([[5, -14], [9, -23], [11, -21], [7, -12]], B[4]); s.poly([[-9, -13], [-17, -14 + (beat % 2) * 3], [-19, -8 + (beat % 2) * 3], [-10, -9]], B[4]); s.rect(13, -20, 1, 2, N[0]);
    // The one on top, with a cape.
    form(s, (d, c) => d.beam(-1, -14, 0, -21, 5, c), B, { base: 4, hi: 6, lo: 2, soft: false });
    s.poly([[-2, -21], [-13, -20 + (beat % 2) * 2], [-15, -13 + (beat % 2) * 2], [-3, -14]], B[5]);
    s.circle(0, -25, 3.600, N[7]); s.rect(look > 0 ? 1 : -2, -26, 1, 2, N[0]); s.arc(0, -25, 4.6, 2.600, Math.PI, Math.PI * 2, N[4]); s.rect(-5, -26, 10, 1, N[3]); s.poly([[-1, -29], [-3, -34], [-9, -32], [-6, -29]], B[6]);
  });
}
export const sign = {
  area: "world", groups: ["Open worlds"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The land rolls in from the left, and the rider comes after it.
    halo(g, 0, 0, 36, A, 0.28);
    const right = key(t, [0, -28], [0.42, 33, "out"], [0.55, 30]);
    if (right > -12) { const s = key(t, [0.1, 0.3], [0.34, 1.06, "out"], [0.44, 1]); pressed(p, 0, GROUND, 1, s, (q) => far(q, 0, right)); }
    near(p, 0, right); carpet(p, right, right * 0.12);
    if (t > 0.22) rider(p, key(t, [0.22, -34], [0.58, -10, "out"]), GROUND, k);
  },
  stay({ p, g, t, k }) {
    // Two gallops, a stop before the edge, one look at it, and the edge moves.
    const WAIT = 1.55;
    const GO = 2.25;
    halo(g, 0, 0, 36, A, 0.28);
    const x = key(t, [0, 0], [WAIT - 0.2, 74, "line"], [WAIT, 78, "out"], [GO, 78], [GO + 0.15, 84, "in"], [3, 132, "line"]);
    const right = key(t, [WAIT - 0.5, 30], [WAIT, 13, "io"], [GO - 0.1, 13], [GO - 0.02, 8, "out"], [GO + 0.2, 33, "out"], [3, 30]) + (t < 1 || t > 2.5 ? Math.round(Math.sin(t * 12)) : 0);
    const isStill = t > WAIT - 0.1 && t < GO;
    far(p, x, Math.max(20, right)); near(p, x, right); carpet(p, right, x * 0.13 + right * 0.12);
    const hop = isStill ? 0 : [0, 3, 4, 1][Math.floor(k / 2) % 4];
    rider(p, -10, GROUND - hop, isStill ? 3 : Math.floor(k / 2), { rear: key(t, [WAIT - 0.15, 0], [WAIT, 1, "out"], [WAIT + 0.2, 0, "in"]) + ring(t - WAIT - 0.2, 0.1, 24, 0.3), look: t > 1.95 && t < GO ? -1 : 1 });
    if (!isStill) for (const q of [0, 1]) puff(p, -26 - ((k % 4) * 3) - q * 4, GROUND - 1 - (k % 4), 3 - q, 0.25 + (k % 4) * 0.18);
    if (t > 1.75 && t < 1.95) { p.rect(-9, GROUND - 43, 2, 6, N[7]); p.rect(-9, GROUND - 35, 2, 2, N[7]); }
    if (t > GO + 0.2 && t < GO + 0.35) wink(p, 11, -28, 5, N[7], B[6]);
  },
  go({ p, g, k }) {
    // Rolled up again, with everything on it, and carried off.
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { const right = [16, -4, -22][k]; if (k < 2) pressed(p, 0, GROUND, 1, [0.7, 0.3][k], (s) => far(s, 0, right)); near(p, 0, right); carpet(p, right, -k * 2, 8 + k * 2); return rider(p, [-6, 8, 24][k], GROUND - [4, 12, 20][k], k); }
    puff(p, -26, GROUND, 6, 0.3 + (k - 3) * 0.2); puff(p, -16, GROUND + 2, 4, 0.35 + (k - 3) * 0.2);
    gone(p, 22, 0, 38, -28, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    at(p, -4, 0, 0, (s) => { near(s, 0, 27); far(s, 0, 27); near(s, 0, 27); });
    at(p, -6, 0, 0, (s) => rider(s, 0, GROUND - 2 - (k % 2) * 2, k), true);
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
