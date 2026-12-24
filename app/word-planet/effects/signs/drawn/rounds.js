import { A, at, B, form, gone, halo, key, M, N, pressed, rays, ring, rush, TAU } from "./_lib.js";

// The bell between two rounds. The third blow is meant so well that it spins around itself, and is dizzy.
const [X, Y, R] = [-5, -3, 17];
function board(p) {
  form(p, (s, c) => { s.rect(-28, -26, 46, 7, c); s.rect(-8, -26, 6, 14, c); }, B, { base: 3, hi: 5, lo: 1 });
  for (const x of [-25, 14]) { p.rect(x, -24, 2, 2, N[6]); p.px(x + 1, -23, N[2]); }
}
function bell(p, turn = 0, x = 0, y = 0, isWhite = false) {
  // Turned around its middle it gets narrow, and shows its hollow back.
  const w = Math.cos(turn);
  const own = Math.max(2.500, Math.abs(w) * R);
  const [cx, cy] = [X + x, Y + y];
  if (isWhite) return p.ellipse(cx, cy, own, R, N[7]);
  p.ellipse(cx, cy, own, R, (d, a) => {
    const [nx, ny] = [Math.cos(a) * d, Math.sin(a) * d];
    if (w < 0) return d > 0.82 ? A[a < -0.5 && a > -2.8 ? 6 : 3] : d > 0.7 ? A[1] : A[ny > 0.2 ? 3 : 2];
    if (d > 0.88) return A[ny < -0.2 || nx < -0.5 ? 7 : 2];
    if (d > 0.76) return A[ny < 0 ? 3 : 4];
    if (d < 0.2) return B[ny < 0 ? 6 : 3];
    if (d < 0.3) return A[1];
    const l = -nx * 0.6 - ny * 0.75;
    return A[l > 0.42 ? 7 : l > 0.16 ? 6 : l > -0.2 ? 5 : l > -0.42 ? 4 : 3];
  });
}
function hammer(p, a) {
  at(p, 24, 22, a, (s) => {
    s.beam(0, 4, 0, -22, 3, (u, v) => M[v > 0.6 ? 2 : 5]);
    form(s, (q, c) => q.rect(-7, -29, 12, 9, c), N, { base: 5, hi: 7, lo: 2 });
    s.circle(0, 4, 3.500, B[4]);
  });
}
/** Its sound, a wave to each side. */
function sound(p, e, much) {
  if (e < 0 || e > 0.4) return;
  const r = 20 + e * 42;
  for (let q = 0; q < much; q += 1) {
    const own = r - q * 6;
    if (own < 20 || own > 36) continue;
    for (const a of [Math.PI, 1.45]) p.arc(X, Y, own, 1.6, a - 0.5 + q * 0.06, a + 0.5 - q * 0.06, e < 0.12 ? N[7] : e < 0.26 ? A[5] : A[3]);
  }
}
const BLOWS = [0.3, 0.65, 1.2];
export const sign = {
  area: "action", groups: ["Rounds"], long: { come: 0.55, stay: 2.7, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The board first, then the bell swings onto its hook, and the hammer is there with a flick.
    halo(g, 0, 0, 34, A, 0.26);
    const w = key(t, [0, 0.3], [0.12, 1.1, "out"], [0.2, 1]);
    pressed(p, -5, -22, w, 1, (s) => board(s));
    if (k > 0) { const s = key(t, [0.05, 0.3], [0.2, 1.12, "back"], [0.3, 1]); pressed(p, X, -20, s, s, (q) => bell(q, 0, ring(t - 0.2, 2, 30, 0.3))); }
    if (k > 3) hammer(p, key(t, [0.2, 1.9], [0.35, 0.18, "out"], [0.45, 0.36]));
    if (k === 4) rays(p, X, Y, 20, 26, 10, N, { turn: 0.2 });
  },
  stay({ p, g, t, k }) {
    const last = BLOWS.findLast((at0) => t >= at0) ?? -9;
    const e = t - last;
    const spin = t - BLOWS[2];
    halo(g, 0, 0, 36, A, e < 0.05 ? 0.55 : 0.27);
    board(p);
    // Four turns, each slower than the last.
    const turn = spin > 0 ? key(spin, [0, 0], [1.05, TAU * 3, "out"], [1.15, TAU * 3 + 0.25], [1.25, TAU * 3]) : 0;
    const dizzy = spin > 1 && spin < 1.4 ? Math.round(Math.sin(spin * 16)) : 0;
    bell(p, turn, spin > 0 && spin < 1 ? 0 : ring(e, 2.4, 40, 0.3) + dizzy, 0, e < 0.05);
    const a = key(t, [0.08, 0.36], [0.2, 0.75, "out"], [0.3, -0.22, "in"], [0.36, -0.22], [0.52, 0.6, "out"], [0.65, -0.22, "in"], [0.7, -0.22], [0.98, 1.25, "out"], [1.08, 1.3], [1.2, -0.3, "in"], [1.3, -0.3], [1.6, 0.36], [2.7, 0.36]);
    hammer(p, a);
    if (t > 0.95 && t < 1.12) for (const q of [0, 1]) p.rect(33 + q * 2, -8 + q * 5, 2, 3, N[6]);
    if (e < 0.1) rays(p, 13, -4, 4, e < 0.05 ? 13 : 10, 9, e < 0.05 ? N : A, { turn: 0.2 });
    sound(p, e, last === BLOWS[2] ? 3 : 2);
    if (spin > 0.05 && spin < 0.7) for (const [q, y] of [-12, -4, 5].entries()) { const o = (k + q * 2) % 4; p.rect(X - R - 3 + o * 2, y, 6, 1, A[6]); p.rect(X + R - 6 - o * 2, y + 3, 6, 1, N[7]); }
    // Stars go around it until it knows again where it is.
    if (spin > 0.9 && spin < 1.45) for (let q = 0; q < 3; q += 1) {
      const b = spin * 8 + (q * TAU) / 3;
      const [sx, sy] = [X + Math.cos(b) * 17, Y - 12 + Math.sin(b) * 6 - 6];
      if (Math.sin(b) > -0.6) p.sprite(["..a..", ".aba.", "abbba", ".aba.", "..a.."], { a: B[4], b: N[7] }, Math.round(sx) - 2, Math.round(sy) - 2);
    }
  },
  go({ p, g, k }) {
    // The last blow takes it off its hook.
    halo(g, 0, 0, 34, A, [0.3, 0.55, 0.3, 0.15, 0, 0, 0][k]);
    if (k < 2) { board(p); bell(p, 0, 0, 0, k === 1); hammer(p, k ? -0.3 : 0.9); if (k) rays(p, 13, -4, 5, 17, 10, N, { w: 2 }); return; }
    if (k === 2) { board(p); bell(p, 1.1, -9, -3); hammer(p, -0.4); return sound(p, 0.1, 2); }
    if (k === 3) pressed(p, 0, 0, 1, 0.5, (s) => board(s), { dy: 6 });
    gone(p, -12, -6, -38, -24, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    at(p, -6, 2, 0, (s) => { board(s); bell(s, 0, (k % 2) * 2 - 1); hammer(s, 0.5 + (k % 2) * 0.1); });
    rush(p, g, k, n, { long: 30, stretch: 1.02 });
  },
};
