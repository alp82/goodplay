import { A, at, B, bits, dust, form, gone, halo, key, N, pressed, rays, ring, seg, wink } from "./_lib.js";

// A pig with a slot in its back. It gets a coin, and one more, and looks at us until it gets the next one.
const GROUND = 31;
const [X, Y] = [-2, 8];
const LEG = GROUND - Y - 13;
const coin = (p, x, y, flat = 1) => {
  const w = Math.max(1.2, 7 * Math.abs(flat));
  p.ellipse(x, y, w + 1, 8, N[0]); p.ellipse(x, y, w, 7, B[5]); if (w > 3) { p.ellipse(x, y, w - 2, 5, B[3]); p.rect(Math.round(x) - 1, Math.round(y) - 3, 2, 6, B[7]); }
  p.line(x - w * 0.5, y - 5, x - w * 0.2, y - 6, N[7]);
};
/** `fat` is how much it has eaten, `chew` moves its cheeks, `ears` lifts them, `look` is where its eyes go. */
function pig(p, { x = X, y = Y, fat = 0, chew = 0, ears = 0, look = 0, up = 0, happy = false, a = 0, tail = 0 } = {}) {
  at(p, x, y, a, (s) => {
    const [rx, ry] = [24 + fat * 2, 18 + fat * 1.6];
    // The tail, the two legs behind, the body, the two in front.
    s.arc(-rx - 2, -2 + tail, 4, () => 2.4, 0.5, 5.6, B[5]);
    for (const lx of [-11, 13]) form(s, (d, c) => d.rect(lx, 13, 7, Math.min(LEG, GROUND - y - 13), c), B, { base: 2, hi: 3, lo: 1, soft: false });
    form(s, (d, c) => { d.ellipse(0, 0, rx, ry, c); d.ellipse(16, 2, 15, 14, c); }, B, { base: 5, hi: 7, lo: 3 });
    for (const lx of [-17, 7]) form(s, (d, c) => d.rect(lx, 13, 8, Math.min(LEG, GROUND - y - 13), c), B, { base: 4, hi: 6, lo: 2, soft: false });
    s.rect(-10, Math.round(-ry) + 1, 14, 3, N[0]); s.rect(-10, Math.round(-ry) + 4, 14, 1, B[7]);
    for (const [ex, way] of [[9, -1], [24, 1]]) { form(s, (d, c) => d.poly([[ex - 5, -10], [ex + way * 3, -19 - ears * 4], [ex + 5, -9]], c), B, { base: 4, hi: 6, lo: 2, soft: false }); s.poly([[ex - 2, -10], [ex + way * 2, -15 - ears * 3], [ex + 2, -10]], B[2]); }
    for (const ex of [11, 24]) {
      if (happy) { s.line(ex - 3, -2, ex, -5, N[0]); s.line(ex, -5, ex + 3, -2, N[0]); s.line(ex - 3, -1, ex, -4, N[0]); s.line(ex, -4, ex + 3, -1, N[0]); continue; }
      s.ellipse(ex, -4, 3.8, 4.6, N[0]); s.ellipse(ex, -4, 2.8, 3.6, N[7]); s.rect(ex - 1 + look, -5 + up, 3, 3, N[0]); s.px(ex + look, -5 + up, N[7]);
    }
    form(s, (d, c) => d.ellipse(19 + chew, 5, 8, 6, c), B, { base: 6, hi: 7, lo: 3 });
    s.rect(15 + chew, 3, 2, 4, B[2]); s.rect(21 + chew, 3, 2, 4, B[2]);
    if (chew) s.rect(15, 13, 8, 2, N[0]); else s.line(15, 13, 23, 13, B[1]);
  });
}
const floor = (p, w = 1) => p.rect(-34 * w, GROUND, 68 * w, 1, N[4]);
const [SX, SY] = [X - 3, Y - 18];
const LONG = 3.2;
export const sign = {
  area: "good", groups: ["Time and money"], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    halo(g, 0, 0, 34, B, 0.26);
    const y = key(t, [0, -14], [0.16, Y + 3, "in"], [0.26, Y - 5, "out"], [0.38, Y + 1, "in"], [0.45, Y]);
    floor(p, key(t, [0, 0.2], [0.16, 1, "out"]));
    pressed(p, X, GROUND, t >= 0.15 && t < 0.2 ? 1.12 : 1, t >= 0.15 && t < 0.2 ? 0.86 : 1, (s) => pig(s, { y, ears: t < 0.16 ? 1 : 0, look: 0 }));
    dust(p, X, GROUND, t - 0.16, { wide: 28, r: 5, long: 0.35 });
  },
  stay({ p, g, t }) {
    // Two coins, each of them chewed. Then it waits. Then one eye goes to where they came from.
    const [ONE, TWO] = [0.35, 1.05];
    halo(g, 0, 0, 34, B, 0.26);
    floor(p);
    const since = t < ONE ? 9 : t < TWO ? t - ONE : t - TWO;
    const isChewing = since < 0.42;
    const chew = isChewing ? (Math.floor(since / 0.1) % 2 ? 1 : -1) : 0;
    const waits = t > TWO + 0.55;
    const eye = t - TWO - 0.55;
    const fat = key(t, [ONE, 0], [ONE + 0.1, 0.6, "back"], [TWO, 0.6], [TWO + 0.1, 1.2, "back"], [LONG - 0.7, 1.2], [LONG - 0.35, 0]);
    const falls = (at0) => { const u = seg(t, at0 - 0.3, at0); if (u > 0 && u < 1) coin(p, SX, SY - 27 + 24 * u * u, Math.cos(u * 7)); };
    pig(p, {
      fat, chew, happy: isChewing && since > 0.05, ears: waits ? (eye > 0.35 && eye < 0.55 ? 1 : 0) + ring(eye - 0.35, 0.5, 30, 0.3) : t < ONE ? 0.8 : 0,
      look: waits ? (eye < 0.3 ? 0 : eye < 0.7 ? -1 : eye < 1.05 ? 1 : 0) : -1, up: waits && eye > 0.3 && eye < 0.7 ? -1 : t < ONE || (t > TWO - 0.35 && t < TWO) ? -1 : 0,
      y: Y + (since < 0.05 ? 2 : 0), tail: Math.floor(t * 5) % 2, a: waits ? key(eye, [0.75, 0], [0.9, 0.07], [1.1, 0.07], [1.25, 0]) : 0,
    });
    falls(ONE); falls(TWO);
    for (const at0 of [ONE, TWO]) { const e = t - at0; if (e >= 0 && e < 0.1) rays(p, SX, SY, 5, e < 0.05 ? 10 : 13, 7, B, { turn: Math.PI, sy: 0.8, heat: 7 }); bits(p, SX, SY, e, [[-50, -70, 2, 7], [45, -80, 2, 6]], B, { long: 0.3, g: 380 }); }
    // Its stomach has something to say.
    if (waits && eye > 0.8 && eye < 1.1) for (const q of [0, 1]) p.arc(X - 18 - q * 5, Y + 6, 8, () => 1.6, 2.4, 3.9, N[eye % 0.1 < 0.05 ? 7 : 5]);
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) { floor(p, [1, 0.8, 0.4][k]); pressed(p, X, GROUND, [1.08, 0.9, 0.6][k], [0.86, 1.1, 0.7][k], (s) => pig(s, { ears: 1, happy: true, y: Y - [0, 4, 14][k] })); }
    dust(p, X, GROUND, k * 0.05 - 0.05, { wide: 24, r: 5, long: 0.3 });
    gone(p, 0, 0, 26, -30, k - 3, B);
    if (k === 6) wink(p, 26, -30, 2, N[7], A[6]);
  },
};
