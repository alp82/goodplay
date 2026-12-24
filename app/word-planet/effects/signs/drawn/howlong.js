import { A, at, B, clamp, dust, form, gone, halo, key, N, pressed, rays, ring, rush, seg, wink } from "./_lib.js";

// An hourglass runs out. Only the last grain will not let go of the neck: it holds out, looks down, and is shaken off.
const R = 19; // how wide a bulb is
const L = 27; // how high
/** The glass's half width at height v, from -1 (top) to 1 (bottom). */
const width = (v) => { const u = Math.abs(v); return u < 0.1 ? 3 : u < 0.62 ? 3 + (R - 3) * Math.sin(((u - 0.1) / 0.52) * 1.57) ** 1.1 : R; };
/** `sand` is how much is still above, from 0 to 1. `falls` draws the stream. `mid` is the one grain. */
function glass(p, sand, { falls = false, beat = 0, a = 0, grain = null, x = 0, y = 0, lies = 0 } = {}) {
  at(p, x, y, a, (s) => {
    const row = (v, w, c) => s.rect(-w, v, w * 2, 1, c);
    // Full, a bulb holds as much as fits below its rounding.
    for (let v = -L; v < L; v += 1) {
      const w = Math.round(width(v / L));
      row(v, w + 2, N[6]); row(v, w + 1, N[3]); row(v, w, N[1]);
      const top = -L * 0.72 * sand - 1;
      if (v < 0 && v >= top && sand > 0) { const dip = Math.round((v - top) < 4 && falls ? 5 - (v - top) : 0); row(v, w, B[v < top + 1.5 ? 6 : 4]); if (dip > 0) row(v, Math.min(w, dip), N[1]); s.rect(w - 2, v, 2, 1, B[2]); }
      if (v > 0) {
        // Below it is a heap: higher in the middle than at its sides.
        const high = (1 - sand) * L * 0.74 + (1 - sand > 0.02 ? 3 : 0);
        for (let q = -w; q < w; q += 1) { const h = high - Math.abs(q + 0.5) * 0.36 * (1 - lies); if (L - v <= h) s.rect(q, v, 1, 1, B[L - v > h - 1.5 ? 6 : q > w - 3 ? 2 : 4]); }
      }
    }
    if (falls) for (let v = -2; v < L - (1 - sand) * L * 0.74 - 4; v += 1) if ((v + beat * 2) % 5) s.rect(-1, v, 2, 1, B[6]);
    // Light on the glass, and the wood that holds it.
    for (const w of [-1, 1]) { s.line(-R + 4, w * L * 0.78 , -R + 4, w * L * 0.55, N[7]); s.line(-R + 5, w * L * 0.55, -R + 8, w * L * 0.4, N[7]); }
    for (const w of [-1, 1]) form(s, (q, c) => q.rect(w * 25 - 2, -L, 4, L * 2, c), A, { base: 4, hi: 6, lo: 2, soft: false });
    for (const w of [-1, 1]) { form(s, (q, c) => { q.rect(-29, w < 0 ? -L - 6 : L, 58, 6, c); }, A, { base: 5, hi: 7, lo: 2, soft: false }); s.rect(-26, w < 0 ? -L - 4 : L + 3, 52, 1, B[4]); }
    if (grain) { const [gx, gy, how] = grain; s.circle(gx, gy, 7, N[0]); s.circle(gx, gy, 6, B[5]); s.rect(gx - 4, gy - 5, 3, 1, B[7]); for (const q of [-4, 1]) { if (how.shut) { s.rect(gx + q, gy, 3, 1, N[0]); continue; } s.rect(gx + q, gy - 2, 3, 4, N[7]); s.rect(gx + q + 1, gy - 1 + (how.up ?? 0), 2, 2, N[0]); } }
  });
}
export const sign = {
  area: "good", groups: ["How long"], long: { come: 0.55, stay: 3.6, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // It comes spinning, and stands with all its sand above.
    halo(g, 0, 0, 34, B, 0.24);
    const a = key(t, [0, -4.7], [0.3, 0.14, "out"], [0.4, -0.05], [0.48, 0]);
    const s = key(t, [0, 0.35], [0.25, 1.04, "out"], [0.35, 1]);
    pressed(p, 0, 0, s, s, (q) => glass(q, 0.86, { a, lies: 1, falls: t > 0.4, beat: Math.floor(t * 20) }));
    dust(p, 0, 33, t - 0.3, { wide: 28, r: 4, long: 0.22 });
  },
  stay({ p, g, t, k }) {
    const OUT = 1.35;
    const DROP = 2.5;
    const TURN = 2.85;
    const beat = Math.floor(k / 2);
    halo(g, 0, 0, 34, B, 0.24);
    if (t < OUT) { const own = Math.floor(t * 5 + 0.01) / 5; return glass(p, clamp(0.86 - (own / OUT) * 0.86), { falls: true, beat: own * 5 }); }
    if (t < TURN) {
      // One is left. It sits in the neck, looks at us, looks down.
      const isShaken = t > 1.95 && t < 2.4;
      const x = isShaken ? (beat % 2 ? 2 : -2) : 0;
      const a = isShaken ? (beat % 2 ? 0.07 : -0.07) : 0;
      const gy = key(t, [OUT, -7], [DROP, -7], [2.68, 6, "in"]);
      const isDown = t > 2.68;
      glass(p, 0, { x, a, grain: [0, isDown ? 6 - ring(t - 2.68, 2, 26, 0.15) : gy, isShaken ? { shut: true } : { up: t > 1.6 && t < 1.95 ? 1 : t > DROP && !isDown ? -1 : 0 }] });
      if (t > OUT + 0.02 && t < OUT + 0.14) wink(p, 9, -9, 4, N[7], B[6]);
      if (isShaken) for (const w of [-1, 1]) for (const y of [-20, 0, 20]) p.line(w * 34, y, w * 39, y - 1, N[7]);
      if (isDown && t < 2.78) rays(p, 0, 9, 6, 11, 8, N, { turn: Math.PI, sy: 0.6 });
      return;
    }
    // Over it goes, all by itself, and starts again.
    const u = key(t, [TURN, 0], [TURN + 0.1, -0.12], [TURN + 0.38, 1.06, "out"], [TURN + 0.48, 1]);
    const isOver = t > TURN + 0.42;
    const y = -Math.sin(seg(t, TURN + 0.08, TURN + 0.4) * Math.PI) * 1;
    if (!isOver) glass(p, 0, { a: u * Math.PI, y, lies: seg(t, TURN + 0.1, TURN + 0.35) });
    else glass(p, key(t, [TURN + 0.42, 1], [3.6, 0.86, "line"]), { a: (u - 1) * Math.PI, falls: true, beat, lies: 0 });
    dust(p, 0, 33, t - TURN - 0.38, { wide: 30, r: 4, long: 0.28 });
  },
  go({ p, g, k }) {
    // Time is up: it spins away, thinner with every turn.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], B, 0.22);
    if (k < 3) pressed(p, 0, 0, [1, 0.7, 0.35][k], [1, 0.7, 0.35][k], (s) => glass(s, 0.5, { a: k * 0.9, lies: 1 }));
    gone(p, 0, 4, 28, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, B, 0.28);
    p.tx -= 4; glass(p, 0.5, { a: -0.22, falls: true, beat: k, lies: 0.5 }); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
