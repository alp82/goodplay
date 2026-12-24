import { A, at, B, form, halo, key, N, rays, rush, seg, wink } from "./_lib.js";

// Three pieces lie as they should. The fourth tries it with force, then with thought, and then it was the wrong way round.
const S = 19;
// For each side of a piece: 1 has a knob, -1 a hole, 0 is straight. Above, right, below, left.
const PIECES = [[0, 1, -1, 0], [0, 0, 1, -1], [1, -1, 0, 0], [-1, 0, 0, 1]];
/** The outline of one piece around its middle. */
function piece(p, x, y, sides, C, { turn = 0, base = 4, isLit = false, small = 1 } = {}) {
  at(p, x, y, turn, (s) => {
    const h = (S / 2) * small;
    form(s, (q, c) => {
      const f = q.shade.bind(q);
      f(-h * 2, -h * 2, h * 2, h * 2, (px, py, o) => {
        const inside = Math.abs(px) <= h && Math.abs(py) <= h;
        let on = inside;
        for (const [k, side] of sides.entries()) {
          if (!side) continue;
          const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][k];
          const far = h + (side > 0 ? 2.600 : -2.600) * small;
          const isKnob = (px - dx * far) ** 2 + (py - dy * far) ** 2 <= (4 * small) ** 2 || (Math.abs(dx ? py : px) <= 2.200 * small && (dx ? px * dx : py * dy) > h - 3 * small && (dx ? px * dx : py * dy) < h + 3 * small);
          if (side > 0 && isKnob) on = true;
          if (side < 0 && isKnob) on = false;
        }
        if (on) o.c = c;
      });
    }, C, { base: isLit ? 6 : base, hi: 7, lo: Math.max(0, base - 2) });
  });
}
const HOME = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => [x * (S / 2) - 10, y * (S / 2) + 7]);
const TONES = [[A, 4], [A, 3], [A, 3], [B, 4]];
const three = (p, isLit) => { for (let k = 0; k < 3; k += 1) piece(p, ...HOME[k], PIECES[k], TONES[k][0], { base: TONES[k][1], isLit }); };
const [HX, HY] = HOME[3];
const WAIT = [HX + 24, HY - 15];
export const sign = {
  area: "brains", groups: ["Puzzles"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // One after the other falls into its place, exactly.
    halo(g, 0, 0, 34, A, 0.26);
    for (let q = 0; q < 3; q += 1) {
      const e = seg(t, q * 0.09, q * 0.09 + 0.16);
      if (e <= 0) continue;
      const [x, y] = HOME[q];
      const from = [[-20, -16], [14, -22], [-14, 7]][q];
      const v = 1 - e * e;
      piece(p, x + from[0] * v, y + from[1] * v, PIECES[q], TONES[q][0], { base: TONES[q][1], isLit: e === 1 && t < q * 0.09 + 0.22, turn: (v > 0.4 ? -1 : 0) * (Math.PI / 2) });
      if (e === 1 && t < q * 0.09 + 0.22) rays(p, x, y, 12, 17, 8, N, { turn: 0.4 });
    }
    const e = key(t, [0.3, 0], [0.46, 1, "back"]);
    if (e > 0) piece(p, HX + 40 - (40 - 24) * e, WAIT[1], PIECES[3], B, { turn: -Math.PI, small: Math.max(0.3, e) });
  },
  stay({ p, g, t }) {
    const FITS = 1.95;
    const OUT = 2.6;
    // Twice against it: it knocks, stays stuck, and shakes its head.
    const near = key(t, [0.2, 0], [0.32, -0.16, "out"], [0.42, 0.72, "in"], [0.55, 0.66], [0.68, 0, "out"], [1.02, 0], [1.12, -0.12, "out"], [1.2, 0.72, "in"], [1.34, 0.66], [1.48, 0, "out"], [1.75, 0], [1.83, -0.22, "out"], [FITS, 1, "in"], [OUT, 1], [OUT + 0.08, 0.92], [OUT + 0.2, -0.1, "out"], [OUT + 0.3, 0]);
    const turns = key(t, [0.76, -2], [0.86, -1, "back"], [1.56, -1], [1.68, 0, "back"], [OUT + 0.2, 0], [OUT + 0.34, -2, "back"]);
    const no = (e) => (e >= 0 && e < 0.24 ? Math.round(Math.sin(e * 52) * 2) : 0);
    const x = WAIT[0] + (HX - WAIT[0]) * near + no(t - 0.42) + no(t - 1.2);
    const y = WAIT[1] + (HY - WAIT[1]) * near;
    const e = t - FITS;
    const isLit = e >= 0 && e < 0.1;
    halo(g, 0, 0, 34, A, isLit ? 0.55 : 0.26);
    const push = [0.42, 1.2].some((at0) => t >= at0 && t < at0 + 0.05) ? 1 : 0;
    p.tx -= push; p.ty += push;
    three(p, isLit);
    p.tx += push; p.ty -= push;
    piece(p, x, y, PIECES[3], B, { turn: turns * (Math.PI / 2), isLit });
    for (const at0 of [0.42, 1.2]) if (t >= at0 && t < at0 + 0.12) rays(p, HX + 1, HY - 8, 8, t < at0 + 0.05 ? 13 : 16, 7, t < at0 + 0.05 ? N : B, { turn: 0.5 });
    // It thinks.
    if (t > 0.7 && t < 1.02) for (let q = 0; q < 3; q += 1) if (t > 0.72 + q * 0.07) p.rect(WAIT[0] + 6 + q * 4, WAIT[1] - 15 - q, 2, 2, N[7]);
    if (e >= 0 && e < 0.55) {
      // A light runs once around all four.
      const long = S * 8;
      for (let q = 0; q < 26; q += 1) {
        const d = ((e / 0.4) * long - q) ;
        if (d < 0 || d > long) continue;
        const side = Math.floor(d / (S * 2));
        const v = d - side * S * 2;
        const [cx, cy] = [-10, 7];
        const [px, py] = [[-S + v, -S - 2], [S + 1, -S + v], [S - v, S + 1], [-S - 2, S - v]][side] ?? [0, 0];
        p.rect(Math.round(cx + px), Math.round(cy + py), 2, 2, q < 6 ? N[7] : q < 15 ? A[6] : A[4]);
      }
      if (e < 0.12) rays(p, -10, 7, 25, e < 0.05 ? 32 : 35, 12, e < 0.05 ? N : A, { turn: 0.13, sy: 0.92 });
      if (e > 0.32 && e < 0.5) wink(p, 10, -14, e < 0.4 ? 5 : 3, N[7], A[6]);
    }
  },
  go({ p, g, k }) {
    // Back into the box: each turns once and is gone.
    halo(g, 0, 0, 34, A, 0.24 * Math.max(0, 1 - k / 6));
    for (let q = 0; q < 4; q += 1) {
      const own = k - q * 0.6;
      const small = own < 0 ? 1 : own < 1 ? 1.1 : own < 2 ? 0.7 : own < 3 ? 0.36 : 0;
      const [x, y] = HOME[q];
      if (small > 0) piece(p, x * (1 + Math.max(0, own) * 0.14), y, PIECES[q], TONES[q][0], { base: TONES[q][1], small, turn: own >= 1 ? Math.PI / 2 : 0 });
      else if (own < 5) wink(p, x * 1.5, y, own < 4 ? 4 : 2, N[7], TONES[q][0][6]);
    }
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx += 2; p.ty -= 6;
    three(p, false);
    piece(p, HX + 2, HY, PIECES[3], B, { turn: (k % 2) * 0.06 });
    p.tx -= 2; p.ty += 6;
    rush(p, g, k, n, { long: 30, stretch: 1.12 });
  },
};
