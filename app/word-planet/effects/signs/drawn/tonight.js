import { A, at, B, form, halo, hash, key, N, pressed, rays, ring, rush, shine, TAU, wink } from "./_lib.js";

// A house at night. The light goes out, and comes on again: one more round. In the end the moon pulls its cap down.
const [HX, HY] = [-10, 27];
function hill(p, w = 1) {
  form(p, (s, c) => { s.ellipse(0, 41, 40 * w, 17, c); }, N, { base: 2, hi: 5, lo: 1 });
  for (let y = 31; y < 43; y += 1) for (let x = -44; x < 45; x += 1) { const i = (y + p.ty) * p.w + x + p.tx; p.C[i] = 0; }
  for (const x of [-27, -19, 9, 21, 27]) p.rect(x, 28 + (Math.abs(x) > 22 ? 1 : 0), 3, 1, N[4]);
}
function house(p, lit, beat) {
  form(p, (s, c) => s.rect(HX - 13, HY - 17, 27, 18, c), N, { base: 3, hi: 5, lo: 1 });
  form(p, (s, c) => { s.poly([[HX - 18, HY - 15], [HX, HY - 32], [HX + 18, HY - 15]], c); }, B, { base: 3, hi: 5, lo: 1 });
  form(p, (s, c) => s.rect(HX + 7, HY - 32, 6, 10, c), N, { base: 4, hi: 6, lo: 2, soft: false });
  for (const q of [0, 1, 2]) p.rect(HX - 11 + q * 3, HY - 19 - q * 3, 22 - q * 6, 1, B[2]);
  p.rect(HX - 9, HY - 10, 7, 11, B[1]); p.rect(HX - 8, HY - 9, 5, 10, B[2]); p.px(HX - 4, HY - 4, N[7]);
  // The window, and in it the screen's restless light.
  p.rect(HX + 1, HY - 12, 11, 9, N[0]);
  if (lit) { p.rect(HX + 2, HY - 11, 9, 7, lit === 2 ? (beat % 2 ? B[7] : B[6]) : B[6]); if (lit === 2) { p.rect(HX + 4, HY - 7, 5, 3, N[1]); p.circle(HX + 6.500, HY - 8, 1.600, N[1]); } }
  else p.rect(HX + 2, HY - 11, 9, 7, N[1]);
  p.rect(HX + 6, HY - 11, 1, 7, lit ? B[3] : N[0]);
  p.rect(HX + 1, HY - 3, 11, 1, N[6]);
}
const windowLight = (g, k = 0.34) => shine(g, [[HX + 14, HY - 11], [HX + 27, HY - 1], [HX + 27, HY + 3], [HX + 14, HY + 1]], B, k);
/** The moon, with a face, and a cap that it can pull down. */
function moon(p, x, y, r, { shut = 0, cap = 0, look = 0 } = {}) {
  p.circle(x, y, r, (d, a) => {
    const [nx, ny] = [Math.cos(a) * d, Math.sin(a) * d];
    // A crescent: the dark part is cut out by a second disc.
    if ((nx - 0.62) ** 2 + (ny + 0.32) ** 2 < 0.62) return 0;
    const l = -nx * 0.7 - ny * 0.4;
    return N[l > 0.62 ? 7 : l > 0.2 ? 6 : l > -0.1 ? 5 : 4];
  });
  const [ex, ey] = [x - r * 0.42, y + r * 0.02];
  if (shut) { p.line(ex - 2, ey, ex, ey + 1, N[1]); p.line(ex, ey + 1, ex + 2, ey, N[1]); } else { p.rect(ex - 1 + look, ey - 1, 2, 3, N[0]); }
  p.line(x - r * 0.3, y + r * 0.5, x - r * 0.05, y + r * 0.58, N[2]);
  if (cap > 0) at(p, x - r * 0.42, y - r * 0.74 + (1 - cap) * -7, -0.42, (s) => {
    form(s, (q, c) => { q.poly([[-10, 1], [9, 1], [4, -9], [-5, -13], [-13, -9], [-15, -2], [-11, -3], [-9, -6]], c); }, B, { base: 4, hi: 6, lo: 2 });
    s.beam(-9, 1, 9, 1, 6, N[0]); s.beam(-9, 1, 9, 1, 4, B[6]); s.line(-9, 0, 9, 0, N[7]); s.circle(-14, 0, 3.600, N[0]); s.circle(-14, 0, 2.700, N[7]);
  });
}
const STARS = [[-36, -20], [-22, -28], [-30, -6], [2, -30], [34, -2], [-6, -22], [31, 13]];
const stars = (p, t, many = 7) => { for (const [k, [x, y]] of STARS.entries()) { if (k >= many) break; const b = (t * 1.0 + hash(k, 3)) % 1; if (b < 0.14) wink(p, x, y, b < 0.05 || b > 0.1 ? 1 : 2, N[7], N[5]); else p.px(x, y, N[b < 0.6 ? 6 : 4]); } };
const [MX, MY] = [20, -13];
export const sign = {
  area: "good", groups: ["Tonight"], long: { come: 0.65, stay: 3, go: 0.4, fast: 5 },
  come({ p, g, t, k }) {
    // The sun falls behind the hill, and the other side of the same throw is the moon.
    const isDay = t < 0.25;
    halo(g, 0, 0, 34, isDay ? B : A, isDay ? 0.36 : 0.2);
    if (isDay) { const [x, y] = [[-34, -4], [-32, 6], [-28, 14], [-24, 22], [-20, 26]][k]; p.circle(x, y, 9, (d, a) => (d < 0.5 ? N[7] : B[a < 0 ? 6 : 5])); rays(p, x, y, 11, 15, 10, B, { turn: k * 0.2, heat: 5 }); }
    else { const u = key(t, [0.25, 0], [0.5, 1.06, "out"], [0.6, 1]); moon(p, MX + 10 * (1 - u), MY + 42 * (1 - u), 15, { cap: 0 }); stars(p, t, Math.floor((t - 0.25) * 24)); }
    pressed(p, HX, 28, key(t, [0, 0.5], [0.15, 1.05, "out"], [0.25, 1]), key(t, [0, 0.4], [0.15, 1.06, "out"], [0.25, 1]), (s) => house(s, t > 0.4 ? 2 : 0, k));
    hill(p, key(t, [0, 0.5], [0.15, 1, "out"]));
    if (k === 8) wink(p, HX + 7, HY - 8, 7, N[7], B[6]);
    if (t > 0.4) windowLight(g);
  },
  stay({ p, g, t, k }) {
    const OFF = 0.95;
    const ON = 1.55;
    const beat = Math.floor(k / 3);
    const isOff = t >= OFF && t < ON;
    const lit = isOff ? 0 : 2;
    halo(g, 0, 0, 34, A, 0.2);
    stars(p, (t / 3) * 3);
    // It is pleased, then it is not, and then it pulls down its cap. By the end it peeks again.
    const cap = key(t, [1.85, 0], [2, 1, "back"], [2.72, 1], [2.86, 0, "in"]);
    moon(p, MX + Math.round(ring(t - 1.75, 1.500, 30, 0.3)), MY + Math.round(Math.sin((t / 3) * TAU)), 15, { shut: (t > 0.5 && t < 0.58) || (t > OFF + 0.15 && t < ON + 0.08) || t > 2.05 && t < 2.75, cap, look: t > ON + 0.08 && t < 2.05 ? -1 : 0 });
    house(p, lit, beat);
    hill(p);
    if (lit) windowLight(g, beat % 2 ? 0.36 : 0.28);
    // It has just said good night.
    if (t > OFF + 0.12 && t < ON) for (let q = 0; q < 2; q += 1) { const e = t - OFF - 0.12 - q * 0.18; if (e > 0) p.sprite(["aaa", "..a", ".a.", "a..", "aaa"], { a: N[7] }, HX + 11 + q * 6 + Math.round(e * 6), HY - 22 - q * 6 - Math.round(e * 10)); }
    if (t >= ON && t < ON + 0.12) rays(p, HX + 6.500, HY - 8, 8, t < ON + 0.05 ? 13 : 16, 10, t < ON + 0.05 ? N : B, { turn: 0.3 });
  },
  go({ p, g, k }) {
    // The day pulls the night off like a cloth: the moon goes under, the house folds, one ray is left.
    halo(g, 0, 0, 34, k < 3 ? A : B, [0.2, 0.18, 0.2, 0.34, 0.4, 0.3, 0.2, 0.1][k]);
    if (k < 4) {
      moon(p, MX + k * 2, MY + [2, 12, 28, 45][k], 15, { shut: 1 });
      pressed(p, HX, 30, [1.03, 1, 0.9, 0.7][k], [0.94, 0.8, 0.45, 0.14][k], (s) => house(s, 0, 0));
      return hill(p, [1, 0.95, 0.8, 0.6][k]);
    }
    const w = [34, 24, 10, 3][k - 4];
    p.rect(-w, 27, w * 2, 1, B[6]); p.rect(-w * 0.6, 26, w * 1.200, 2, N[7]);
    if (k < 6) p.circle(0, 27, k === 4 ? 9 : 5, (d, a) => (a < 0.05 || a > 3.09 ? (d < 0.55 ? N[7] : B[6]) : 0));
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.26);
    p.tx -= 6;
    moon(p, MX - 2, MY, 16, { cap: 1, shut: 1 });
    house(p, 2, k); hill(p, 0.92);
    p.tx += 6;
    rush(p, g, k, n, { long: 34, stretch: 1.06 });
  },
};
