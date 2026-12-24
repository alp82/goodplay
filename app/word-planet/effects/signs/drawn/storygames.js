import { A, at, B, bits, form, gone, halo, key, M, N, pressed, puff, ring, rush, wink } from "./_lib.js";

// A quill writes the way on which a small knight of ink walks. It is quicker than its author, and for a moment there is no story under it.
/** The sheet that lies there, rolled at both ends. */
function scroll(p, wide = 1) {
  const w = 38 * wide;
  form(p, (s, c) => s.poly([[-w, -18], [w, -18], [w, 30], [-w, 30]], c), N, { base: 6, hi: 7, lo: 4, soft: false });
  for (const side of [-1, 1]) { form(p, (s, c) => { s.rect(side * w - 4, -21, 8, 54, c); s.ellipse(side * w, -21, 4, 2, c); }, N, { base: 5, hi: 7, lo: 3 }); form(p, (s, c) => { s.rect(side * w - 2, -27, 4, 6, c); s.rect(side * w - 2, 33, 4, 5, c); }, B, { base: 4, hi: 6, lo: 2, soft: false }); }
}
/** The line's height at x: hills, a castle's step, a valley. */
const line = (x) => 17 + Math.sin(x * 0.13) * 5 - Math.sin(x * 0.05 + 1) * 3;
function way(p, from, to) { for (let x = Math.round(from); x < to; x += 1) { const y = Math.round(line(x)); p.rect(x, y, 1, 3, A[2]); } }
// What stands on the way once it has been written.
function props(p, to) {
  const ink = A[2];
  if (to > -20) { const y = Math.round(line(-25)); p.rect(-27, y - 5, 2, 6, ink); p.poly([[-32, y - 4], [-26, y - 16], [-20, y - 4]], ink); }
  if (to > 30) { const y = Math.round(line(27)); for (const [x, h] of [[21, 14], [31, 14]]) { p.rect(x - 2, y - h, 5, h + 2, ink); p.poly([[x - 4, y - h], [x + 0.5, y - h - 7], [x + 5, y - h]], B[4]); } p.rect(22, y - 9, 9, 11, ink); p.rect(25, y - 4, 4, 6, N[6]); }
}
function knight(p, x, y, { step = 0, run = false, oh = false, look = 1 } = {}) {
  const l = Math.sin(step) * (run ? 5 : 3);
  p.beam(x - 1, y - 6, x - 1 + l, y - 1, 2.6, A[1]); p.beam(x + 1, y - 6, x + 1 - l, y - 1, 2.6, A[1]);
  p.beam(x - 4, y - 11, x - 9, y - 6 - Math.abs(l) * 0.4, 2, B[4]);
  p.poly([[x - 4, y - 14], [x + 4, y - 14], [x + 4, y - 5], [x - 4, y - 5]], A[2]);
  // Sword ahead, shield, helmet with a feather.
  p.line(x + 4, y - 9, x + 13, oh ? y - 19 : y - 14, A[1]); p.line(x + 5, y - 9, x + 14, oh ? y - 19 : y - 14, A[1]); p.line(x + 5, y - 13, x + 8, y - 8, A[1]);
  p.circle(x + 1, y - 9, 3.6, B[4]); p.rect(x, y - 11, 2, 5, N[7]);
  p.circle(x, y - 19, 5.6, A[2]); p.rect(x - 1 + look, y - 21, 5, oh ? 4 : 2, N[7]); if (oh) { p.rect(x + look, y - 20, 1, 2, A[0]); p.rect(x + 2 + look, y - 20, 1, 2, A[0]); }
  p.beam(x - 1, y - 24, x - 6, y - 27 + (run ? 2 : 0), 2.6, B[4]);
}
/** The quill, its point at (x, y). */
function quill(p, x, y, a = 0) {
  at(p, x, y, 0.5 + a, (s) => {
    s.poly([[0, 0], [-2, -6], [2, -6]], A[1]); s.rect(-1, -10, 2, 5, M[5]);
    form(s, (q, c) => q.poly([[0, -8], [-6, -14], [-8, -26], [-3, -38], [3, -43], [5, -32], [6, -18]], c), B, { base: 4, hi: 6, lo: 2 });
    s.line(0, -8, 1, -38, N[7]); for (const [q, w] of [[-16, -1], [-24, 1], [-31, -1]]) s.poly([[w * 7, q], [w * 2, q + 4], [w * 7, q + 3]], 0);
  });
}
export const sign = {
  area: "story", groups: ["Story games"], shift: [0, 2], long: { come: 0.6, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The scroll rolls open, the quill makes one stroke, and out of the blot climbs the knight.
    halo(g, 0, 0, 34, A, 0.28);
    scroll(p, key(t, [0, 0.12], [0.18, 1.04, "out"], [0.25, 1]));
    if (t < 0.18) return;
    const to = key(t, [0.18, -33], [0.42, 6]);
    way(p, -33, to); props(p, to);
    if (t > 0.36) { const u = key(t, [0.36, 0.2], [0.46, 1.15, "out"], [0.52, 1]); pressed(p, -13, line(-13), 1, u, (s) => knight(s, -13, line(-13))); }
    quill(p, to, line(to), k % 2 ? 0.08 : -0.05);
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 0, 34, A, 0.28);
    const beat = Math.floor(k / 2);
    const AIR = 1.05;
    const SAVED = 1.75;
    const NEW = 2.65;
    // The way: it stops at x = 6 while the author thinks, goes on when the knight falls, and is a new sheet in the end.
    const to = key(t, [AIR + 0.4, 6], [SAVED - 0.05, 31, "line"], [NEW, 31], [NEW + 0.12, -33, "snap"], [3.15, 6]);
    const isNew = t > NEW;
    scroll(p);
    const roll = key(t, [NEW, 0], [NEW + 0.15, 1]);
    way(p, -33, to); props(p, to);
    // The knight strides, runs, treads on nothing, looks at us, looks down.
    const x = key(t, [0, -13], [0.45, -6, "line"], [AIR - 0.1, 17, "line"], [AIR, 18], [SAVED + 0.15, 18], [2.35, 33, "line"], [NEW - 0.05, 46, "line"]);
    const fall = key(t, [AIR + 0.42, 0], [SAVED - 0.02, 5, "in"], [SAVED + 0.02, 0, "snap"]);
    if (!isNew) {
      const isAir = t > AIR && t < SAVED;
      const edge = Math.min(x, 6);
      const ground = x > 6 && t < SAVED ? line(6) + (line(18) - line(6)) * 0 : line(Math.min(31, x));
      if (x < 34) knight(p, Math.round(x), Math.round(ground + fall) - Math.round(ring(t - SAVED, 2, 30, 0.25)), { step: isAir ? (t < AIR + 0.2 ? t * 40 : 0) : t * 17, run: t > 0.45 && t < AIR + 0.2, oh: isAir && t > AIR + 0.2, look: isAir && t > AIR + 0.2 ? -1 : 1 });
      if (edge && isAir && t < AIR + 0.25) for (const q of [0, 1]) puff(p, 9 + q * 4, line(6) + 1, 3, 0.2 + (t - AIR) * 2.5);
    } else if (t > 2.95) { const u = key(t, [2.95, 0.2], [3.06, 1.15, "out"], [3.15, 1]); pressed(p, -13, line(-13), 1, u, (s) => knight(s, -13, line(-13))); }
    // The author scratches in the air, sees it, and writes for dear life.
    const scratch = t < AIR + 0.35 ? (beat % 4 < 2 ? 0.09 : -0.05) : beat % 2 ? 0.04 : -0.16;
    const lift = t < AIR + 0.35 ? key(t, [0, 0], [0.15, 6, "out"], [AIR + 0.25, 6], [AIR + 0.35, 0, "in"]) : t > SAVED && t < NEW + 0.1 ? key(t, [SAVED, 0], [1.95, 6, "out"], [NEW, 6], [NEW + 0.1, 0]) : 0;
    const qx = t < AIR + 0.35 ? 6 + key(t, [0, 0], [0.2, 16, "out"], [AIR + 0.2, 18], [AIR + 0.35, 0, "in"]) : t > SAVED && t < NEW + 0.12 ? key(t, [SAVED, 31], [2, 20], [NEW + 0.12, -33]) : to;
    if (roll > 0 && roll < 1) { p.rect(-34, -16, 68 * roll, 45, N[7]); }
    quill(p, qx, line(Math.min(31, qx)) - lift, scratch);
    if (t > AIR + 0.2 && t < AIR + 0.42) { p.rect(27, line(18) - 32, 2, 7, B[4]); p.rect(27, line(18) - 23, 2, 2, B[4]); }
    if (t > SAVED && t < SAVED + 0.12) wink(p, 18, line(18) + 2, t < SAVED + 0.06 ? 7 : 4, N[7], A[6]);
  },
  go({ p, g, k }) {
    // Rolled up, with everybody in it. One blot is left.
    halo(g, 0, 0, [34, 30, 18, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) scroll(p, [0.7, 0.3, 0.06][k]);
    bits(p, 0, 6, (k - 1) / 20, [[-60, -60, 3, 3], [40, -90, 3, 3], [70, -30, 2, 3]], A, { long: 0.25 });
    gone(p, 4, 0, 30, -32, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 4; scroll(p); way(p, -33, 14); props(p, 14); knight(p, -8, Math.round(line(-8)), { step: k * 1.26, run: true }); quill(p, 14, line(14), k % 2 ? 0.08 : -0.06); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
