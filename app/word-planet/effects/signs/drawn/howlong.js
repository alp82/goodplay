import { A, at, B, ball, bits, form, gone, halo, key, M, N, pressed, rays, seg } from "./_lib.js";

// "Five more minutes." Sun and moon take turns, quicker and quicker, the beard grows, and a bird builds its nest. Then somebody looks up from the game, and rolls the beard up like a blind. Five more minutes.
const FLOOR = 36;
/** Red, gray, white: the tones of the hair as it gets older. */
const HAIR = [[B, 4, 6, 2], [N, 4, 6, 2], [N, 7, 7, 4]];
const hairOf = (age) => HAIR[Math.min(2, Math.floor(age * 2.99))];
/** Sun or moon on their way over the sky: `u` goes from 0 at the left to 1 at the right. */
function lights(p, u, isMoon) {
  const a = Math.PI * (1 - u);
  const [x, y] = [Math.cos(a) * 38, 14 - Math.sin(a) * 46];
  if (y > 24) return;
  if (isMoon) { const f = [x - 3, y - 2]; p.circle(x, y, 8, (d, b) => { const [q, v] = [x + Math.cos(b) * d * 8, y + Math.sin(b) * d * 8]; return Math.hypot(q - f[0] + 1, v - f[1]) < 6 ? 0 : N[d > 0.8 && b < -0.3 ? 7 : 6]; }); return; }
  rays(p, x, y, 10, 13, 8, B, { turn: u * 3, w: 2, heat: 5 });
  ball(p, x, y, 7.5, 7.5, B, { base: 5 });
}
/** The beard: it hangs from the chin at y = 2, and lies on the floor when it is longer than that. `long` is from 0 to 1.4, `age` gives its color. */
function beard(p, long, age, wave) {
  if (long < 0.04) return;
  const [C, base, hi, lo] = hairOf(age);
  const low = 3 + Math.min(1, long) * (FLOOR - 5);
  const wide = 7 + Math.min(1, long) * 5;
  const over = Math.max(0, long - 0.72) * 46;
  form(p, (s, c) => {
    s.poly([[-10, -7], [-7, -2], [7, -2], [10, -7], [wide + 1, low * 0.5], [wide - 2, low - 3], [3 + wave, low + 2], [0, low - 1], [-4 + wave, low + 2], [-wide + 2, low - 3], [-wide - 1, low * 0.5]], c);
    if (over > 0) s.poly([[-wide, FLOOR - 7], [wide, FLOOR - 7], [wide + over, FLOOR - 3], [wide + over + 3 + wave, FLOOR + 1], [-wide - over, FLOOR + 1], [-wide - over - 3 + wave, FLOOR - 3]], c);
  }, C, { base, hi, lo, soft: false });
  for (const [x, y, l] of [[-4, 4, 6], [3, 8, 7], [-1, 15, 7], [5, 18, 5], [-6, 20, 6]]) if (y + l < low) p.rect(x, y, 1, l, C[base - 2]);
}
/** The player, on a cushion with crossed legs. */
function body(p) {
  form(p, (s, c) => s.ellipse(0, FLOOR - 1, 27, 4, c), N, { base: 4, hi: 6, lo: 2, soft: false });
  form(p, (s, c) => { s.poly([[-9, 3], [9, 3], [14, 14], [12, 28], [-12, 28], [-14, 14]], c); }, N, { base: 2, hi: 4, lo: 1, soft: false });
  for (const way of [-1, 1]) { form(p, (s, c) => { s.beam(way * 8, 28, way * 20, 31, 8, c); s.beam(way * 20, 31, way * 4, 33, 6, c); }, B, { base: 3, hi: 5, lo: 1, soft: false }); p.rect(way * 7 - 3, 32, 7, 4, N[7]); }
}
function hands(p, k, { up = 0, isStill = false } = {}) {
  const tap = isStill ? 0 : Math.floor(k / 2) % 2;
  const y = 20 - up;
  for (const way of [-1, 1]) { p.beam(way * 12, 10, way * 17, 18 - up * 0.5, 7, N[0]); p.beam(way * 17, 18 - up * 0.5, way * 9, y + 1, 6, N[0]); p.beam(way * 12, 10, way * 17, 18 - up * 0.5, 5, N[3]); p.beam(way * 17, 18 - up * 0.5, way * 9, y + 1, 4, N[4]); }
  form(p, (s, c) => { s.rect(-9, y - 4, 18, 7, c); s.circle(-8, y + 1, 4, c); s.circle(8, y + 1, 4, c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
  p.rect(-7, y - 2, 1, 3, N[7]); p.rect(-8, y - 1, 3, 1, N[7]); p.rect(4 + tap, y - 2 + tap, 2, 2, N[7]);
  for (const way of [-1, 1]) p.circle(way * 10, y + (way > 0 ? tap : 1 - tap), 2.6, M[5]);
}
function head(p, { face = "", look = 0, hair = 0, age = 0, blink = false, down = 0 } = {}) {
  const [C, base, hi, lo] = hairOf(age);
  // Hair that nobody cuts.
  const h = 6 + hair * 6;
  form(p, (s, c) => { s.ellipse(0, -13, 13 + hair * 3, h + 7, c); if (hair > 0.3) for (const way of [-1, 1]) s.poly([[way * 8, -14], [way * (14 + hair * 4), -13], [way * (14 + hair * 5), -10 + hair * 16], [way * 9, -4]], c); }, C, { base, hi, lo, soft: false });
  form(p, (s, c) => s.ellipse(0, -8, 11, 10, c), M, { base: 4, hi: 6, lo: 3, soft: false });
  p.poly([[-10, -13], [-8, -17], [0, -15], [8, -17], [10, -13], [4, -14], [-3, -13]], C[base - 1]);
  for (const way of [-1, 1]) {
    const x = way * 5;
    if (blink) p.rect(x - 2, -8, 4, 1, N[0]);
    else if (face === "happy") { p.line(x - 2, -8, x, -10, N[0]); p.line(x, -10, x + 2, -8, N[0]); }
    else { const big = face === "oh" ? 4.2 : 3.4; p.circle(x, -8, big + 0.8, N[0]); p.circle(x, -8, big, N[7]); p.rect(x - 1 + look, face === "oh" ? -8 + down : -7, 2, 2, N[0]); }
  }
  if (face === "oh") p.rect(-2, -2, 4, 4, N[0]); else if (face === "happy") p.rect(-3, -2, 6, 2, N[0]); else p.rect(-2, -1, 4, 1, N[0]);
}
function nest(p, y, u, k, { flies = 0 } = {}) {
  if (u > 0.3) form(p, (s, c) => { s.ellipse(0, y, 9 * Math.min(1, u), 4, c); }, M, { base: 3, hi: 5, lo: 1, soft: false });
  // The bird: it comes with a twig, and sits down.
  const [bx, by] = flies ? [10 + flies * 40, y - 6 - flies * 5] : [key(u, [0, -40], [0.3, 0, "out"]), key(u, [0, y - 9], [0.3, y - 5])];
  if (bx > 43) return;
  const w = flies || u < 0.3 ? (k % 4 < 2 ? -5 : 3) : 0;
  form(p, (s, c) => { s.ellipse(bx, by, 6, 4.4, c); s.circle(bx + 5, by - 4, 3.6, c); s.poly([[bx - 4, by - 1], [bx - 11, by - 4], [bx - 10, by + 1]], c); }, A, { base: 6, hi: 7, lo: 3, soft: false });
  if (w) p.poly([[bx - 3, by - 1], [bx + 3, by - 1], [bx - 2, by - 2 + w * 1.5]], A[4]); else p.rect(bx - 3, by - 1, 5, 1, A[3]);
  p.rect(bx + 6, by - 5, 1, 2, N[0]); p.rect(bx + 9, by - 4, 3, 2, B[5]);
}
const LONG = 4.4;
/** They see it, pull, and it rolls up. Then it all begins anew: each day is shorter than the one before. */
const [SEES, PULLS, ROLLS, CLEAN] = [0.6, 1.05, 1.15, 1.65];
const DAYS = [1.7, 2.4, 2.8, 3.15, 3.4, 3.65, 3.9, 4.15, 4.4];
const FULL = 1.4;
function scene(p, t, k) {
  const day = DAYS.findIndex((d) => t < d);
  const from = DAYS[day - 1] ?? 0.9;
  // The moon stands still while somebody has to understand it.
  const u = t < SEES + 0.2 ? 0.75 : t < DAYS[0] ? 0.75 + seg(t, SEES + 0.2, DAYS[0]) * 0.35 : day === DAYS.length - 1 ? seg(t, from, LONG) * 0.75 : (t - from) / (DAYS[day] - from);
  lights(p, u, day % 2 === 0);
  const grows = seg(t, CLEAN + 0.4, LONG - 0.1);
  const long = t < PULLS ? FULL : t < CLEAN ? key(t, [PULLS, FULL], [PULLS + 0.1, FULL * 1.05], [ROLLS, FULL], [CLEAN, 0, "in"]) : grows ** 1.3 * FULL;
  const age = t < CLEAN ? 1 : grows;
  const hair = t < CLEAN ? 1 : t < CLEAN + 0.2 ? 0 : grows;
  const isOff = t > SEES && t < CLEAN + 0.35;
  const nod = isOff ? 0 : [0, 0, 1, 1][Math.floor(k / 2) % 4];
  body(p);
  at(p, 0, nod, 0, (s) => {
    head(s, {
      hair, age, down: t < SEES + 0.25 ? 2 : 0, blink: (t > SEES - 0.1 && t < SEES) || (t > SEES + 0.3 && t < SEES + 0.4) || (t > 2.5 && t < 2.6), look: isOff ? 0 : Math.floor(k / 6) % 2 ? 1 : -1,
      face: t >= SEES && t < CLEAN - 0.1 ? "oh" : t >= CLEAN - 0.1 && t < CLEAN + 0.35 ? "happy" : "",
    });
    if (t < ROLLS || t > 2.6) nest(s, -27 - hair * 5, t < ROLLS ? 1 : seg(t, 2.6, 3.4), k); else if (t < ROLLS + 0.5) nest(s, -30, 0, k, { flies: (t - ROLLS) / 0.5 });
  });
  hands(p, k, { up: key(t, [SEES, 0], [SEES + 0.15, -5], [PULLS, -5], [ROLLS, 0]), isStill: isOff });
  beard(p, long, age, isOff ? 0 : (Math.floor(k / 4) % 2));
  if (t < SEES || t > CLEAN + 0.4) hands(p, k);
  // Rolled up tightly, like a blind.
  if (t >= ROLLS && t < CLEAN) { const y = 5 + Math.min(1, long) * (FLOOR - 9); const r = 6 - Math.min(1, long) * 3; form(p, (s, c) => { s.rect(-13, y - r, 26, r * 2, c); }, N, { base: 6, hi: 7, lo: 3 }); p.ring(-13, y, r, 1, N[2]); p.ring(13, y, r, 1, N[2]); }
  if (t >= SEES && t < SEES + 0.2) for (const [x, y] of [[-6, -33], [0, -36], [6, -33]]) p.rect(x, y - 6, 2, 4, N[7]);
  if (t >= CLEAN && t < CLEAN + 0.1) rays(p, 0, 2, 12, t < CLEAN + 0.05 ? 18 : 24, 12, N);
  bits(p, 0, -28, t - ROLLS - 0.05, [[-60, -40, 3, 4], [40, -60, 2, 5], [-20, -80, 2, 4], [70, -20, 3, 3]], M, { long: 0.4, g: 380 });
}
export const sign = {
  area: "good", groups: ["How long"], shift: [0, 3], long: { come: 0.65, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    // Down on the cushion, one day like a flash, and the beard rolls out.
    halo(g, 0, 2, 28, B, 0.26);
    const s = key(t, [0, 0.2], [0.12, 1.14, "out"], [0.2, 0.92], [0.28, 1]);
    const grown = seg(t, 0.32, 0.6);
    if (t > 0.2) lights(p, t < 0.42 ? seg(t, 0.2, 0.42) : seg(t, 0.42, 0.64) * 0.75, t >= 0.42);
    pressed(p, 0, FLOOR, 1, s, (q) => { body(q); head(q, { hair: grown, age: grown, look: -1 }); hands(q, k); beard(q, grown * FULL, grown, 0); if (grown > 0.5) nest(q, -32, 1, k); hands(q, k); });
  },
  stay({ p, g, t, k }) { halo(g, 0, 2, 28, B, 0.26); scene(p, t, k); },
  go({ p, g, k }) {
    halo(g, 0, 2, [28, 26, 18, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) return pressed(p, 0, FLOOR, [1.05, 0.8, 0.4][k], [0.86, 0.5, 0.16][k], (s) => scene(s, 0, 0));
    gone(p, 0, 22, 26, -34, k - 3, B);
  },
};
