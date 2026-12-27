import { A, B, dust, form, gone, halo, key, M, N, pressed, puff, seg, wink } from "./_lib.js";

// A street at night. One house has to yawn, and then its neighbor has to, and then theirs.
const GROUND = 30;
/** Each house: where its middle is, how wide and high it is, its color, and what kind of roof it has. */
const HOUSES = [
  { x: -34, w: 19, h: 30, C: B, roof: "point" }, { x: -13, w: 19, h: 46, C: A, roof: "flat" },
  { x: 9, w: 21, h: 34, C: M, roof: "step" }, { x: 32, w: 20, h: 42, C: B, roof: "point" },
];
/** Its two windows are its eyes, and its door is its mouth. `open` is how wide that is, `shut` how much its eyes are closed. */
function house(p, { x, w, h, C, roof }, { open = 0, shut = 0, tall = 1, lit = true, look = 0 } = {}) {
  const high = Math.round(h * tall);
  const [left, top] = [x - Math.floor(w / 2), GROUND - high];
  if (roof === "flat") { form(p, (s, c) => s.rect(x + 3, top - 9, 4, 8, c), N, { base: 3, hi: 5, lo: 1, soft: false }); }
  form(p, (s, c) => s.rect(left, top, w, high, c), C, { base: 3, hi: 5, lo: 1 });
  if (roof === "point") form(p, (s, c) => s.poly([[left - 3, top + 2], [x, top - 13], [left + w + 3, top + 2]], c), C === B ? A : B, { base: 4, hi: 6, lo: 2 });
  if (roof === "flat") form(p, (s, c) => s.rect(left - 2, top - 3, w + 4, 5, c), B, { base: 4, hi: 6, lo: 2, soft: false });
  if (roof === "step") for (const [q, r] of [[0, w + 4], [1, w - 4], [2, w - 12]]) form(p, (s, c) => s.rect(x - Math.floor(r / 2), top - 2 - q * 4, r, 5, c), B, { base: 4, hi: 6, lo: 2, soft: false });
  const eye = top + 7;
  for (const way of [-1, 1]) {
    const ex = x + way * 5 - 2;
    p.rect(ex - 1, eye - 1, 6, 9, N[0]);
    p.rect(ex, eye, 4, 7, lit ? N[7] : N[2]);
    if (lit) { p.rect(ex + 1 + look, eye + 3, 2, 3, N[0]); }
    const lid = Math.round(shut * 7);
    if (lid > 0) p.rect(ex, eye, 4, lid, C[2]);
    if (lid > 5) p.rect(ex, eye + 6, 4, 1, C[6]);
  }
  const [mw, mh] = [6 + Math.round(open * 5), 9 + Math.round(open * 8)];
  p.rect(x - Math.ceil(mw / 2) - 1, GROUND - mh - 1, mw + 2, mh + 1, N[0]);
  if (open < 0.15) { p.rect(x - 3, GROUND - 9, 6, 9, C[1]); p.px(x + 1, GROUND - 5, N[7]); } else { p.rect(x - Math.ceil(mw / 2), GROUND - mh, mw, mh, N[1]); p.ellipse(x, GROUND - 1, mw / 2 - 0.5, 3, B[5]); p.rect(x - mw / 2, GROUND, mw, 3, 0); }
}
const street = (p, w = 1) => { form(p, (s, c) => s.rect(-47 * w, GROUND, 94 * w, 5, c), N, { base: 3, hi: 6, lo: 1, soft: false }); for (let x = -40; x < 40; x += 13) if (Math.abs(x + 3) < 44 * w) p.rect(x, GROUND + 2, 6, 1, N[6]); };
const MOON = [-32, -28];
const sky = (p, t) => { p.circle(...MOON, 6, (d, a) => N[d > 0.6 && a > 0 && a < 2 ? 5 : 7]); for (const [k, [x, y]] of [[-6, -34], [16, -26], [43, -32], [-46, -12]].entries()) if ((Math.floor(t * 4) + k) % 4) p.px(x, y, N[6]); else wink(p, x, y, 1, N[7], N[5]); };
const LONG = 3.2;
export const sign = {
  area: "world", groups: ["In town"], shift: [0, 2], long: { come: 0.6, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    // One after the other shoots out of the ground.
    halo(g, 0, 0, 36, A, 0.24);
    if (t > 0.4) sky(p, 0);
    for (const [k, one] of HOUSES.entries()) {
      const e = t - 0.05 - k * 0.09;
      if (e < 0) continue;
      house(p, one, { tall: key(e, [0, 0.45], [0.1, 1.16, "out"], [0.18, 0.95], [0.25, 1]), lit: e > 0.2 });
      dust(p, one.x, GROUND, e, { wide: 9, r: 3, long: 0.25, many: 2 });
    }
    street(p, key(t, [0, 0.3], [0.15, 1, "out"]));
  },
  stay({ p, g, t }) {
    halo(g, 0, 0, 36, A, 0.24);
    sky(p, t);
    for (const [k, one] of HOUSES.entries()) {
      // It breathes in, grows, lets go, and is a little smaller for a moment.
      const e = t - 0.35 - k * 0.5;
      const open = e < 0 || e > 0.8 ? 0 : key(e, [0, 0], [0.25, 1], [0.5, 1], [0.72, 0]);
      const tall = e < 0 || e > 1.1 ? 1 : key(e, [0, 1], [0.3, 1.13], [0.5, 1.13], [0.75, 0.93], [0.9, 1.02], [1.05, 1]);
      // The next one sees it coming.
      const sees = e > -0.4 && e < 0 && k > 0 ? -1 : e > 0.9 && e < 1.4 && k < 3 ? 1 : 0;
      house(p, one, { open, tall, shut: open > 0.3 ? 1 : 0, look: sees });
      if (e > 0.45 && e < 0.95) for (const q of [0, 1]) puff(p, one.x + 3 + q * 5, GROUND - 14 - (e - 0.45) * 26 - q * 5, 3.6, seg(e, 0.45 + q * 0.08, 0.95), N, 6);
    }
    street(p);
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.24);
    if (k < 4) { for (const [q, one] of HOUSES.entries()) if (k - q * 0.4 < 3) pressed(p, one.x, GROUND, 1, [0.96, 0.7, 0.35, 0.12][k], (s) => house(s, one, { shut: 1 })); street(p, [1, 0.9, 0.6, 0.25][k]); }
    if (k === 0) p.circle(...MOON, 6, N[7]);
    gone(p, 0, GROUND - 6, 0, -22, k - 3, A);
    if (k === 1) wink(p, ...MOON, 5, N[7], N[5]);
  },
};
