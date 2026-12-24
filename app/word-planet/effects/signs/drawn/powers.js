import { A, at, B, form, gone, halo, hash, key, N, rays, rush, TAU, wink } from "./_lib.js";
import { bolt, Rng } from "../../core/index.js";

// A hand that lifts stones without touching them. It closes, they are one, and it opens again as if nothing had been.
function claw(p, y, shut) {
  // 0 is open, 1 a fist.
  form(p, (s, c) => { s.poly([[-9, 31], [-6, y + 17], [7, y + 17], [10, 31]], c); }, B, { base: 4, hi: 6, lo: 2 });
  p.rect(-7, y + 18, 15, 2, A[5]); p.rect(-7, y + 20, 15, 1, A[2]);
  const o = 1 - shut;
  form(p, (s, c) => {
    s.ellipse(0.5, y + 11, 9.500 - shut, 7.500, c);
    s.rect(-5, y + 12, 11, 6, c);
    for (const [bx, tx, ty] of [[-7, -15, -4], [-3, -6, -8], [2, 3, -9], [6, 11, -7]]) {
      const [mx, my] = [bx + (tx - bx) * 0.62 * (0.35 + 0.65 * o), y + 5 - 4 * o];
      const [ex, ey] = [bx * shut + tx * o * 0.94, y + ty * o + 4 * shut];
      s.beam(bx, y + 8, mx, my, 4.400, c); s.beam(mx, my, ex, ey, 3.800, c);
    }
    s.beam(8, y + 12, 13 - 5 * shut, y + 5 + 3 * shut, 4.800, c);
    s.beam(13 - 5 * shut, y + 5 + 3 * shut, 16 - 14 * shut, y - 1 + 9 * shut, 4, c);
  }, A, { base: 4, hi: 7, lo: 2 });
  if (shut > 0.6) for (const x of [-4, 0, 4]) p.line(x, y + 4, x, y + 9, A[2]);
}
function rock(p, x, y, r, turn, seed) {
  const pts = Array.from({ length: 7 }, (_, k) => { const a = turn + (k / 7) * TAU; const q = r * (0.78 + hash(seed, k) * 0.36); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
  form(p, (s, c) => s.poly(pts, c), N, { base: 4, hi: 6, lo: 2 });
  p.line(x - r * 0.3, y, x + r * 0.2, y + r * 0.35, N[2]);
}
const ROCKS = [[0, 5.500], [2.1, 4.300], [4.2, 6.200]];
function orb(p, x, y, r, beat) {
  if (r < 1) return;
  const own = r + (beat % 2) * 0.7;
  p.circle(x, y, own, (d) => (d > 0.8 ? B[4] : d > 0.5 ? A[5] : N[7]));
  // Lightning around it, another one in every other picture.
  const rng = new Rng(beat * 7 + 3);
  for (let q = 0; q < 2; q += 1) {
    const a = rng.range(0, TAU);
    const path = bolt(rng, x + Math.cos(a) * own, y + Math.sin(a) * own, x + Math.cos(a) * (own + 9), y + Math.sin(a) * (own + 7), { jag: 0.5, depth: 2 });
    p.polyline(path, q ? A[6] : N[7]);
  }
}
/** The stones around the light: those behind it first. */
function round(p, t, x, y, far, sy, draw) {
  const list = ROCKS.map(([a, r], k) => { const b = a + t; return { x: x + Math.cos(b) * far, y: y + Math.sin(b) * far * sy, r: r * (1 + Math.sin(b) * 0.16), z: Math.sin(b), k }; });
  for (const q of list) if (q.z < 0) rock(p, q.x, q.y, q.r, t * 1.3 + q.k, q.k);
  draw();
  for (const q of list) if (q.z >= 0) rock(p, q.x, q.y, q.r, t * 1.3 + q.k, q.k);
}
const [X, Y] = [0, -13];
export const sign = {
  area: "action", groups: ["Powers"], long: { come: 0.6, stay: 2.8, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    const y = key(t, [0, 15], [0.15, 7, "out"], [0.25, 10]);
    halo(g, 0, 0, 34, A, k > 5 ? 0.32 : 0.2);
    // The fist comes up, opens, and what lay around rises with it.
    const u = key(t, [0.15, 0], [0.5, 1, "back"]);
    if (k > 2) round(p, -1.5 + t * 2, X, key(t, [0.15, 14], [0.5, Y, "out"]), 25 * u, 0.34, () => orb(p, X, Y, key(t, [0.25, 0], [0.45, 8, "back"], [0.6, 6.500]), k));
    if (k === 3 || k === 4) rays(p, 0, 2, 12, 20 + k, 9, k === 3 ? N : A, { turn: 0.2 });
    claw(p, y, key(t, [0.15, 1], [0.35, 0, "back"]));
  },
  stay({ p, g, t, k }) {
    const SHUT = 1.5;
    const OPEN = 1.95;
    const f = Math.floor(k / 2);
    const shut = key(t, [SHUT - 0.3, 0], [SHUT - 0.15, -0.12], [SHUT, 1, "in"], [OPEN, 1], [OPEN + 0.12, -0.1, "out"], [2.3, 0]);
    const far = key(t, [SHUT - 0.35, 25], [SHUT - 0.12, 30, "out"], [SHUT, 0, "in3"], [OPEN, 0], [OPEN + 0.2, 29, "out"], [2.4, 25]);
    // Two and a half rounds, so that the end is the beginning: the stones look alike from the third part on.
    const turn = -0.3 + t * (TAU / 2.8) * 2;
    halo(g, 0, 0, 36, A, t >= SHUT && t < SHUT + 0.1 ? 0.55 : 0.28 + (f % 2) * 0.05);
    const bob = Math.round(Math.sin((t / 2.8) * TAU * 2));
    const tight = t >= SHUT && t < OPEN;
    if (tight) {
      // All of it in one: it hums, and shakes the hand.
      const e = t - SHUT;
      const x = e > 0.1 ? (k % 2 ? 1 : -1) : 0;
      if (e < 0.05) p.circle(X, Y, 15, N[7]);
      else {
        rock(p, X + x, Y, 10 - Math.min(1, e * 2), e * 3, 9);
        for (const [q, a] of [0.4, 2.2, 4.1].entries()) p.line(X + x, Y, X + x + Math.cos(a) * 9, Y + Math.sin(a) * 9, q === f % 3 ? N[7] : A[5]);
      }
      if (e < 0.15) rays(p, X, Y, 14 + e * 60, 22 + e * 70, 12, e < 0.05 ? N : A, { turn: 0.1, w: e < 0.05 ? 2 : 1, sy: 0.8 });
      else for (let q = 0; q < 6; q += 1) { const a = q * 1.05 + f; const d = 22 - ((e * 40 + q * 5) % 11); p.rect(Math.round(X + Math.cos(a) * d), Math.round(Y + Math.sin(a) * d * 0.8), 2, 2, q % 2 ? A[6] : B[5]); }
      claw(p, 10 + (e < 0.05 ? 2 : x), 1);
      return;
    }
    round(p, turn, X, Y + bob, far, 0.34, () => orb(p, X, Y + bob, key(t, [0, 6.500], [SHUT - 0.3, 7], [SHUT - 0.1, 11], [SHUT, 4], [OPEN, 3], [OPEN + 0.12, 11, "out"], [2.3, 6.500]), f));
    // Small things that rise out of nothing.
    for (let q = 0; q < 4; q += 1) { const u = (t / 1.4 + q / 4) % 1; const x = [-20, 13, -9, 22][q]; p.rect(x, 18 - u * 32, u > 0.7 ? 1 : 2, u > 0.7 ? 1 : 2, u < 0.5 ? A[4] : A[6]); }
    claw(p, 10, shut);
    if (t >= OPEN && t < OPEN + 0.1) rays(p, X, Y, 12, 20 + (t - OPEN) * 80, 10, N, { turn: 0.3, sy: 0.8 });
  },
  go({ p, g, k }) {
    // It snaps shut, and there never was anything.
    halo(g, 0, 0, 34, A, [0.4, 0.5, 0.24, 0.1, 0, 0, 0][k]);
    if (k === 0) { round(p, 0, X, Y, 14, 0.34, () => orb(p, X, Y, 9, 1)); claw(p, 9, 0.4); return; }
    if (k === 1) { p.circle(X, Y, 11, N[7]); rays(p, X, Y, 13, 22, 10, N, { turn: 0.2 }); return claw(p, 11, 1); }
    if (k < 4) { claw(p, k === 2 ? 14 : 20, 1); return wink(p, X, Y, k === 2 ? 9 : 5, N[7], A[6]); }
    gone(p, 0, 30, 0, 4, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.34);
    at(p, -4, 0, -0.16, (s) => { round(s, 0.6 + k * 0.42, X, Y + 1, 24, 0.34, () => orb(s, X, Y + 1, 9, k)); claw(s, 11, 0); });
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
