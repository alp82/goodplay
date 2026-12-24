import { A, at, B, form, halo, key, M, N, pressed, ring, rush, seg, wink } from "./_lib.js";

// The curtain has fallen. Somebody comes out in front of it, bows, bows again, and is taken away from below.
const [TOP, FLOOR] = [-33, 26];
/** Its folds. `shut` is how far both halves have come, `peek` a gap in the middle, `hem` how high it is lifted there. */
function curtain(p, shut = 1, peek = 0, wave = 0, hem = 0) {
  const edge = 38;
  for (const way of [-1, 1]) for (let x = 0; x < edge; x += 1) {
    const inner = edge * (1 - shut) + (shut === 1 ? peek : 0);
    if (x < inner) continue;
    const at0 = (x - inner) / Math.max(1, edge - inner);
    const fold = Math.sin(at0 * 15.500 + wave * way);
    const tone = fold > 0.75 ? 6 : fold > 0 ? 4 : fold > -0.7 ? 3 : 1;
    const low = FLOOR - Math.round(fold > 0 ? 1 : 0) - (x < 9 ? Math.round(hem * (1 - x / 9)) : 0);
    const X = way < 0 ? -x - 1 : x;
    p.rect(X, TOP, 1, low - TOP, B[tone]);
    p.rect(X, low - 5, 1, 2, M[6]);
  }
}
function theatre(p, high = 1) {
  // The frame above and beside, and the boards.
  form(p, (s, c) => { s.rect(-44, TOP - 2, 7, (FLOOR - TOP + 3) * high, c); s.rect(37, TOP - 2, 7, (FLOOR - TOP + 3) * high, c); }, A, { base: 4, hi: 6, lo: 1 });
  form(p, (s, c) => { s.rect(-46, TOP - 9, 92, 9, c); s.poly([[-14, TOP - 8], [0, TOP - 14], [14, TOP - 8]], c); }, A, { base: 4, hi: 6, lo: 1 });
  for (let q = 0; q < 7; q += 1) p.circle(-36 + q * 12, TOP - 1, 6.500, (d, a) => (a > -0.1 && a < 3.24 ? B[d > 0.75 ? 6 : d > 0.4 ? 4 : 3] : 0));
  form(p, (s, c) => { s.rect(-46, FLOOR, 92, 6, c); s.rect(-42, FLOOR + 6, 84, 6, c); }, A, { base: 3, hi: 6, lo: 1, soft: false });
  for (const x of [-30, -15, 0, 15, 30]) { p.circle(x, FLOOR + 7, 3, (d, a) => (a < 0 ? N[7] : 0)); p.rect(x - 3, FLOOR + 7, 7, 2, M[4]); }
}
/** The actor, feet at (x, y). `bow` bends in the middle, from 0 to 1. */
function actor(p, x, y, { bow = 0, arms = 0, oh = false, step = 0 } = {}) {
  for (const w of [-1, 1]) { p.beam(x + w * 3, y - 11, x + w * 3 + Math.sin(step) * 3 * w, y - 2, 3.4, A[1]); form(p, (s, c) => s.rect(x + w * 4 - 3 + Math.sin(step) * 3 * w, y - 3, 6, 3, c), N, { base: 6, soft: false }); }
  const a = bow * 1.2;
  at(p, x, y - 11, a, (s) => {
    for (const w of [-1, 1]) s.beam(w * 4, -12, w * (9 + arms * 4), -6 - arms * 12, 3.2, A[w < 0 ? 5 : 3]);
    form(s, (q, c) => q.poly([[-6, 1], [-7, -14], [7, -14], [6, 1]], c), A, { base: 4, hi: 6, lo: 2 });
    s.poly([[-3, -14], [3, -14], [0, -6]], N[7]); s.rect(-2, -14, 5, 2, B[5]);
    form(s, (q, c) => q.circle(0, -21, 7, c), N, { base: 7, hi: 7, lo: 4 });
    s.poly([[-7, -22], [-6, -27], [0, -29], [6, -27], [7, -22], [3, -25], [-3, -25]], M[2]);
    for (const q of [-3, 2]) s.rect(q, -22, 2, oh ? 4 : bow > 0.5 ? 1 : 3, N[0]);
    s.rect(oh ? -1 : -2, -17, oh ? 3 : 5, oh ? 3 : 1, N[0]);
  });
}
const hidden = (p, y) => { for (let v = y; v < 43; v += 1) for (let x = -50; x < 51; x += 1) { const i = (v + p.ty) * p.w + x + p.tx; if (i < p.C.length) p.C[i] = 0; } };
const rose = (p, x, y, a) => at(p, x, y, a, (s) => { s.line(0, 0, 0, 8, M[3]); s.circle(0, 0, 2.6, B[5]); s.px(-1, -1, N[7]); });
export const sign = {
  area: "story", groups: ["Ending"], shift: [0, 2], long: { come: 0.6, stay: 3.3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // The stage stands up, and at once the curtain runs together.
    halo(g, 0, 0, 36, A, 0.28);
    const up = key(t, [0, 0.4], [0.12, 1.02, "out"], [0.18, 1]);
    pressed(p, 0, FLOOR + 12, 1, up, (s) => { s.rect(-38, TOP, 76, FLOOR - TOP, A[0]); s.poly([[-9, TOP], [9, TOP], [20, FLOOR], [-20, FLOOR]], A[2]); curtain(s, key(t, [0.1, 0.18], [0.42, 1, "in"]), 0, ring(t - 0.42, 1.2, 24, 0.2)); theatre(s); });
  },
  stay({ p, g, t, k }) {
    const PULL = 2.3;
    const wave = ring(t - 0.55, 0.9, 16, 0.6) + ring(t - PULL - 0.3, 1.2, 20, 0.5);
    halo(g, 0, 0, 36, A, 0.28);
    curtain(p, 1, key(t, [0.06, 0], [0.2, 9, "out"], [0.5, 0]), wave, 0);
    // Out through the middle, a bow, another one, and then something has it by the foot.
    const bow = key(t, [0.8, 0], [1, 1, "out"], [1.25, 1], [1.4, 0], [1.62, 0], [1.76, 1, "out"], [1.95, 1], [2.05, 0]);
    const down = key(t, [PULL - 0.15, 0], [PULL, 9, "out"], [PULL + 0.14, 7], [PULL + 0.32, 52, "in"]);
    if (t > 0.08 && down < 50) {
      const e = t > 2.08;
      p.ty += Math.round(down); actor(p, e && t < PULL ? (Math.floor(k / 2) % 2 ? 1 : 0) : 0, FLOOR, { bow, arms: e ? 1 : key(t, [0.5, 0], [0.65, 1, "out"], [0.8, 0.3]), oh: e }); p.ty -= Math.round(down);
    }
    hidden(p, FLOOR);
    theatre(p);
    // The one hand that is in charge of endings.
    if (t > 1.98 && t < PULL + 0.12) { const y = FLOOR - key(t, [1.98, -6], [2.1, 5, "out"], [PULL, 1], [PULL + 0.1, -6, "in"]); form(p, (s, c) => { s.rect(-8, y, 7, Math.max(0, FLOOR + 2 - y), c); s.beam(-7, y + 1, 1, y - 1, 3, c); s.beam(-7, y + 4, 2, y + 3, 3, c); }, N, { base: 6, hi: 7, lo: 3, soft: false }); }
    // Roses for the first bow. The last one comes too late.
    for (const [q, [x0, x1, from]] of [[-40, -20, 0.95], [40, 17, 1.1], [42, 2, 2.62]].entries()) { const u = seg(t, from, from + 0.35); if (u <= 0 || t > 3.1 + q * 0.06) continue; rose(p, x0 + (x1 - x0) * u, u < 1 ? FLOOR - 4 - Math.sin(u * Math.PI) * 24 : FLOOR - 1, u < 1 ? u * 8 : 1.5); }
  },
  go({ p, g, k }) {
    // The lamps go out from the sides to the middle, and all of it is flat scenery.
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) pressed(p, 0, FLOOR + 6, [1, 0.72, 0.36, 0.08][k], [0.96, 1, 1, 0.9][k], (s) => { curtain(s); theatre(s); });
    if (k === 4) wink(p, 0, 0, 12, N[7], B[6]);
    if (k === 5) wink(p, 0, 0, 5, N[7], B[6]);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 4; pressed(p, 0, 0, 0.94, 1, (s) => { curtain(s, 1, 0, k * 1.25); actor(s, 0, FLOOR, { arms: 1, bow: -0.1 }); hidden(s, FLOOR); theatre(s); }); p.tx += 4;
    rush(p, g, k, n, { long: 26, stretch: 1.02 });
  },
};
