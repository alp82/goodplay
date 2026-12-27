import { A, apart, B, at, clamp, eyes, form, gone, halo, key, M, N, rays, ring, wink } from "./_lib.js";

// A glass follows some footprints, one after the other. Whoever left them is still standing at the end of them, and looks back.
const PRINTS = [[-34, 15], [-22, 4], [-10, 13], [2, 1], [13, 9]];
const WHO = [25, -8];
/** The print of a shoe: sole and heel. */
function print(p, x, y, z, C, a = 1.3) {
  at(p, x, y, a, (s) => {
    s.ellipse(0, -3 * z, 2.7 * z, 4 * z, C); s.ellipse(0, 4 * z, 2.1 * z, 2 * z, C);
    if (z > 1.5) for (const q of [-5, -3, -1]) s.rect(-1.6 * z, q * z, 3.2 * z, 1, N[7]);
  });
}
/** The glass, and in it whatever lies below it, twice as large. */
function glass(p, x, y, { r = 14, sees = () => {} } = {}) {
  at(p, x, y, -0.75, (s) => {
    form(s, (d, c) => d.rect(-3, r + 1, 6, 6, c), N, { base: 5, hi: 7, lo: 3, soft: false });
    form(s, (d, c) => { d.rect(-4, r + 6, 8, 13, c); d.circle(0, r + 19, 4, c); }, B, { base: 4, hi: 6, lo: 2 });
  });
  p.circle(x, y, r + 3, N[0]); p.circle(x, y, r + 2, (d, a) => B[a < -0.6 && a > -2.8 ? 7 : a > 0.4 && a < 2.4 ? 3 : 5]); p.circle(x, y, r - 1, N[0]); p.circle(x, y, r - 2, N[7]);
  // Only what lies within it is seen.
  const f = apart(p, sees);
  for (let k = 0; k < f.color.length; k += 1) if (f.color[k] && Math.hypot((k % p.w) + 0.5 - p.tx - x, Math.floor(k / p.w) + 0.5 - p.ty - y) < r - 1.5) p.C[k] = f.color[k];
  p.ring(x, y, r + 2, 3.4, B[5]); p.ring(x, y, r + 3, 1, N[0]);
  p.arc(x, y, r + 1, () => 1, 3.5, 5, B[7]);
  p.beam(x - r * 0.62, y - r * 0.3, x - r * 0.3, y - r * 0.62, 2, A[6]);
}
const LONG = 3.6;
export const sign = {
  area: "brains", groups: ["Detective work"], shift: [0, -1], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    halo(g, 0, 0, 34, A, 0.26);
    for (const [k, [x, y]] of PRINTS.entries()) if (t > 0.05 + k * 0.06) print(p, x, y, t < 0.11 + k * 0.06 ? 1.5 : 1.15, A[t < 0.11 + k * 0.06 ? 7 : 5]);
    const [x, y] = [key(t, [0.15, -44], [0.5, -34, "out"]), key(t, [0.15, -27], [0.5, 13, "back"])];
    if (t > 0.15) glass(p, x, y, { sees: (s) => print(s, x, y + 2, 2.2, A[4]) });
  },
  stay({ p, g, t }) {
    const [WALK, SEEN, BACK] = [0.3, 1.75, 3.05];
    halo(g, 0, 0, 34, A, 0.26);
    // From print to print: a step, a look, a step.
    const step = clamp((t - WALK) / (SEEN - WALK)) * 5;
    const n = Math.min(5, Math.floor(step));
    const e = step - n;
    const u = n === 5 ? 1 : e < 0.45 ? (e / 0.45) ** 2 * (3 - (2 * e) / 0.45) : 1;
    const spots = [[-34, 13], ...PRINTS.slice(1), WHO];
    const [from, to] = [spots[Math.max(0, n)], spots[Math.min(5, n + 1)]];
    let [x, y] = n === 5 ? WHO : [from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u - Math.sin(u * Math.PI) * 3];
    const start = [-34, 13];
    if (t > BACK) { const w = key(t, [BACK, 0], [LONG - 0.08, 1]); [x, y] = [WHO[0] + (start[0] - WHO[0]) * w, WHO[1] + (start[1] - WHO[1]) * w - Math.sin(w * Math.PI) * 14]; }
    const startled = t - SEEN - 0.12;
    if (startled > 0 && t < BACK) x += Math.round(ring(startled, 3, 40, 0.4));
    for (const [px, py] of PRINTS) print(p, px, py, 1.15, A[5]);
    // Who stands there is only a shadow, until one looks closely.
    const isThere = t > SEEN - 0.35 && t < BACK + 0.12;
    glass(p, x, y, {
      sees(s) {
        if (Math.hypot(WHO[0] - x, WHO[1] - y) < 17) {
          const [fx, fy] = n === 5 && t < BACK ? [x, y] : [x + (WHO[0] - x) * 1.5, y + (WHO[1] - y) * 1.5];
          const blink = (t > SEEN + 0.55 && t < SEEN + 0.65) || (t > SEEN + 0.75 && t < SEEN + 0.85);
          s.circle(fx, fy, 12.5, M[4]);
          s.rect(fx - 13, fy - 13, 26, 7, M[2]); s.rect(fx - 11, fy - 7, 22, 2, B[4]);
          eyes(s, fx, fy + 1, { gap: 5, rx: 3.4, ry: 3.8, look: t < SEEN + 0.5 ? 0 : t < SEEN + 0.95 ? -1 : 1, shut: blink });
          s.line(fx - 3, fy + 9, fx + 3, fy + 9, N[0]);
          return;
        }
        // Below the glass lies whatever is nearest, and it moves the other way.
        const [px, py] = PRINTS.reduce((a, b) => (Math.hypot(b[0] - x, b[1] - y) < Math.hypot(a[0] - x, a[1] - y) ? b : a));
        const [dx, dy] = [(px - x) * 2.2, (py - y) * 2.2];
        print(s, x + dx * 0.8, y + dy * 0.8, 2.2, A[4]);
      },
    });
    if (isThere && startled > 0 && startled < 0.12) rays(p, x, y, 20, startled < 0.05 ? 25 : 28, 12, B, { heat: 6 });
    // It says so.
    if (startled > 0 && t < SEEN + 0.6) { const up = Math.round(key(startled, [0, 6], [0.12, 0, "back"])); p.rect(x - 27, y - 16 + up, 4, 9, N[7]); p.rect(x - 27, y - 5 + up, 4, 4, N[7]); }
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [34, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    for (const [q, [x, y]] of PRINTS.entries()) if (q >= k) print(p, x, y, 1.15, A[5]);
    if (k < 3) glass(p, [-31, -12, 14][k], [12, 2, -14][k], { r: [14, 13, 11][k], sees: (s) => print(s, [-31, -12, 14][k], [12, 2, -14][k], 2, A[4]) });
    gone(p, 16, -14, 42, -32, k - 3, B);
    if (k === 6) wink(p, 40, -30, 2, N[7], A[6]);
  },
};
