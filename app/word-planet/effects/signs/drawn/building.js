import { A, at, B, dust, form, halo, key, N, pressed, rays, ring, rush, wink } from "./_lib.js";

// A crane builds a house that never ends. Every second floor comes down crooked, and gets a tap with the hook.
const GROUND = 29;
const HIGH = 11;
const CX = 11;
/** One floor, its foot at y. Each has something else in it. */
function floor(p, x, y, kind, { tilt = 0, lit = false, base = 4 } = {}) {
  at(p, x, y, tilt, (s) => {
    form(s, (q, c) => q.rect(-13, -HIGH, 26, HIGH, c), kind % 2 ? A : B, { base: kind % 2 ? base : 3, hi: kind % 2 ? 7 : 5, lo: 1, soft: false });
    const D = kind % 2 ? A : B;
    // Joints between its parts.
    s.rect(-12, -4, 24, 1, D[2]); for (const q of [-7, 1, 8]) s.rect(q, -3, 1, 2, D[2]);
    for (const q of [-9, -1, 7]) { s.rect(q - 1, -10, 5, 6, D[1]); s.rect(q, -9, 3, 4, lit ? N[7] : D[2]); if (!lit) s.px(q, -9, N[5]); }
    // Studs on top, as such parts have them.
    for (const q of [-9, -2, 5]) { s.rect(q, -HIGH - 2, 5, 2, D[kind % 2 ? 5 : 4]); s.rect(q, -HIGH - 2, 5, 1, D[6]); }
  });
}
function crane(p, trolley, hookY, load, sway = 0) {
  // The mast and the arm, out of struts.
  const mast = -25;
  for (let y = -26, q = 0; y < GROUND - 2; y += 6, q += 1) p.line(mast + (q % 2 ? 6 : 0), y, mast + (q % 2 ? 0 : 6), Math.min(GROUND - 1, y + 6), A[3]);
  p.rect(mast - 1, -28, 2, GROUND + 28, A[5]); p.rect(mast + 6, -28, 2, GROUND + 28, A[3]);
  for (let x = mast - 8; x < 28; x += 6) { p.line(x, -26, x + 3, -31, A[3]); p.line(x + 3, -31, x + 6, -26, A[3]); }
  p.rect(mast - 10, -32, 66, 1, A[6]); p.rect(mast - 10, -27, 66, 2, A[4]);
  form(p, (s, c) => s.rect(mast - 11, -27, 8, 9, c), B, { base: 3, hi: 5, lo: 1, soft: false });
  form(p, (s, c) => s.rect(mast - 1, -26, 10, 9, c), A, { base: 5, hi: 7, lo: 2, soft: false });
  p.rect(mast + 4, -24, 4, 4, N[6]);
  form(p, (s, c) => s.rect(mast - 5, GROUND - 1, 16, 3, c), B, { base: 3, hi: 5, lo: 1, soft: false });
  // The trolley, its rope, the hook.
  p.rect(trolley - 4, -26, 8, 3, N[5]); p.rect(trolley - 4, -26, 8, 1, N[7]);
  p.line(trolley - 1, -23, trolley + sway - 1, hookY - 4, N[4]); p.line(trolley + 1, -23, trolley + sway + 1, hookY - 4, N[6]);
  p.rect(trolley + sway - 2, hookY - 4, 5, 3, B[5]); p.rect(trolley + sway, hookY - 1, 1, 3, N[7]); p.rect(trolley + sway - 2, hookY + 2, 3, 1, N[7]); p.px(trolley + sway - 2, hookY + 1, N[7]);
  if (load) { p.line(trolley + sway, hookY + 1, trolley + sway - 9, hookY + 7, N[6]); p.line(trolley + sway, hookY + 1, trolley + sway + 9, hookY + 7, N[6]); }
}
const ground = (p, w = 38) => form(p, (s, c) => s.rect(CX - w / 2, GROUND, w, 3, c), B, { base: 3, hi: 5, lo: 1, soft: false });
const GAP = 5;
const HALF = 1.4;
export const sign = {
  area: "building", groups: ["Building"], long: { come: 0.65, stay: HALF * 2, go: 0.4, fast: 5 },
  come({ p, g, t }) {
    // The crane is pushed up out of the ground like an aerial, then its arm goes out.
    halo(g, 0, 0, 34, A, 0.24);
    const up = key(t, [0, 0.2], [0.2, 1.06, "out"], [0.27, 1]);
    const out = key(t, [0.15, 0.08], [0.38, 1.04, "out"], [0.45, 1]);
    pressed(p, -22, GROUND, 1, up, (q) => { crane(q, 11, -8, false); for (let i = 0; i < q.C.length; i += 1) { const [x, y] = [(i % q.w) - q.tx, Math.floor(i / q.w) - q.ty]; if (x > -16 && y < 0 && x > -16 + out * 50) q.C[i] = 0; } });
    if (t > 0.3) { const y = key(t, [0.3, GROUND - 26], [0.42, GROUND, "in"]); floor(p, CX, y - HIGH, 0, { lit: t > 0.55 }); floor(p, CX, y, 1, { lit: t > 0.55 }); }
    if (t > 0.18) ground(p, key(t, [0.15, 8], [0.3, 38, "out"]));
    dust(p, CX, GROUND, t - 0.42, { wide: 22, r: 5, long: 0.25 });
  },
  stay({ p, g, t }) {
    halo(g, 0, 0, 34, A, 0.24);
    const n = Math.floor(t / HALF + 1e-6) % 2;
    const e = t - n * HALF;
    const SETS = 0.62;
    // The house has two floors above the ground. When a third stands on it, all of it sinks by one.
    const sink = key(e, [1.08, 0], [1.3, HIGH, "io"]);
    const wobble = ring(e - SETS, 1.4, 34, 0.3);
    for (const [q, kind] of [[0, n + 1], [1, n]]) {
      const y = GROUND - q * HIGH + sink;
      if (y - HIGH > GROUND) continue;
      floor(p, CX + (q ? Math.round(wobble) : 0), y, kind, { lit: true });
    }
    const top = GROUND - 2 * HIGH;
    const isCrooked = n === 1;
    const drop = key(e, [0, -10], [0.26, -10], [0.5, -4], [SETS, 0, "in"]);
    const x = key(e, [0, 27], [0.28, CX, "out"]);
    const sway = e < SETS ? Math.round(Math.sin(e * 11) * 3 * (1 - e / SETS)) : 0;
    const TAP = 0.94;
    const tilt = isCrooked ? key(e, [SETS, 0], [SETS + 0.06, 0.2, "out"], [TAP, 0.17], [TAP + 0.05, -0.05], [TAP + 0.1, 0]) : 0;
    if (e < SETS) {
      const show = e > 0.04;
      if (show) { floor(p, x + sway, top + drop, n + 2, {}); }
      crane(p, Math.min(26, x), top + drop - HIGH - GAP , show, x > 26 ? x - 26 + sway : sway);
    } else {
      floor(p, CX, top + sink, n + 2, { tilt, lit: e > 1.02 });
      // Up it goes, comes back as a hammer, and is quite content.
      const hook = isCrooked ? key(e, [SETS, -18], [0.74, -21, "out"], [0.84, -21], [TAP, -14, "in"], [1.04, -20, "out"], [HALF, -19]) : key(e, [SETS, -18], [0.76, -20, "out"], [HALF, -19]);
      crane(p, isCrooked ? key(e, [SETS, CX], [0.8, CX - 6], [1.05, CX - 5], [HALF, 26]) : key(e, [0.8, CX], [HALF, 26]), hook, false);
      if (isCrooked && e >= TAP && e < TAP + 0.12) rays(p, CX - 6, top - HIGH - 1, 4, e < TAP + 0.05 ? 9 : 12, 8, e < TAP + 0.05 ? N : A);
      dust(p, CX, top, e - SETS, { wide: 20, r: 4, long: 0.32 });
      if (e > 1.02 && e < 1.14) wink(p, CX + 12, top - HIGH - 1 + sink, 4, N[7], A[6]);
    }
    // The ground hides what has sunk.
    for (let y = GROUND; y < 43; y += 1) for (let q = -6; q < 32; q += 1) { const i = (y + p.ty) * p.w + q + p.tx; if (p.C[i]) p.C[i] = 0; }
    ground(p);
  },
  go({ p, g, k }) {
    // Taken apart, and quicker than it was built.
    halo(g, 0, 0, 34, A, 0.24 * Math.max(0, 1 - k / 7));
    const e = k / 20;
    if (k < 5) ground(p, [38, 38, 30, 18, 6][k]);
    if (k < 5) pressed(p, -22, GROUND, 1, [1, 1.04, 0.8, 0.45, 0.16][k], (s) => crane(s, 24 - k * 5, -18, false));
    for (const [q, kind] of [[0, 1], [1, 0]]) if (k < 2) floor(p, CX + (k ? (q ? 2 : -1) : 0), GROUND - q * HIGH, kind, { lit: k === 0 });
    if (k >= 2) for (const [q, [x, y, vx, vy]] of [[-9, 24, -50, -60], [0, 24, 20, -90], [9, 24, 66, -50], [-8, 11, -76, -80], [1, 11, 6, -120], [10, 11, 84, -84]].entries()) { const v = (k - 2) / 20; const s = [9, 8, 7, 5, 3, 2][k - 2]; const [px, py] = [CX + x + vx * v, y + vy * v + 230 * v * v]; if (s > 1) { p.rect(px - s / 2, py - s / 2, s, s, (q % 2 ? A : B)[4]); p.rect(px - s / 2, py - s / 2, s, 1, (q % 2 ? A : B)[6]); } }
    if (k > 1) dust(p, CX, GROUND, e - 0.08, { wide: 28, r: 5, long: 0.3 });
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.28);
    p.tx -= 4;
    floor(p, CX, GROUND, 1, { lit: true }); floor(p, CX, GROUND - HIGH, 0, { lit: true });
    crane(p, CX, -8 + (k % 2), false, 3);
    p.tx += 4;
    rush(p, g, k, n, { long: 30, stretch: 1.04, squash: 1 });
  },
};
