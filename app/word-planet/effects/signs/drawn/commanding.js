import { A, at, B, dust, form, gone, halo, key, M, N, pressed, rays, rush, wink } from "./_lib.js";

// A baton says left, a baton says right, and the whole row turns as one. Except for the last one.
const GROUND = 30;
const ROW = [-29, -11, 7, 25];
/** A tin soldier on his plate, feet at (x, y). `way` is where he looks: -1, 0 or 1. */
function soldier(p, x, y, way, { C = A, jump = 0, red = false } = {}) {
  form(p, (s, c) => s.ellipse(x, y, 8, 2.6, c), M, { base: 4, hi: 6, lo: 2, soft: false });
  y -= jump;
  p.rect(x - 4, y - 11, 3, 10, N[3]); p.rect(x + 1, y - 11, 3, 10, N[2]); p.rect(x - 5, y - 2, 4, 2, N[0]); p.rect(x + 1, y - 2, 4, 2, N[0]);
  form(p, (s, c) => { s.rect(x - 5, y - 23, 11, 13, c); }, C, { base: 4, hi: 6, lo: 2 });
  if (way) { p.rect(x + (way > 0 ? 2 : -2), y - 22, 1, 11, N[7]); p.rect(x - way * 5 - (way > 0 ? 2 : 1), y - 20, 4, 9, C[3]); }
  else { p.line(x - 4, y - 22, x + 4, y - 13, N[7]); p.line(x + 4, y - 22, x - 4, y - 13, N[7]); }
  p.rect(x - 5, y - 13, 11, 2, B[5]);
  // The musket stands on the shoulder that is away from us.
  const gx = x - (way || 1) * 7;
  p.rect(gx, y - 38, 1, 24, N[6]); p.rect(gx - 1, y - 21, 3, 9, M[3]);
  p.rect(x - 3, y - 29, 7, 6, red ? B[6] : N[7]);
  if (way) { p.rect(x + way * 2, y - 27, 1, 2, N[0]); p.px(x + way * 4, y - 26, N[7]); } else { p.rect(x - 2, y - 27, 1, 2, N[0]); p.rect(x + 2, y - 27, 1, 2, N[0]); if (red) p.rect(x - 1, y - 25, 3, 1, N[0]); }
  form(p, (s, c) => { s.rect(x - 4, y - 41, 9, 11, c); }, N, { base: 2, hi: 4, lo: 1 });
  p.rect(x - 4 + (way > 0 ? 2 : 0), y - 30, 7, 1, B[5]); p.rect(x, y - 38, 2, 3, B[6]); p.rect(x, y - 44, 2, 3, B[5]);
}
/** The hand of somebody important. (x, y) is its grip. */
function baton(p, x, y, a) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => d.beam(-25, 0, 4, 0, 3.4, c), M, { base: 5, hi: 7, lo: 3, soft: false });
    form(s, (d, c) => d.circle(-26, 0, 3, c), B, { base: 5, hi: 7, lo: 3, soft: false });
    form(s, (d, c) => { d.rect(2, -5, 9, 11, c); d.rect(9, -5, 5, 11, c); }, N, { base: 6, hi: 7, lo: 4 });
    for (const q of [-2, 1, 4]) s.rect(2, q, 5, 1, N[4]);
    form(s, (d, c) => d.rect(13, -7, 8, 14, c), B, { base: 4, hi: 6, lo: 2, soft: false });
  });
}
export const sign = {
  area: "brains", groups: ["Commanding"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // They fall in, one after the other, as exactly as a row of dominoes would.
    halo(g, 0, 0, 36, A, 0.28);
    for (const [q, x] of ROW.entries()) {
      const e = t - q * 0.07;
      if (e < 0) continue;
      const y = key(e, [0, -26], [0.12, 0, "in"], [0.18, -2, "out"], [0.22, 0]);
      const s = e >= 0.12 && e < 0.16 ? 0.84 : 1;
      pressed(p, x, GROUND, 2 - s, s, (d) => soldier(d, x, GROUND, -1), { dy: Math.round(y) });
      dust(p, x, GROUND, e - 0.12, { wide: 6, r: 2.6, long: 0.2, many: 2 });
    }
    if (t > 0.3) baton(p, key(t, [0.3, 40], [0.45, 22, "out"]), -26, 0.2);
  },
  stay({ p, g, t }) {
    const ONE = 0.45;
    const TWO = 1.15;
    const SEEN = 1.55;
    const FIX = 2.05;
    const THREE = 2.6;
    halo(g, 0, 0, 36, A, 0.28);
    // They look left, right, left again. The turn itself is one picture from the front.
    const turnsAt = (at0) => t >= at0 && t < at0 + 0.05;
    for (const [q, x] of ROW.entries()) {
      const isLast = q === 3;
      let way = t < ONE ? -1 : t < TWO ? 1 : -1;
      if (isLast && t >= TWO) way = t < SEEN + 0.1 ? 1 : t < FIX ? 0 : -1;
      if (turnsAt(ONE) || (turnsAt(TWO) && !isLast) || (isLast && turnsAt(FIX))) way = 0;
      const stares = !isLast && t >= SEEN && t < 2.3;
      const hop = [ONE, TWO, THREE].some((at0) => t >= at0 && t < at0 + 0.1) && !(isLast && t >= TWO && t < TWO + 0.2) ? 2 : isLast && t >= FIX && t < FIX + 0.15 ? 4 : 0;
      soldier(p, x, GROUND, stares ? 1 : way, { jump: hop, red: isLast && t > SEEN + 0.1 && t < 2.5 });
    }
    const lift = (at0) => key(t, [at0 - 0.25, 0], [at0 - 0.1, 0.3, "out"], [at0, -0.28, "in"], [at0 + 0.1, -0.24], [at0 + 0.25, 0]);
    const a = 0.2 + lift(ONE) + lift(TWO) + lift(THREE);
    const taps = t > SEEN + 0.1 && t < FIX - 0.05 ? [0, -0.12][Math.floor(t * 10) % 2] : 0;
    baton(p, 22, -26, a + taps);
    for (const at0 of [ONE, TWO, THREE]) if (t >= at0 && t < at0 + 0.1) rays(p, -5, -33, 4, t < at0 + 0.05 ? 9 : 11, 7, N, { turn: 0.2 });
    if (t > SEEN && t < FIX) { p.rect(ROW[3] + 10, GROUND - 48, 2, 6, B[6]); p.rect(ROW[3] + 10, GROUND - 40, 2, 2, B[6]); }
    if (t > SEEN + 0.2 && t < FIX) p.rect(ROW[3] - 7, GROUND - 38 + Math.floor((t - SEEN) * 14), 2, 3, N[7]);
    if (t > THREE + 0.1 && t < THREE + 0.22) wink(p, ROW[3] + 1, GROUND - 40, 4, N[7], B[6]);
  },
  go({ p, g, k }) {
    // The first one tips over, and the rest of the row follows him.
    halo(g, 0, 0, [36, 34, 28, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) {
      for (const [q, x] of [...ROW.entries()].reverse()) { const v = Math.max(0, k * 1.2 - q * 0.45); if (v < 2.4) at(p, x + 6, GROUND, Math.min(1.4, v * 0.6), (s) => soldier(s, -6, 0, -1)); }
      return;
    }
    dust(p, 4, GROUND, (k - 2) * 0.08, { wide: 36, r: 5, long: 0.38, many: 4 });
    gone(p, 14, -28, 36, -36, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2;
    for (const [q, x] of ROW.entries()) soldier(p, x, GROUND - 4, q === 3 ? 1 : -1, { jump: (k + q) % 2 ? 3 : 0 });
    p.tx += 2;
    rush(p, g, k, n, { long: 26, stretch: 1.02, squash: 1 });
  },
};
