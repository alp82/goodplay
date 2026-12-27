import { A, at, B, bits, clamp, form, gone, halo, key, N, puff, rays, ring, TAU, wink } from "./_lib.js";

// A duck at the shooting gallery, and somebody aims at it. It ducks. In the end it is tired of that, and holds up a flag.
const WATER = 16;
/** A duck of tin on its stick, with a target painted on. */
function duck(p, x, y, { a = 0, way = 1, look = 0, shut = false } = {}) {
  at(p, x, y, a, (s) => {
    s.rect(-1, 10, 3, 26, N[4]); s.rect(-1, 10, 1, 26, N[6]);
    form(s, (d, c) => { d.ellipse(-2, 4, 17, 11, c); d.poly([[-14, -2], [-23, -8], [-18, 6]], c); d.circle(9, -11, 9, c); d.rect(3, -8, 10, 10, c); }, A, { base: 5, hi: 7, lo: 3 });
    form(s, (d, c) => d.poly([[16, -13], [25, -10], [25, -8], [16, -6]], c), B, { base: 4, hi: 6, lo: 2, soft: false });
    s.circle(-4, 4, 7.4, B[4]); s.circle(-4, 4, 5, N[7]); s.circle(-4, 4, 2.6, B[4]);
    if (shut) { s.line(8, -13, 13, -13, N[0]); s.line(8, -12, 13, -12, N[0]); } else { s.circle(10.5, -13, 3.6, N[7]); s.rect(10 + look, -14, 2, 3, N[0]); }
  }, way < 0);
}
/** Two waves of painted wood, one before the other. */
function waves(p, t, w = 1) {
  const from = Math.round(-44 * w);
  for (const [n, y, C, tone] of [[0, WATER, N, 3], [1, WATER + 9, B, 3]]) {
    const slide = Math.round(Math.sin(t * TAU + n * Math.PI) * 4);
    for (let x = from; x < -from; x += 1) {
      const top = Math.round(y + Math.abs(((x + slide + 200 + n * 7) % 14) - 7) * 0.75 - 3);
      for (let v = top; v < 38; v += 1) p.px(x, v, C[v === top ? tone + 3 : v < top + 2 ? tone + 1 : v > 35 ? tone - 2 : tone]);
    }
  }
}
/** What somebody aims with. `tight` pulls it together before the shot. */
function aim(p, x, y, tight = 0, hot = false) {
  const r = 14 - tight * 5;
  const C = hot ? N : B;
  p.ring(x, y, r + 1.5, 4.5, N[0]); p.ring(x, y, r, 2, C[hot ? 7 : 5]);
  for (let k = 0; k < 4; k += 1) { const [c, s] = [Math.round(Math.cos((k * TAU) / 4)), Math.round(Math.sin((k * TAU) / 4))]; p.beam(x + c * (r - 5), y + s * (r - 5), x + c * (r + 5), y + s * (r + 5), 4, N[0]); p.beam(x + c * (r - 4), y + s * (r - 4), x + c * (r + 4), y + s * (r + 4), 2, C[hot ? 7 : 6]); }
  p.rect(Math.round(x) - 1, Math.round(y) - 1, 2, 2, N[7]);
}
/** A hole in the wall, where nobody is any more. */
function shot(p, x, y, e) {
  if (e < 0) return;
  if (e < 0.05) p.circle(x, y, 9, N[7]);
  else if (e < 0.15) rays(p, x, y, 6, e < 0.1 ? 13 : 16, 10, A, { w: 2, heat: 6 });
  bits(p, x, y, e, [[-60, -80, 3, 6], [50, -100, 3, 5], [20, -60, 2, 7], [-30, -110, 2, 5]], N, { long: 0.3, g: 420 });
  puff(p, x, y - 4 - e * 20, 6, clamp(e / 0.5), N, 5);
}
const LONG = 3.4;
export const sign = {
  area: "action", groups: ["Shooters"], shift: [0, 2], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    halo(g, 0, 0, 34, A, 0.26);
    if (t > 0.15) duck(p, -14, key(t, [0.15, 34], [0.35, -8, "out"], [0.45, -2]), { a: ring(t - 0.3, 0.12, 24, 0.3) });
    waves(p, 0, key(t, [0, 0.2], [0.16, 1.06, "out"], [0.24, 1]));
  },
  stay({ p, g, t }) {
    halo(g, 0, 0, 34, A, 0.26);
    const [ONE, TWO, FLAG, DOWN] = [0.75, 1.65, 2.05, 2.95];
    // Where the duck is: left, right, and left again.
    const isRight = t >= ONE + 0.2 && t < TWO + 0.2;
    const x = isRight ? 15 : -14;
    const up = key(t, [ONE - 0.08, -2], [ONE, 34, "in"], [ONE + 0.22, 34], [ONE + 0.38, -7, "out"], [ONE + 0.46, -2], [TWO - 0.08, -2], [TWO, 34, "in"], [FLAG, 34], [DOWN - 0.1, 34], [DOWN + 0.1, -6, "out"], [DOWN + 0.2, -2]);
    const swim = Math.round(Math.sin((t / LONG) * TAU * 2) * 1.5);
    if (up < 33) duck(p, x, up + swim, { way: isRight ? -1 : 1, look: t < ONE ? key(t, [0.2, 0], [0.5, 2]) : t < TWO ? 1 : 0, shut: t > DOWN + 0.25 && t < DOWN + 0.33, a: Math.sin((t / LONG) * TAU * 2) * 0.05 });
    // The flag comes up alone, and says enough.
    if (t >= FLAG && t < DOWN) {
      const y = key(t, [FLAG, 40], [FLAG + 0.15, 4, "out"], [DOWN - 0.12, 4], [DOWN, 44, "in"]);
      at(p, -10, y + 26, Math.sin((t - FLAG) * 17) * 0.22, (s) => {
        form(s, (d, c) => d.rect(-1, -50, 3, 50, c), N, { base: 4, hi: 6, lo: 2, soft: false });
        form(s, (d, c) => d.poly([[2, -50], [13, -47], [26, -50], [26, -32], [13, -29], [2, -32]], c), N, { base: 6, hi: 7, lo: 4 });
      });
    }
    shot(p, -14, 0, t - ONE); shot(p, 15, -2, t - TWO);
    waves(p, t / LONG);
    // It wanders, finds the duck, gets tight, and is too late. When the flag comes it goes away, a little ashamed.
    const ax = key(t, [0, 33], [0.5, -14], [ONE, -14], [ONE + 0.15, -12], [ONE + 0.55, 15], [TWO, 15], [FLAG + 0.1, 12], [FLAG + 0.45, -2], [FLAG + 0.6, -2], [DOWN, 33, "in"], [LONG, 33]);
    const ay = key(t, [0, -26], [0.5, 1], [ONE, 0], [ONE + 0.06, -6, "out"], [ONE + 0.55, -2], [TWO, -2], [TWO + 0.06, -8, "out"], [FLAG + 0.45, -14], [FLAG + 0.6, -14], [DOWN, -26, "in"], [LONG, -26]);
    const tight = Math.max(key(t, [0.5, 0], [ONE - 0.05, 1], [ONE + 0.1, 0]), key(t, [ONE + 0.55, 0], [TWO - 0.05, 1], [TWO + 0.1, 0]));
    aim(p, ax, ay, tight, (t >= ONE - 0.05 && t < ONE + 0.05) || (t >= TWO - 0.05 && t < TWO + 0.05));
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { duck(p, -14, [-6, 8, 26][k], { shut: true }); waves(p, 0, [1, 0.8, 0.4][k]); }
    if (k > 1) gone(p, -10, 14, 24, -24, k - 3, A);
    if (k === 2) wink(p, 24, 10, 4, N[7], B[6]);
  },
};
