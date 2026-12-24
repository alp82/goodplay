import { A, at, B, dust, eyes, form, gone, halo, key, M, N, pressed, puff, ring, rush, seg, wink } from "./_lib.js";

// A sofa with a place for two. A cushion comes, and a blanket. Then the cat, and it was a sofa for one.
const SEAT = 14;
const FLOOR = 36;
/** `dent` is where somebody sits and how deep. */
function sofa(p, dent = [0, 0], bob = 0) {
  for (const x of [-34, 30]) form(p, (s, c) => s.rect(x, FLOOR - 5, 5, 5, c), N, { base: 3, soft: false });
  form(p, (s, c) => { s.rect(-34, -13 + bob, 68, 34, c); s.rect(-31, -16 + bob, 62, 4, c); }, B, { base: 3, hi: 5, lo: 1 });
  p.rect(0, -12 + bob, 1, 24, B[1]); for (const x of [-17, 17]) p.rect(x, -2 + bob, 2, 2, B[1]);
  for (const way of [-1, 1]) form(p, (s, c) => { for (let q = 0; q < 28; q += 1) { const x = way < 0 ? -28 + q : q; const d = Math.abs(x + 0.5 - dent[0]); const deep = d < 15 ? Math.round(dent[1] * Math.cos((d / 15) * 1.57)) : 0; s.rect(x, SEAT + deep, 1, 9 - deep, c); } }, B, { base: 5, hi: 7, lo: 3, soft: false });
  form(p, (s, c) => s.rect(-32, SEAT + 9, 64, 9, c), B, { base: 4, hi: 5, lo: 1, soft: false });
  for (const way of [-1, 1]) form(p, (s, c) => { s.rect(way * 34 - 6, 3 + bob, 12, 29 - bob, c); s.circle(way * 34, 3 + bob, 7.4, c); }, B, { base: 4, hi: 7, lo: 2 });
  for (const way of [-1, 1]) p.circle(way * 34, 3 + bob, 3, B[3]);
}
/** What one plays with, lying on the seat. */
function pad(p, x, y, a, C) {
  at(p, x, y, a, (s) => { form(s, (q, c) => { q.rect(-8, -5, 16, 7, c); q.circle(-7, 0, 4.2, c); q.circle(7, 0, 4.2, c); }, C, { base: C === N ? 6 : 3, hi: 7, lo: C === N ? 4 : 1, soft: false }); const ink = C === N ? N[1] : N[7]; s.rect(-7, -3, 1, 3, ink); s.rect(-8, -2, 3, 1, ink); s.rect(4, -3, 2, 2, C === N ? B[4] : N[7]); s.rect(7, -1, 2, 2, C === N ? B[4] : N[7]); });
}
const cushion = (p, x, y, a, s0 = 1) => pressed(p, x, y + 9, 2 - s0, s0, (d) => at(d, x, y, a, (s) => { form(s, (q, c) => q.poly([[-11, -11], [0, -8], [11, -11], [9, 0], [11, 10], [0, 8], [-11, 10], [-9, 0]], c), N, { base: 6, hi: 7, lo: 4 }); s.poly([[0, -4], [4, 0], [0, 4], [-4, 0]], B[5]); }));
function blanket(p, u) {
  // Thrown over the back, it comes down in one wave.
  const y = -20 + u * 5;
  form(p, (s, c) => s.poly([[-27, y], [-3, y + (1 - u) * -9], [-4, y + 8 + 14 * u], [-10, y + 10 + 16 * u], [-15, y + 8 + 14 * u], [-21, y + 10 + 16 * u], [-26, y + 8 + 14 * u]], c), M, { base: 5, hi: 7, lo: 3, soft: false });
  for (const q of [0.25, 0.6]) p.line(-26, y + 6 + q * 14 * u, -5, y + 6 + q * 14 * u, N[7]);
}
/** The cat. Lying it is as long as the sofa. */
function cat(p, x, y, { pose = "walk", step = 0, look = -1, shut = false, tail = 0 } = {}) {
  const o = { base: 2, hi: 5, lo: 0 };
  const head = (s, hx, hy) => {
    form(s, (q, c) => { q.ellipse(hx, hy, 9, 7.5, c); q.poly([[hx - 9, hy - 2], [hx - 8, hy - 13], [hx - 2, hy - 7]], c); q.poly([[hx + 9, hy - 2], [hx + 8, hy - 13], [hx + 2, hy - 7]], c); }, N, o);
    for (const w of [-1, 1]) s.poly([[hx + w * 7, hy - 5], [hx + w * 7, hy - 10], [hx + w * 4, hy - 7]], B[4]);
    if (shut) for (const w of [-1, 1]) { s.line(hx + w * 4 - 2, hy, hx + w * 4, hy + 1, N[7]); s.line(hx + w * 4, hy + 1, hx + w * 4 + 2, hy, N[7]); }
    else eyes(s, hx, hy, { gap: 4, rx: 2, ry: 2.4, look, white: N[7] });
    s.rect(hx - 1, hy + 3, 2, 1, B[5]);
  };
  at(p, x, y, 0, (s) => {
    if (pose === "lie") {
      s.beam(24, -5, 31, -8 - tail, 4, N[1]); s.beam(31, -8 - tail, 30, -14 - tail * 2, 4, N[2]);
      form(s, (q, c) => { q.ellipse(2, -8, 25, 8, c); q.rect(-24, -5, 50, 5, c); q.beam(-20, -3, -31, -1, 4.6, c); q.beam(18, -3, 30, -1, 4.6, c); }, N, o);
      return head(s, -17, -14);
    }
    const l = Math.sin(step) * 3;
    s.beam(12, -10, 19, -16, 3.4, N[1]); s.beam(19, -16, 18 + tail, -24, 3.4, N[2]);
    for (const [q, w] of [[-8, 1], [-4, -1], [7, -1], [11, 1]]) s.beam(q, -6, q + l * w, -1, 3.4, N[w > 0 ? 2 : 1]);
    form(s, (q, c) => { q.ellipse(2, -9, 13, 6, c); }, N, o);
    head(s, -12, -17);
  });
}
const LEFT = -17;
const RIGHT = 16;
export const sign = {
  area: "good", groups: ["Good for"], long: { come: 0.6, stay: 3.4, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // The sofa drops, bounces, and the two pads fall into it.
    halo(g, 0, 0, 36, B, 0.24);
    const s = key(t, [0, 0.8], [0.1, 0.8], [0.2, 1.06, "out"], [0.28, 1]);
    pressed(p, 0, FLOOR, 2 - s, s, (q) => sofa(q), { dy: key(t, [0, -12], [0.1, 0, "in"]) });
    dust(p, 0, FLOOR, t - 0.1, { wide: 40, r: 4, long: 0.25 });
    for (const [x, from, C, a] of [[LEFT, 0.12, N, -0.1], [RIGHT, 0.2, A, 0.1]]) if (t > from) pad(p, x, key(t, [from, -26], [from + 0.18, SEAT - 5, "in"], [from + 0.25, SEAT - 9, "out"], [from + 0.32, SEAT - 5, "in"]), t < from + 0.18 ? (t - from) * 8 : a, C);
  },
  stay({ p, g, t, k }) {
    const CUSH = 0.6;
    const THROW = 0.95;
    const JUMP = 1.45;
    const LAND = 1.68;
    const OFF = [2.05, 2.3];
    const LEAVE = 2.95;
    halo(g, 0, 0, 36, B, 0.24);
    const isCat = t >= LAND && t < LEAVE;
    sofa(p, isCat ? [0, 3] : [0, 0], Math.round(ring(t - LAND, 2, 26, 0.25)));
    if (t > THROW && t < LEAVE) { const u = key(t, [THROW, 0], [THROW + 0.18, 1, "out"]); blanket(p, u); }
    if (t > LEAVE && t < LEAVE + 0.12) blanket(p, 1 - (t - LEAVE) * 7);
    // The cushion squeezes in between them.
    if (t > CUSH - 0.2 && t < LAND) { const y = key(t, [CUSH - 0.2, -30], [CUSH, SEAT - 10, "in"]); cushion(p, 1, y, t < CUSH ? (CUSH - t) * 3 : 0, key(t, [CUSH, 1], [CUSH + 0.04, 0.7], [CUSH + 0.12, 1.06], [CUSH + 0.18, 1])); }
    // Under the cat: gone. It comes out sideways, and flat.
    if (t >= LAND && t < LAND + 0.4) { const e = t - LAND; cushion(p, 4 + 90 * e, SEAT - 14 - 90 * e + 260 * e * e, e * 9, 0.8); }
    const beat = Math.floor(k / 2);
    const push = [-1, 1].map((w, q) => key(t, [OFF[q] - 0.12, 0], [OFF[q], 1, "out"]));
    for (const [q, [x, C, a]] of [[LEFT, N, -0.1], [RIGHT, A, 0.1]].entries()) {
      const w = q ? 1 : -1;
      const e = t - OFF[q];
      if (e < 0) pad(p, x + w * push[q] * 5 + (isCat ? w * 7 : 0), SEAT - 5 + (isCat ? 1 : 0) - Math.round(ring(t - LAND, 4, 24, 0.2)), a, C);
      else if (e < 0.45) { const f = e / 0.45; pad(p, x + w * (12 + 13 * f), SEAT - 5 - Math.sin(f * Math.PI) * 9 + (FLOOR - SEAT) * f * f, a + w * f * 3, C); }
      else if (t < LEAVE) pad(p, x + w * 25, FLOOR - 4, w * 3.1, C);
      else { const f = seg(t, LEAVE, 3.3); pad(p, x + w * 25 * (1 - f), FLOOR - 4 + (SEAT - 1 - FLOOR) * f - Math.sin(f * Math.PI) * 16, f < 1 ? w * 3.1 * (1 - f) + a : a, C); }
    }
    if (t >= JUMP && t < LAND) { const u = seg(t, JUMP, LAND); cat(p, 34 - 32 * u, FLOOR + (SEAT - FLOOR) * u - Math.sin(u * Math.PI) * 26, { step: 1.5, tail: 4 }); }
    if (t > JUMP - 0.3 && t < JUMP) { cat(p, 34, FLOOR, { step: 0, tail: beat % 2 ? 3 : 0 }); }
    if (isCat) {
      const e = t - LAND;
      if (e < 0.1) pressed(p, 0, SEAT + 2, 1.1, 0.7, (s) => cat(s, 0, SEAT + 2, { pose: "lie" })); else cat(p, 0, SEAT + 2, { pose: "lie", look: t < 2.2 ? -1 : 1, shut: t > 2.5, tail: [0, 2, 3, 1][Math.floor(t * 3) % 4] });
      if (e < 0.25) { puff(p, -22, SEAT, 5, e * 4); puff(p, 24, SEAT, 5, e * 4); }
      if (t > 2.6) p.sprite(["aaa", "..a", ".a.", "a..", "aaa"], { a: N[7] }, -10 + Math.round((t - 2.6) * 8), -20 - Math.round((t - 2.6) * 18));
    }
    if (t >= LEAVE && t < LEAVE + 0.25) { const u = (t - LEAVE) / 0.25; cat(p, 4 - 52 * u, SEAT + (FLOOR - SEAT) * u - Math.sin(u * Math.PI) * 18, { step: 2, tail: 3 }); }
    if (t > 3.3) wink(p, 0, SEAT - 12, 3, N[7], B[6]);
  },
  go({ p, g, k }) {
    // It folds, as those do that are a bed as well.
    halo(g, 0, 0, [36, 32, 20, 0, 0, 0, 0][k], B, 0.22);
    if (k < 3) pressed(p, 0, FLOOR, [1, 0.96, 0.6][k], [0.92, 0.5, 0.2][k], (s) => sofa(s));
    if (k > 1) dust(p, 0, FLOOR, (k - 2) / 20, { wide: 34, r: 4, long: 0.22 });
    if (k < 2) { pad(p, LEFT, SEAT - 12 - k * 10, k, N); pad(p, RIGHT, SEAT - 12 - k * 10, -k, A); }
    gone(p, 0, 6, 26, -28, k - 2, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, B, 0.28);
    p.tx -= 4; pressed(p, 0, 0, 0.94, 1, (s) => { sofa(s); cat(s, 0, SEAT + 2, { pose: "lie", look: -1, tail: k % 3 }); }); p.tx += 4;
    rush(p, g, k, n, { long: 26, stretch: 1.02 });
  },
};
