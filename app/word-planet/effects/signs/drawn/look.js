import { A, at, B, bits, dust, form, gone, halo, key, M, N, pressed, rush, seg, wink } from "./_lib.js";

// The same apple three times: a sketch, flat color, blocks. And out of each of them looks the same worm.
const [X, Y] = [0, 2];
function easel(p) {
  for (const [x0, y0, x1, y1] of [[-18, 24, -27, 41], [18, 24, 27, 41], [0, 24, 0, 38]]) { p.beam(x0, y0, x1, y1, 3.400, M[2]); p.line(x0 - 1, y0, x1 - 1, y1, M[4]); }
  form(p, (s, c) => s.rect(-28, 26, 56, 4, c), M, { base: 4, hi: 6, lo: 2, soft: false });
  form(p, (s, c) => s.rect(-25, -27, 50, 53, c), N, { base: 6, hi: 7, lo: 3, soft: false });
  p.rect(-23, -25, 46, 48, N[7]); p.rect(-23, 21, 46, 2, N[5]);
  form(p, (s, c) => s.rect(-4, -31, 8, 5, c), M, { base: 4, hi: 6, lo: 2, soft: false });
}
const inApple = (x, y) => { const s = Math.abs(x); return s < 17 && ((s - 7) / 10) ** 2 + ((y + 2) / 12) ** 2 < 1 || (x / 14.5) ** 2 + ((y - 2) / 13.5) ** 2 < 1; };
const hit = (x, y) => Math.abs(x) < 24 && Math.abs(y) < 23;
/** One look of it, as far as the brush has come: everything left of `to`. */
function apple(p, kind, to = 99) {
  p.shade(X - 22, Y - 22, X + 22, Y + 20, (x0, y0) => {
    let [x, y] = [x0 - X, y0 - Y - 2];
    if (x > to || !hit(x, y)) return 0;
    if (kind === 2) [x, y] = [Math.floor(x / 5) * 5 + 2.500, Math.floor(y / 5) * 5 + 2.500];
    const leaf = x > 1 && x < 13 && ((x - 7) / 6) ** 2 + ((y + 16) / 3.6) ** 2 < 1;
    const stem = Math.abs(x + (y + 10) * 0.25) < 1.6 && y < -9 && y > -19;
    if (kind === 0) {
      // Only lines, drawn twice, because the first one never fits.
      const edge = inApple(x, y) && !(inApple(x + 1.500, y) && inApple(x - 1.500, y) && inApple(x, y + 1.500) && inApple(x, y - 1.500));
      const again = inApple(x * 0.92 - 1, y * 0.94 + 1) && !(inApple(x * 0.92 - 0, y * 0.94 + 1) && inApple(x * 0.92 - 2, y * 0.94 + 1) && inApple(x * 0.92 - 1, y * 0.94 + 2));
      const hatch = inApple(x, y) && x + y > 9 && Math.floor(x - y + 60) % 4 === 0;
      return edge || (stem && Math.floor(y) % 2) ? N[1] : again || hatch ? N[4] : leaf && !(((x - 7) / 4.6) ** 2 + ((y + 16) / 2.4) ** 2 < 1) ? N[2] : 0;
    }
    if (stem) return M[1];
    if (leaf) return kind === 1 ? M[4] : M[5];
    if (!inApple(x, y)) return 0;
    if (kind === 1) return x + y * 0.4 > 7 ? A[3] : A[5];
    const l = -x * 0.6 - y * 0.7;
    return (x0 - X + 40) % 5 < 1 || (y0 - Y + 38) % 5 < 1 ? B[2] : B[l > 10 ? 7 : l > 3 ? 6 : l > -5 ? 5 : l > -12 ? 4 : 3];
  });
}
/** The worm in its hole. `up` is how far it is out. */
function worm(p, kind, up, look) {
  if (up <= 0) return;
  const [hx, hy] = [X + 5, Y + 3];
  p.ellipse(hx, hy, 4, 3, N[0]);
  const C = [N, B, A][kind];
  const far = up * 9;
  if (kind === 0) { for (const d of [-3, 3]) p.line(hx + d, hy, hx + 1 + d, hy - far, N[1]); p.ring(hx + 1, hy - far, 4.500, 1.4, N[1]); p.circle(hx + 1, hy - far, 3.200, N[7]); }
  else if (kind === 2) { p.rect(hx - 3, hy - far, 7, far, C[4]); p.rect(hx - 4, hy - far - 5, 10, 8, C[5]); p.rect(hx - 4, hy - far - 5, 10, 2, C[7]); }
  else { p.beam(hx, hy, hx + 1, hy - far, 6, C[4]); p.circle(hx + 1, hy - far, 5, C[5]); }
  p.rect(hx - 1 + look, hy - far - 1, 2, 2, N[0]); p.rect(hx + 3 + look, hy - far - 1, 2, 2, N[0]);
}
/** The brush: its tip at (x, y). */
function brush(p, x, y, a, C) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => d.beam(0, -10, 0, -27, 3.4, c), M, { base: 4, hi: 6, lo: 2 });
    form(s, (d, c) => d.rect(-3, -11, 6, 5, c), N, { base: 5, hi: 7, lo: 3, soft: false });
    form(s, (d, c) => d.poly([[-3, -6], [3, -6], [4, -2], [0, 2], [-3, -2]], c), C, { base: 5, hi: 7, lo: 3, soft: false });
  });
}
const INKS = [N, A, B];
const paints = (p, kind, u, k) => { const x = X - 20 + u * 41; brush(p, x, Y + Math.sin(u * 22) * 11, 0.5 + (k % 2) * 0.08, INKS[kind]); };
export const sign = {
  area: "world", groups: ["Look"], shift: [0, -3], long: { come: 0.55, stay: 3.3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The easel kicks out its legs, and the first strokes are there before it stands still.
    halo(g, 0, 0, 36, A, 0.28);
    const s = key(t, [0, 0.3], [0.12, 1.08, "out"], [0.18, 0.95], [0.24, 1]);
    pressed(p, 0, 41, 2 - s, s, easel);
    dust(p, 0, 40, t - 0.1, { wide: 26, r: 3, long: 0.25 });
    if (t > 0.2) { const u = seg(t, 0.2, 0.5); apple(p, 1, -20 + u * 41); if (u < 1) paints(p, 1, u, k); }
  },
  stay({ p, g, t, k }) {
    // Flat color first, because that is what one sees at once. Then blocks, then the sketch.
    const LONG = 1.1;
    const q = Math.min(2, Math.floor(t / LONG));
    const e = t - q * LONG;
    const [kind, next] = [[1, 2], [2, 0], [0, 1]][q];
    halo(g, 0, 0, 36, kind === 2 ? B : A, 0.28);
    easel(p);
    const PAINT = LONG - 0.35;
    const u = seg(e, PAINT, LONG);
    apple(p, kind);
    const up = key(e, [0.15, 0], [0.3, 1, "back"], [PAINT - 0.05, 1], [PAINT + 0.02, 0, "in"]);
    worm(p, kind, up, e < 0.42 ? -1 : e < 0.56 ? 1 : 0);
    if (u > 0) {
      // The new one lies over the old one, as far as the brush has come.
      const to = -20 + u * 41;
      p.shade(X - 23, Y - 24, X + 23, Y + 21, (x) => (x - X < to ? N[7] : 0));
      p.rect(-23, 21, 46, 2, N[5]);
      apple(p, next, to); paints(p, next, u, Math.floor(k / 2));
    }
    if (e > 0.3 && e < 0.42) wink(p, X - 13, Y - 8, 4, kind === 0 ? N[2] : N[7], kind === 0 ? N[4] : N[7]);
  },
  go({ p, g, k }) {
    // One splash over everything.
    halo(g, 0, 0, [36, 34, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pressed(p, 0, 41, [1.03, 0.8, 0.4][k], [0.95, 0.7, 0.2][k], (s) => { easel(s); if (k === 0) apple(s, 1); }); for (const [q, [x, y, r]] of [[-8, -6, 9], [9, 2, 11], [-2, 12, 8], [14, -14, 6]].entries()) p.circle(x, y + k * 5, [r * 0.6, r, r * 0.6][k], (q % 2 ? A : B)[5]); }
    bits(p, 0, 0, k * 0.05, [[-90, -110, 4, 6], [-40, -150, 3, 7], [70, -130, 4, 6], [110, -60, 3, 7]], A, { long: 0.3, g: 420 });
    if (k > 2) gone(p, 4, 6, 32, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; easel(p); apple(p, 1); worm(p, 1, 1, -1); brush(p, -19, 6 + (k % 2) * 3, 0.9, B); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.05 });
  },
};
