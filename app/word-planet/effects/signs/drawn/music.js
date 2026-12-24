import { A, at, B, form, gone, halo, key, N, pressed, rays, ring, rush, TAU } from "./_lib.js";

// A record turns, the needle jumps, and the notes that fell out climb back in, one after the other, before anybody asks.
const [X, Y, R] = [-6, 10, 25];
const SY = 0.62;
function note(p, x, y, a, C, kind = 0) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => {
      d.ellipse(-3, 6, 4.2, 3.2, c); d.rect(0, -8, 2, 15, c);
      if (kind) { d.ellipse(8, 4, 4.2, 3.2, c); d.rect(11, -10, 2, 15, c); d.poly([[0, -9], [13, -12], [13, -7], [0, -4]], c); }
      else d.poly([[1, -9], [8, -4], [7, 2], [5, -2], [1, -3]], c);
    }, C, { base: 5, hi: 7, lo: 3, soft: false });
  });
}
function deck(p, turn, arm, { dy = 0, warp = 0 } = {}) {
  form(p, (s, c) => { s.poly([[X - 32, Y + 4], [X - 25, Y - 12], [X + 40, Y - 12], [X + 44, Y + 4], [X + 44, Y + 17], [X - 32, Y + 17]], c); }, A, { base: 3, hi: 5, lo: 1 });
  p.rect(X - 31, Y + 7, 74, 1, A[5]); p.rect(X - 31, Y + 8, 74, 9, A[2]);
  for (const q of [0, 1, 2]) p.rect(X + 24 + q * 6, Y + 11, 3, 3, q ? A[5] : B[6]);
  p.rect(X - 27, Y + 17, 6, 3, N[2]); p.rect(X + 34, Y + 17, 6, 3, N[2]);
  // The record lies on it like a plate.
  const y0 = Y - 4 + dy;
  p.ellipse(X, y0 + 3, R, R * SY, N[0]);
  p.ellipse(X, y0, R, R * SY, (d, a) => {
    const b = a - turn;
    if (d > 0.93) return N[3];
    if (d < 0.09) return N[0];
    if (d < 0.36) return (Math.cos(b) > 0 ? B : N)[Math.cos(b) > 0 ? 5 : 7];
    if (d < 0.41) return N[1];
    const shine = Math.abs(Math.sin(a * 1 + 0.9)) > 0.93 - (warp ? 0.2 : 0);
    const groove = Math.floor(d * 14) % 2;
    return shine ? N[groove ? 5 : 4] : N[groove ? 2 : 1];
  });
  // The arm that listens to it.
  const [ax, ay] = [X + 33, Y - 14];
  const [hx, hy] = [X + 15 + arm * 4, Y - 2 - arm * 9 + dy];
  form(p, (s, c) => s.circle(ax, ay, 5, c), N, { base: 5, hi: 7, lo: 3 });
  p.beam(ax, ay, X + 26 + arm * 3, Y + 0 - arm * 7, 3, N[6]); p.beam(X + 26 + arm * 3, Y - arm * 7, hx, hy, 3, N[7]);
  form(p, (s, c) => s.rect(hx - 4, hy - 2, 6, 6, c), B, { base: 4, hi: 6, lo: 2, soft: false });
}
export const sign = {
  area: "mood", groups: ["Music"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // The record is thrown like a disk, the box catches it, and the arm comes down.
    halo(g, 0, 0, 36, A, 0.3);
    const h = key(t, [0, 0.4], [0.16, 1.08, "out"], [0.22, 1]);
    const down = key(t, [0.12, 1], [0.32, 0, "in"]);
    pressed(p, X, 28, 1, h, (s) => deck(s, t * 8, t < 0.4 ? 1 : key(t, [0.4, 1], [0.5, 0, "in"]), { dy: -30 * down }));
    if (t >= 0.32 && t < 0.42) rays(p, X, Y - 4, R + 2, R + 7, 12, N, { sy: SY });
    const n = key(t, [0.44, 0], [0.55, 1, "back"]);
    if (n > 0) for (const [q, x, y] of [[0, -19, -22], [1, 9, -27]]) pressed(p, x, y + 10, n, n, (s) => note(s, x, y, 0, q ? A : B, q));
  },
  stay({ p, g, t }) {
    const JUMP = 1.05;
    const e = t - JUMP;
    const isStill = e >= 0 && t < 2.55;
    halo(g, 0, 0, 36, A, isStill ? 0.22 : 0.32);
    const turn = key(t, [0, 0], [JUMP, TAU, "line"], [JUMP + 0.12, TAU - 0.4, "out"], [2.55, TAU - 0.4], [3, TAU * 2, "in"]);
    const beat = Math.floor(t / 0.25);
    const arm = key(t, [JUMP, 0], [JUMP + 0.08, 1.3, "out"], [JUMP + 0.3, 0.8], [2.4, 0.8], [2.52, 1.2, "out"], [2.6, 0, "in"]);
    deck(p, turn, arm + (isStill ? 0 : beat % 2 ? 0.1 : 0), { warp: beat % 2 });
    if (e >= 0 && e < 0.15) rays(p, X + 18, Y - 6, 5, e < 0.05 ? 13 : 16, 8, N, { turn: 0.3 });
    // Two of them dance above it. When it jumps they fall, look at each other, and climb back in.
    for (const q of [0, 1]) {
      const [x0, y0] = q ? [9, -27] : [-19, -22];
      const back = 1.85 + q * 0.32;
      const [fx, fy] = q ? [31, 24] : [-37, 24];
      const C = q ? A : B;
      if (t < JUMP || t > 2.62) {
        const own = t < JUMP ? 1 : key(t, [2.62 + q * 0.08, 0], [2.78 + q * 0.08, 1.15, "back"], [2.9, 1]);
        const w = t < JUMP ? Math.sin((t / JUMP) * TAU * 2 + q * 2) : 0;
        pressed(p, x0, y0 + 12, own, own, (s) => note(s, x0 + Math.round(w * 2), y0 - Math.round(Math.abs(w) * 3), w * 0.18, C, q));
      } else if (t < back) {
        const v = Math.min(1, e / 0.35);
        const land = ring(e - 0.35, 0.3, 26, 0.3);
        const lie = q ? 1.4 : -1.5;
        const glance = t > 1.55 && t < 1.8 ? (q ? -0.25 : 0.25) : 0;
        note(p, x0 + (fx - x0) * v, y0 + (fy - y0) * v * v - Math.sin(v * Math.PI) * 8, lie * v + land + glance, C, q);
      } else if (t < back + 0.3) {
        // A little run, a jump, and it is swallowed by the grooves.
        const v = (t - back) / 0.3;
        pressed(p, fx + (X - fx) * v, fy + (Y - 6 - fy) * v - Math.sin(v * Math.PI) * 20, 1, v > 0.8 ? 0.5 : 1, (s) => note(s, fx + (X - fx) * v, fy + (Y - 6 - fy) * v - Math.sin(v * Math.PI) * 20, (q ? 1.4 : -1.5) * (1 - v) + (q ? -1 : 1) * v * 3, C, q));
      } else if (t < back + 0.4) p.arc(X, Y - 4, 8 + (t - back - 0.3) * 60, 1.5, 0, TAU, N[7]);
    }
  },
  go({ p, g, k }) {
    // The arm goes home, and the record flies on to the next party.
    halo(g, 0, 0, [36, 32, 24, 0, 0, 0, 0][k], A, 0.28);
    if (k < 4) pressed(p, X, 28, [1.02, 1.05, 0.9, 0.5][k], [0.94, 0.7, 0.35, 0.1][k], (s) => deck(s, k * 2, 1));
    if (k > 0 && k < 3) p.ellipse(X + k * 10, Y - 12 - k * 10, 20 - k * 5, 9 - k * 2, (d) => (d < 0.35 ? B[5] : N[d > 0.8 ? 4 : 1]));
    if (k > 2) gone(p, 14, -18, 40, -32, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 40, A, 0.34);
    p.tx -= 4;
    deck(p, (k / n) * TAU, 0); note(p, -17, -20, -0.2, B, 0); note(p, 9, -25, 0.1, A, 1);
    p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
