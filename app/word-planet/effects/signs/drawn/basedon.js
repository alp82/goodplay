import { A, at, B, dust, form, gone, halo, key, M, N, pressed, puff, rays, ring, rush, seg, wink } from "./_lib.js";

// Out of an old book runs a strip of film, picture by picture. In the last one the hero finds it too narrow and climbs out.
const Y0 = 22;
function book(p, open = 1) {
  const w = 30 * open;
  form(p, (s, c) => s.poly([[-w - 3 - 6, Y0 + 3], [-6, Y0 + 9], [w - 3, Y0 + 3], [w - 3, Y0 + 13], [-6, Y0 + 18], [-w - 9, Y0 + 13]], c), B, { base: 3, hi: 6, lo: 1, soft: false });
  for (const way of [-1, 1]) form(p, (s, c) => s.poly([[-6, Y0 + 6], [-6 + way * w * 0.4, Y0 - 1], [-6 + way * w * 0.95, Y0 + 2], [-6 + way * w * 0.95, Y0 + 11], [-6 + way * w * 0.4, Y0 + 9], [-6, Y0 + 15]], c), N, { base: way < 0 ? 6 : 7, hi: 7, lo: 4, soft: false });
  if (open > 0.8) for (const [x, y, l] of [[-31, 4, 9], [-30, 7, 11], [-17, 4, 8], [7, 4, 9], [9, 7, 9]]) p.rect(x, Y0 + y, l, 1, N[4]);
}
// The way of the strip: out of the middle, up, over and down to the right.
const WAY = Array.from({ length: 61 }, (_, k) => { const u = k / 60; return [-6 + Math.sin(u * 3) * -10 + u ** 1.5 * 38, Y0 + 6 - Math.sin(u * 2.350) * 48]; });
const on = (u) => WAY[Math.round(Math.max(0, Math.min(1, u)) * 60)];
const lies = (u) => { const [a, b] = [on(u - 0.04), on(u + 0.04)]; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
/** One picture on the strip. */
function cell(p, u, what, k) {
  const [x, y] = on(u);
  at(p, x, y, lies(u), (s) => {
    s.rect(-7, -6, 14, 12, what === "gone" ? N[1] : B[6]);
    if (what === "sword") { s.beam(-4, 4, 4, -4, 2, N[0]); s.beam(-4, 0, 0, 4, 1.600, N[0]); }
    if (what === "sun") { s.circle(0, 1, 3.600, A[4]); s.rect(-7, 3, 14, 3, A[2]); }
    if (what === "hero") hero(s, 0, 6, { small: true, k });
  });
}
/** The hero: feet at (x, y). */
function hero(p, x, y, { small = false, step = 0, wave = false, k = 0 } = {}) {
  if (small) { p.rect(x - 2, y - 6, 5, 5, A[3]); p.circle(x + 0.5, y - 8, 2.600, N[7]); p.rect(x - 2, y - 11, 5, 2, A[2]); return; }
  const l = Math.round(Math.sin(step) * 4);
  p.beam(x - 2, y - 7, x - 3 + l, y - 1, 3, A[2]); p.beam(x + 2, y - 7, x + 3 - l, y - 1, 3, A[3]);
  form(p, (s, c) => s.poly([[x - 5, y - 16], [x - 11, y - 4 + (k % 2)], [x - 2, y - 5], [x + 2, y - 16]], c), B, { base: 4, hi: 6, lo: 2, soft: false });
  form(p, (s, c) => s.rect(x - 4, y - 16, 9, 11, c), A, { base: 4, hi: 6, lo: 2 });
  p.beam(x + 4, y - 14, x + 9, wave ? y - 21 - (k % 2) * 2 : y - 9, 2.600, A[5]);
  form(p, (s, c) => s.circle(x + 0.5, y - 21, 6, c), N, { base: 7, hi: 7, lo: 4 });
  p.rect(x - 5, y - 23, 12, 3, A[2]); p.rect(x + 1, y - 22, 2, 2, N[7]); p.rect(x + 4, y - 22, 2, 2, N[7]);
  form(p, (s, c) => s.poly([[x - 5, y - 24], [x - 3, y - 29], [x + 1, y - 27], [x + 5, y - 29], [x + 6, y - 24]], c), M, { base: 3, hi: 5, lo: 1, soft: false });
  p.rect(x + 1, y - 18, 3, 1, N[0]);
}
const PICTURES = ["sun", "sword", "hero"];
/** The film itself, one long ribbon with its holes. */
function ribbon(p, far) {
  const many = Math.round(far * 60);
  form(p, (s, c) => { for (let q = 1; q <= many; q += 1) { const a = lies(q / 60); const [x, y] = WAY[q]; const [dx, dy] = [Math.sin(a) * 10, Math.cos(a) * 10]; const [x0, y0] = WAY[q - 1]; const b = lies((q - 1) / 60); s.poly([[x0 - Math.sin(b) * 10, y0 + Math.cos(b) * 10], [x0 + Math.sin(b) * 10, y0 - Math.cos(b) * 10], [x + dx, y - dy], [x - dx, y + dy]], c); s.beam(x - dx, y + dy, x + dx, y - dy, 1.6, c); } }, N, { base: 2, hi: 4, lo: 1, soft: false });
  for (let q = 1; q < many; q += 3) { const a = lies(q / 60); const [x, y] = WAY[q]; for (const w of [-8, 8]) p.rect(Math.round(x + Math.sin(a) * w) - 1, Math.round(y - Math.cos(a) * w) - 1, 2, 2, N[7]); }
}
const strip = (p, far, k, isEmpty) => { ribbon(p, Math.min(1, far)); for (let q = 3; q >= 0; q -= 1) { const u = far - q * 0.27; if (u > 0.02) cell(p, u, q === 0 && isEmpty ? "gone" : PICTURES[(((2 - q) % 3) + 3) % 3], k); } };
const front = (p) => { p.poly([[-14, Y0 + 5], [-6, Y0 + 8], [3, Y0 + 5], [3, Y0 + 9], [-6, Y0 + 14], [-14, Y0 + 9]], N[7]); p.line(-6, Y0 + 8, -6, Y0 + 14, N[4]); };
export const sign = {
  area: "world", groups: ["Based on"], long: { come: 0.6, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The book claps open, and the film shoots out.
    halo(g, 0, 0, 36, A, 0.28);
    const y = key(t, [0, -16], [0.12, 0, "in"]);
    p.ty += Math.round(y); book(p, key(t, [0, 0.2], [0.12, 0.3], [0.24, 1.06, "out"], [0.3, 1])); p.ty -= Math.round(y);
    if (t > 0.2) strip(p, key(t, [0.2, 0], [0.45, 1.03, "out"], [0.55, 1]), k, false);
    if (t > 0.2) front(p);
    dust(p, -6, Y0 + 17, t - 0.12, { wide: 28, r: 4, long: 0.28 });
  },
  stay({ p, g, t, k }) {
    const OUT = 0.75;
    const DOWN = 1.15;
    const BACK = 2.35;
    halo(g, 0, 0, 36, A, 0.28);
    const beat = Math.floor(k / 2);
    const shake = t > 0.4 && t < OUT ? (beat % 2 ? 0.012 : -0.012) : ring(t - OUT, 0.02, 24, 0.3);
    const isEmpty = t >= OUT && t < 2.72;
    // Then the film runs on, and the next hero comes up in it.
    book(p); strip(p, 1 + shake, beat, isEmpty); front(p);
    const [hx, hy] = on(1);
    if (t > 0.4 && t < OUT) { p.rect(hx - 9, hy + 6, 4, 3, A[5]); p.rect(hx + 5, hy + 6, 4, 3, A[5]); }
    if (t >= OUT && t < DOWN) {
      const u = seg(t, OUT, DOWN);
      const s = 0.45 + u * 0.55;
      const [x, y] = [hx + (19 - hx) * u, hy + 12 + (Y0 + 12 - hy - 12) * u * u - Math.sin(u * Math.PI) * 9];
      pressed(p, x, y, s, s, (d) => hero(d, x, y, { wave: true, k: beat }));
      if (u < 0.3) rays(p, hx, hy, 11, 17, 9, N, { turn: 0.3 });
    } else if (t >= DOWN && t < BACK) {
      // Down. A wave to us, a look at the book, and off with it.
      const x = key(t, [DOWN, 19], [1.75, 19], [BACK, -4]);
      const isWalk = t > 1.75;
      const e = t - DOWN;
      const sq = e < 0.05 ? 0.8 : e < 0.1 ? 1.06 : 1;
      const high = isWalk ? Y0 + 12 - Math.abs(Math.sin(t * 16)) * 2 : Y0 + 12;
      at(p, isWalk ? x : 0, 0, 0, (d) => { if (isWalk) hero(d, 0, high, { step: t * 16, k: beat }); else pressed(d, 19, Y0 + 12, 2 - sq, sq, (r) => hero(r, 19, Y0 + 12, { wave: t > 1.3 && t < 1.7, k: beat })); }, isWalk);
      dust(p, 19, Y0 + 12, e, { wide: 12, r: 3, long: 0.25, many: 2 });
    } else if (t >= BACK && t < BACK + 0.25) {
      // Head first back into the story.
      const u = (t - BACK) / 0.25;
      const y = Y0 + 12 - Math.sin(u * Math.PI) * 16;
      if (u < 0.9) pressed(p, -6, y, 0.85 - u * 0.5, 0.85 - u * 0.4, (d) => at(d, -6, y - 8, 0, (r) => hero(r, 0, 8, { k: beat }), true));
      if (u > 0.5) for (const [q, a] of [-2.4, -1.9, -1.2, -0.7].entries()) p.line(-6 + Math.cos(a) * 9, Y0 + 5 + Math.sin(a) * 6, -6 + Math.cos(a) * (15 + q % 2 * 3), Y0 + 5 + Math.sin(a) * 13, N[7]);
    }
    if (t > 2.6 && t < 2.72) { for (const q of [0.2, 0.4, 0.6, 0.8]) { const [x, y] = on(q + (t - 2.6)); p.circle(x, y, 3, N[7]); } }
    if (t > 2.72 && t < 2.86) wink(p, hx + 7, hy - 8, t < 2.8 ? 5 : 3, N[7], B[6]);
  },
  go({ p, g, k }) {
    // The film is drawn in like a tongue, and the book shuts.
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) { book(p, [1, 1.04, 0.5, 0.16][k]); if (k < 2) { strip(p, [0.62, 0.3][k], k, false); front(p); } }
    if (k === 3) puff(p, -6, Y0, 6, 0.4);
    if (k > 2) gone(p, -4, Y0 - 4, 30, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; book(p); strip(p, 1, k, true); front(p); p.tx += 2;
    at(p, -25, -4, 0, (s) => hero(s, 0, 6, { step: k * 1.6, wave: true, k }), true);
    rush(p, g, k, n, { long: 26, stretch: 1.02 });
  },
};
