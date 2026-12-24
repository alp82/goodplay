import { A, at, B, form, gone, halo, hash, key, N, pressed, puff, rays, ring, rush, shine, TAU, wink } from "./_lib.js";

// The ball turns and everybody dances. Then the light flickers, and for one beat it is a skull. It goes on dancing.
const R = 21;
const [X, Y] = [0, 6];
const ROWS = 9;
function disco(p, x, y, turn, r = R) {
  p.circle(x, y, r + 1, A[0]);
  p.circle(x, y, r, (d, a) => {
    const [nx, ny] = [Math.cos(a) * d, Math.sin(a) * d];
    const wide = Math.sqrt(Math.max(0.0001, 1 - ny * ny));
    const lon = Math.asin(Math.max(-1, Math.min(1, nx / wide))) + turn;
    const row = Math.floor(((Math.asin(ny) / Math.PI) + 0.5) * ROWS);
    const v = (((Math.asin(ny) / Math.PI) + 0.5) * ROWS) % 1;
    const many = Math.max(4, Math.round(16 * Math.sin(((row + 0.5) / ROWS) * Math.PI)));
    const c = (lon / TAU + 4) * many;
    if (v < 0.16 || (c % 1) < 0.14) return A[1];
    const l = -nx * 0.6 - ny * 0.7;
    const own = hash(row, Math.floor(c) % many);
    const tone = Math.max(1, Math.min(7, Math.round(3.4 + l * 3 + (own - 0.5) * 3)));
    return own > 0.86 && l > -0.2 ? N[7] : (own > 0.45 && own < 0.72 ? B : A)[tone];
  });
}
/** Two hollows and a grin among its tiles. Whoever looks closely knows it already. */
function hint(p, x, y) {
  for (const way of [-1, 1]) { p.ellipse(x + way * 8, y - 2, 5, 5.6, A[0]); p.rect(x + way * 8 - 1, y - 3, 2, 2, B[5]); }
  for (let q = -8; q < 9; q += 4) p.rect(q + x, y + 10 - Math.abs(q) / 4, 3, 3, A[0]);
}
function skull(p, x, y, jaw, a = 0) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => { d.rect(-9, 12 + jaw, 18, 9, c); }, N, { base: 5, hi: 6, lo: 3 });
    for (let q = -7; q < 8; q += 4) s.rect(q, 12 + jaw, 1, 5, N[2]);
    s.rect(-8, 11, 16, 3, N[0]);
    form(s, (d, c) => { d.circle(0, -3, R - 1, c); d.rect(-10, 5, 20, 9, c); }, N, { base: 6, hi: 7, lo: 3 });
    for (const way of [-1, 1]) { s.ellipse(way * 8, -1, 5.6, 6.4, N[0]); s.rect(way * 8 - 1, -2, 3, 3, B[6]); s.rect(way * 8, -1, 1, 1, N[7]); }
    s.poly([[0, 4], [3, 9], [-3, 9]], N[0]);
    for (let q = -7; q < 8; q += 4) s.rect(q, 11, 1, 3, N[2]);
    s.line(-13, -14, -8, -10, N[3]); s.line(-8, -10, -10, -7, N[3]);
  });
}
/** Its beams and the dots of light that wander. */
function lights(g, p, t, k, isDark) {
  if (isDark) return;
  for (const [n, a] of [0.5, 2.35, 3.75, 5.6].entries()) {
    const b = a + Math.sin(t * TAU + n * 1.700) * 0.16;
    const far = 33;
    shine(g, [[X + Math.cos(b - 0.06) * R, Y + Math.sin(b - 0.06) * R], [X + Math.cos(b - 0.2) * far * 1.25, Y + Math.sin(b - 0.2) * far], [X + Math.cos(b + 0.2) * far * 1.25, Y + Math.sin(b + 0.2) * far], [X + Math.cos(b + 0.06) * R, Y + Math.sin(b + 0.06) * R]], n % 2 ? A : B, 0.42);
  }
}
const cord = (p, y) => { p.rect(X, -34, 1, Math.max(0, y - R + 32), N[5]); form(p, (s, c) => s.rect(X - 4, y - R - 4, 9, 5, c), N, { base: 4, hi: 6, lo: 2, soft: false }); };
export const sign = {
  area: "mood", groups: ["Party and horror"], long: { come: 0.55, stay: 2.4, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It drops on its cord, bounces, and the light goes on.
    halo(g, 0, 0, 36, A, t > 0.3 ? 0.34 : 0.2);
    const y = key(t, [0, Y - 17], [0.18, Y + 6, "in"], [0.3, Y - 3], [0.4, Y]);
    if (t > 0.32) lights(g, p, 0, k, false);
    cord(p, y); disco(p, X, y, t * 5 - 2.750); if (t > 0.4) hint(p, X, y);
    if (t >= 0.3 && t < 0.45) wink(p, X - 9, Y - 10, [9, 6, 3][Math.round((t - 0.3) * 20)], N[7], B[6]);
  },
  stay({ p, g, t, k, u }) {
    // Four beats: on the third it is something else, and it knows how to dance.
    const beat = Math.floor(t / 0.4);
    const v = (t % 0.4) / 0.4;
    const bob = Math.round(-Math.abs(Math.sin(v * Math.PI)) * 3);
    const OFF = 1.05;
    const ON = 1.95;
    const flick = (t >= OFF && t < OFF + 0.05) || (t >= OFF + 0.1 && t < OFF + 0.15) || (t >= ON && t < ON + 0.05);
    const isSkull = t >= OFF + 0.05 && t < ON;
    halo(g, 0, 0, 36, isSkull ? B : A, isSkull ? 0.5 : 0.32);
    lights(g, p, u, k, isSkull || flick);
    const sway = isSkull ? [-0.2, 0.2, -0.2][Math.floor((t - OFF) / 0.3) % 3] : 0;
    const w = ((t - OFF) % 0.3) / 0.3;
    if (isSkull) {
      const hop = Math.round(-Math.sin(w * Math.PI) * 4);
      p.rect(X, -34, 1, 8, N[5]);
      skull(p, X + sway * 14, Y - 2 + hop, w > 0.5 ? 3 : 0, sway);
      if (flick) for (let i = 0; i < p.C.length; i += 1) if (p.C[i]) p.C[i] = N[0];
      if (w > 0.4) for (const way of [-1, 1]) for (const q of [0, 1]) p.line(way * (27 + q * 4), 24 - q * 6, way * (31 + q * 4), 26 - q * 6, B[6]);
      return;
    }
    cord(p, Y + bob); disco(p, X, Y + bob, u * TAU); hint(p, X, Y + bob);
    if (flick) return;
    // Dots of its light on walls that are not there.
    for (const [n, x, y] of [[0, -34, -14], [1, -30, 20], [2, 31, -18], [3, 34, 14], [4, -22, 32], [5, 22, 31]]) if ((beat + n) % 3 !== 0) p.rect(x + (beat % 2) * 2, y, 3, 2, (n % 2 ? A : B)[6]);
    if (v < 0.4) wink(p, X - 10 + (beat % 2) * 16, Y - 10 + bob, v < 0.2 ? 5 : 2, N[7], B[6]);
    if (t > ON && t < ON + 0.12) rays(p, X, Y, R + 3, R + 9, 12, A, { turn: ring(0, 0.1) });
  },
  go({ p, g, k }) {
    // The cord is pulled up, and one eye looks back.
    halo(g, 0, 0, [36, 34, 26, 0, 0, 0, 0][k], A, 0.3);
    if (k < 4) { const y = Y + [3, -2, -15, -30][k]; if (k < 3) pressed(p, X, y, [1.05, 0.96, 0.8][k], [0.95, 1.06, 0.9][k], (s) => { cord(s, y); disco(s, X, y, k, R - k); }); else p.beam(0, -22, 0, -12, 4, A[5]); }
    if (k > 2) wink(p, 0, -18, [4, 8, 5, 2][k - 3], N[7], A[6]);
    if (k > 1 && k < 6) for (const [x, y] of [[-16, 6], [14, 10], [-4, 22]]) puff(p, x, y + k * 2, 3, 0.3 + k * 0.1, B, 5);
    if (k === 6) gone(p, 0, 0, 0, 0, 4);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 40, A, 0.36);
    disco(p, X - 5, 2, (k / n) * TAU, R + 1); hint(p, X - 5, 2);
    rush(p, g, k, n, { long: 32, stretch: 1.12 });
  },
};
