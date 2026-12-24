import { A, B, dust, form, gone, halo, key, M, N, pressed, rays, ring, rush, seg, wink, at } from "./_lib.js";

// A seed in a pot becomes a sprout, a bush, a tree. An apple falls, and is the next seed: of a larger one, it is sure.
const TOP = 18;
function pot(p, dy = 0, squash = 1) {
  pressed(p, 0, 39, 2 - squash, squash, (q) => {
    form(q, (s, c) => { s.poly([[-13, TOP + 6 + dy], [13, TOP + 6 + dy], [10, 38 + dy], [-10, 38 + dy]], c); }, A, { base: 4, hi: 6, lo: 1 });
    form(q, (s, c) => s.rect(-16, TOP + dy, 32, 7, c), A, { base: 5, hi: 7, lo: 2, soft: false });
    q.rect(-13, TOP + dy - 1, 26, 2, M[1]);
  });
}
const leaf = (p, x, y, a, l, tone = 4) => { if (l > 1) at(p, x, y, a, (s) => { form(s, (q, c) => q.poly([[0, 0], [l * 0.35, -l * 0.32], [l * 0.8, -l * 0.26], [l, 0], [l * 0.7, l * 0.24], [l * 0.3, l * 0.2]], c), B, { base: tone, hi: 7, lo: 2, soft: false }); if (l > 6) s.line(1, 0, l - 2, 0, B[2]); }); };
const CROWN = [[-13, -16, 11], [12, -17, 11], [-7, -28, 11], [8, -29, 10], [0, -18, 13]];
/** The plant, from 0 (nothing) over 1 (a sprout) and 2 (a small one) to 3 (a tree). `sway` leans it. */
function plant(p, size, sway = 0, fruit = 0) {
  if (size <= 0) return;
  const high = key(size, [0, 0], [1, 13], [2, 25], [3, 26]);
  const w = key(size, [1, 2.4], [2, 3.4], [3, 6]);
  at(p, 0, TOP, sway, (s) => {
    form(s, (q, c) => { q.beam(0, 1, 0, -high, w, c); if (size > 2.4) { q.beam(0, -12, -11, -20, 3, c); q.beam(0, -15, 11, -22, 3, c); } }, M, { base: 3, hi: 5, lo: 1, soft: false });
    if (size <= 2.2) {
      const l = key(size, [0.4, 0], [1, 13], [2, 14]);
      leaf(s, 0, -high, -0.6, l, 5); leaf(s, 0, -high, -2.55, l, 4);
      if (size > 1.3) { const m = key(size, [1.3, 0], [2, 15]); leaf(s, 0, -high * 0.55, -0.25, m, 4); leaf(s, 0, -high * 0.5, -2.95, m, 3); leaf(s, 0, -high, -1.57, m * 0.8, 6); }
    } else {
      const r = key(size, [2.2, 0.3], [2.75, 1.14, "out"], [3, 1]);
      form(s, (q, c) => { for (const [x, y, one] of CROWN) q.circle(x * r, y * r - 6, one * r, c); }, B, { base: 4, hi: 7, lo: 1 });
      for (const [x, y] of [[-14, -23], [-6, -36], [8, -36], [3, -23], [14, -24]]) { s.rect(x * r, y * r, 4, 1, B[6]); s.rect(x * r + 2, y * r + 6, 5, 1, B[2]); }
    }
    if (fruit > 0) apple(s, 12, -16, fruit);
  });
}
function apple(p, x, y, r = 1, a = 0) { if (r < 0.3) return; at(p, x, y, a, (s) => { form(s, (q, c) => { q.circle(-1.6 * r, 0, 4 * r, c); q.circle(1.6 * r, 0, 4 * r, c); }, A, { base: 4, hi: 7, lo: 2 }); if (r > 0.7) { s.rect(0, -6, 1, 3, M[1]); s.rect(1, -6, 3, 2, B[6]); } }); }
export const sign = {
  area: "building", groups: ["Growth"], long: { come: 0.6, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The pot is set down, something falls into it, and it cannot wait.
    halo(g, 0, 0, 34, B, 0.26);
    pot(p, key(t, [0, -14], [0.1, 0, "in"]), key(t, [0.1, 1], [0.101, 0.8], [0.22, 1.05, "out"], [0.3, 1]));
    if (t > 0.05 && t < 0.25) apple(p, 0, key(t, [0.05, -28], [0.25, TOP - 2, "in"]), 0.7);
    dust(p, 0, 38, t - 0.1, { wide: 18, r: 4, long: 0.25 });
    if (t >= 0.25) plant(p, key(t, [0.25, 0], [0.42, 1.25, "out"], [0.5, 1]), ring(t - 0.35, 0.2, 26, 0.25));
    if (k === 5) rays(p, 0, TOP - 2, 4, 12, 9, N, { turn: Math.PI, sy: 0.7 });
  },
  stay({ p, g, t }) {
    halo(g, 0, 0, 34, B, 0.26);
    // It gathers itself before each jump, and shoots up.
    const size = key(t, [0.35, 1], [0.45, 0.8], [0.58, 2.12, "out"], [0.68, 2], [1.1, 2], [1.2, 1.8], [1.4, 3, "out"], [2.55, 3], [2.68, 0, "in"], [2.92, 0], [3.06, 1.25, "out"], [3.14, 1]);
    const sway = ring(t - 0.55, 0.18, 24, 0.4) + ring(t - 1.38, 0.1, 22, 0.4) + ring(t - 2.12, 0.05, 30, 0.2);
    const OFF = 2.1;
    const POT = 2.42;
    const fruit = t < OFF ? key(t, [1.55, 0], [1.72, 1.25, "out"], [1.8, 1]) : 0;
    const hit = t - 2.86;
    pot(p, 0, t < POT ? key(t, [0.45, 1], [0.5, 0.9], [0.6, 1.04], [0.7, 1], [1.2, 1], [1.26, 0.88], [1.4, 1.05], [1.5, 1]) : hit > 0 ? key(hit, [0, 0.86], [0.1, 1.04], [0.16, 1]) : 1);
    if (size <= 3 && size > 0) plant(p, size, sway, fruit);
    // The apple hits the rim, jumps up once more, and the tree is already making room for it.
    if (t >= OFF && t < 2.86) {
      const x = key(t, [OFF, 12], [POT, 14, "line"], [2.86, 0, "line"]);
      const y = t < POT ? key(t, [OFF, 2], [POT, TOP - 4, "in"]) : TOP - 4 - Math.sin(seg(t, POT, 2.86) * Math.PI) * 26;
      apple(p, x, y, 1, t > POT ? (t - POT) * -9 : 0);
      if (t >= POT && t < POT + 0.1) rays(p, 14, TOP, 3, 9, 7, N, { turn: Math.PI });
    }
    if (hit >= 0 && hit < 0.1) for (const w of [-1, 0, 1]) p.rect(w * 7 - 1, TOP - 6 - (w ? 0 : 4) - hit * 40, 3, 3, M[2]);
    for (const [at0, n] of [[0.5, 1], [1.26, 2]]) { const e = t - at0; if (e >= 0 && e < 0.3) for (let q = 0; q <= n; q += 1) for (const w of [-1, 1]) p.rect(w * (21 + q * 4), 8 - q * 9 - Math.round(e * 50), 1, e < 0.15 ? 8 : 4, N[7]); }
    if (t > 1.76 && t < 1.88) wink(p, 15, -4, 5, N[7], A[6]);
  },
  go({ p, g, k }) {
    // Back into the seed, and the seed is off.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], B, 0.25);
    if (k < 3) { pressed(p, 0, 39, [1, 1.06, 0.7][k], [1, 0.7, 0.24][k], (s) => { pot(s); plant(s, [0.7, 0.3, 0][k]); }); }
    if (k === 2) apple(p, 0, 6, 0.8);
    gone(p, 0, 4, 22, -34, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, B, 0.3);
    p.tx -= 4; plant(p, 3, 0.12 + (k % 2) * 0.03, 1); pot(p); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
