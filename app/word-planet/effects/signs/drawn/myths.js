import { A, B, dust, form, gone, halo, key, N, pressed, rays, ring, rush, smoke } from "./_lib.js";

// Cut off one head of a hydra and two grow back. These two cannot agree on who was here first.
const GROUND = 32;
/** A neck from the body to a head, as a row of beams, and the head on it. `way` is where it looks. */
function neck(p, x0, x1, y1, way, { mood = "calm", s = 1, sway = 0 } = {}) {
  const pts = Array.from({ length: 9 }, (_, k) => { const u = k / 8; return [x0 + (x1 - x0) * (u * u * (3 - 2 * u)) + Math.sin(u * Math.PI) * (sway + (x1 - x0) * -0.12), GROUND - 12 + (y1 - GROUND + 12) * u]; });
  form(p, (q, c) => { for (let k = 1; k < 9; k += 1) q.beam(...pts[k - 1], ...pts[k], 9 - k * 0.45, c); }, A, { base: 4, hi: 6, lo: 2 });
  for (let k = 1; k < 8; k += 1) p.rect(pts[k][0] + way * 2 - 1, pts[k][1], 3, 1, A[6]);
  if (s <= 0) return pts[8];
  const [x, y] = [x1, y1];
  form(p, (q, c) => { q.circle(x, y, 8 * s, c); q.ellipse(x + way * 8 * s, y + 2 * s, 8 * s, 5 * s, c); }, A, { base: 5, hi: 7, lo: 2 });
  for (const [u, v] of [[-3, -9], [-7, -5], [-8, 1]]) p.poly([[x + way * u * s - 2, y + v * s + 1], [x + way * (u - 3) * s, y + (v - 4) * s], [x + way * u * s + 2, y + v * s + 2]], B[5]);
  if (s < 0.7) return pts[8];
  if (mood === "bark") { p.poly([[x + way * 5, y + 2], [x + way * 17, y - 2], [x + way * 15, y + 7], [x + way * 6, y + 6]], N[0]); p.rect(x + way * 13 - 1, y, 2, 3, N[7]); p.rect(x + way * 9 - 1, y + 4, 2, 2, N[7]); }
  else if (mood === "calm") p.line(x + way * 6, y + 5, x + way * 14, y + 4, N[0]);
  else p.arc(x + way * 9, y + 6, 4, 1.300, Math.PI + 0.3, Math.PI * 2 - 0.3, N[0]);
  p.rect(x + way * 14, y, 1, 1, N[0]);
  p.ellipse(x + way * 2, y - 2, 3.400, mood === "bark" ? 2.600 : 3.6, N[0]); p.ellipse(x + way * 2, y - 2, 2.600, mood === "bark" ? 1.8 : 2.8, N[7]); p.rect(x + way * 3 - (way < 0 ? 1 : 0), y - 3, 2, 2, N[0]);
  if (mood === "bark") p.line(x - way * 1, y - 7, x + way * 6, y - 4, A[1]);
  return pts[8];
}
function body(p) {
  form(p, (s, c) => { s.ellipse(0, GROUND - 6, 21, 11, c); s.poly([[14, GROUND - 8], [26, GROUND - 4], [35, GROUND - 12], [33, GROUND - 1], [22, GROUND + 4], [8, GROUND + 4]], c); s.rect(-19, GROUND - 6, 38, 10, c); }, A, { base: 4, hi: 7, lo: 2 });
  for (const x of [-15, -6, 4]) { p.rect(x, GROUND + 2, 5, 2, N[7]); p.rect(x + 2, GROUND + 2, 1, 2, N[3]); }
  p.ellipse(-2, GROUND - 1, 11, 4, A[6]); for (const q of [-9, -3, 3]) p.rect(q, GROUND - 1, 4, 1, A[4]);
}
const OUTER = [[-9, -23, -12, -1], [9, 24, -10, 1]];
export const sign = {
  area: "world", groups: ["Myths"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // Out of the ground: first the back, then one head after the other.
    halo(g, 0, 0, 36, A, 0.28);
    const s = key(t, [0, 0.2], [0.14, 1.12, "out"], [0.22, 1]);
    const up = (from) => key(t, [from, 0], [from + 0.16, 1.1, "out"], [from + 0.24, 1]);
    for (const [q, [x0, x1, y1, way]] of [OUTER[0], OUTER[1], [0, 0, -23, 1]].entries()) { const u = up(0.1 + q * 0.09); if (u > 0.1) neck(p, x0 * u, x1 * u, GROUND - 12 + (y1 - GROUND + 12) * u, way, { s: Math.min(1, u), mood: q === 2 && t > 0.4 ? "bark" : "calm" }); }
    pressed(p, 0, GROUND + 4, 1, s, body);
    dust(p, 0, GROUND + 3, t, { wide: 30, r: 5, long: 0.35 });
  },
  stay({ p, g, t, k }) {
    const CUT = 0.75;
    const GROW = 1.15;
    const ROW = 1.6;
    const ONE = 2.65;
    const e = t - CUT;
    halo(g, 0, 0, 36, e >= 0 && e < 0.1 ? B : A, e >= 0 && e < 0.1 ? 0.5 : 0.28);
    const look = e >= 0 && t < ROW;
    const w = Math.round(Math.sin((t / 3) * Math.PI * 4) * 1.5);
    const argue = t > ROW && t < ONE - 0.15;
    // The two outer ones look on. In the end both have had enough.
    for (const [q, [x0, x1, y1, way]] of OUTER.entries()) neck(p, x0, x1 + (argue ? way * 2 : 0), y1 + (q ? w : -w) + (argue ? 3 : 0), look || argue ? -way : way, { mood: argue ? "sad" : e >= 0 && e < 0.3 ? "bark" : "calm" });
    if (t < CUT) neck(p, 0, 0, -23, t < 0.4 ? 1 : -1, { sway: w, mood: t > 0.5 ? "bark" : "calm" });
    else if (t < GROW) {
      neck(p, 0, ring(e, 3, 30, 0.35), -8, 1, { s: 0 });
      p.ellipse(ring(e, 3, 30, 0.35), -9, 4, 2, N[7]);
      // The head makes a turn in the air and becomes smoke.
      if (e < 0.25) { const [hx, hy] = [4 + e * 70, -23 - e * 60 + e * e * 320]; form(p, (s, c) => { s.circle(hx, hy, 7, c); s.ellipse(hx + 7 * Math.cos(e * 18), hy + 7 * Math.sin(e * 18), 6, 4.500, c); }, A, { base: 5, hi: 7, lo: 2 }); p.line(hx - 2, hy - 3, hx + 1, hy, N[0]); p.line(hx + 1, hy - 3, hx - 2, hy, N[0]); }
      else smoke(p, 21, -18, (e - 0.25) * 6, { many: 4, wide: 10, rise: 6, r: 4 });
      if (e < 0.1) { const m = e < 0.05 ? 0 : 1; p.poly([[-34, -8 - m], [0, -14], [36, -22 + m], [0, -11 - m]], N[7]); if (!m) p.poly([[-26, -6], [0, -11], [26, -19], [0, -9]], B[6]); }
    } else {
      const u = key(t, [GROW, 0], [GROW + 0.15, 1.2, "out"], [GROW + 0.25, 1], [ONE - 0.1, 1], [ONE, 0, "in3"]);
      const turn = Math.floor((t - ROW) / 0.25) % 2;
      const jab = argue ? Math.round(Math.abs(Math.sin(((t - ROW) / 0.25) * Math.PI)) * 4) : 0;
      if (t < ONE) for (const way of [1, -1]) { const own = (way > 0) === (turn === 0); neck(p, -way * 2, -way * (13 * u) + (argue && own ? way * jab : 0), -8 - 15 * Math.min(1, u) - (argue && !own ? 2 : 0), t < ROW - 0.1 ? -way : way, { s: Math.min(1, 0.4 + u * 0.6), mood: argue ? (own ? "bark" : "calm") : "calm" }); }
      else neck(p, 0, 0, -23 + ring(t - ONE, 3, 30, 0.3), 1, { mood: "calm" });
      if (t >= ONE && t < ONE + 0.12) rays(p, 0, -23, 12, t < ONE + 0.05 ? 18 : 21, 9, N, { turn: 0.2 });
      if (argue && k % 6 < 4) p.sprite(turn ? ["a.a", ".a.", "a.a"] : [".a.", "aaa", ".a."], { a: turn ? B[7] : A[7] }, turn ? 4 : -7, -39);
    }
    body(p);
  },
  go({ p, g, k }) {
    // It goes under as it came, and every head wants to be the last.
    halo(g, 0, 0, [36, 34, 24, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) { const d = [2, 12, 28, 44][k]; for (const [x0, x1, y1, way] of [...OUTER, [0, 0, -23, 1]]) if (y1 + d < 24) neck(p, x0, x1 * (1 - k * 0.16), y1 + d - (x1 ? 0 : k * 4), way, { mood: "calm" }); if (k < 3) pressed(p, 0, GROUND + 4, 1, [0.9, 0.6, 0.25][k], body); for (let y = GROUND + 5; y < 43; y += 1) p.rect(-50, y, 100, 1, 0); }
    smoke(p, 0, GROUND + 2, k / 6.500, { many: 7, wide: 56, rise: 8, r: 6 });
    if (k > 3) gone(p, 0, 4, 4, -26, k - 4, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; for (const [x0, x1, y1] of [[9, 20, -8], [0, -2, -20], [-9, -23, -10]]) neck(p, x0, x1, y1 + (k % 2) * 2, -1, { mood: "bark" }); body(p); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
