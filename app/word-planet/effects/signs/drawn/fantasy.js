import { A, B, bits, clamp, dust, form, gone, halo, hash, key, M, N, pressed, puff, ring, smoke, TAU, wink } from "./_lib.js";

// An old tower on its hill, with a flag and a light in its window. Then the ground shakes, and it turns out what it was built for.
const FOOT = 21;
function hill(p, w = 1, hot = 0) {
  form(p, (s, c) => { s.ellipse(0, 38, 40 * w, 15, c); }, A, { base: 3, hi: 5, lo: 1 });
  p.rect(-46, 37, 92, 9, 0);
  for (const [x, y] of [[-26, 30], [-19, 33], [22, 29], [29, 33], [14, 33]]) if (Math.abs(x) < 36 * w) { p.rect(x, y, 3, 1, A[5]); p.rect(x + 1, y - 1, 1, 1, A[6]); }
  if (hot > 0) { p.ellipse(0, 25, 13, 3, N[0]); p.ellipse(0, 25, 10, 2, B[Math.round(3 + hot * 3)]); }
}
/** The tower. `fins` is how far its fins are out, `wave` moves its flag. */
function tower(p, y, { fins = 0, wave = 0, x = 0 } = {}) {
  const at = (px, py) => [px + x, py + y];
  if (fins > 0) for (const way of [-1, 1]) form(p, (s, c) => s.poly([at(way * 9, -14), at(way * (9 + fins * 13), -1), at(way * (9 + fins * 13), 6), at(way * 9, -1)], c), B, { base: 4, hi: 6, lo: 2 });
  if (fins > 0.5) form(p, (s, c) => s.poly([at(-7, -1), at(7, -1), at(9, 5), at(-9, 5)], c), N, { base: 3, hi: 5, lo: 1 });
  form(p, (s, c) => s.rect(...at(-10, -34), 20, 34, c), N, { base: 5, hi: 7, lo: 3 });
  // A few of its stones.
  for (const [sx, sy, w] of [[-8, -30, 4], [5, -26, 4], [-6, -9, 4], [2, -5, 5], [4, -17, 4], [-9, -18, 4]]) p.rect(...at(sx, sy), w, 1, N[3]);
  form(p, (s, c) => { s.rect(...at(-13, -38), 26, 7, c); for (const q of [-13, -5, 3, 10]) s.rect(...at(q, -41), q === 10 ? 3 : 5, 4, c); }, N, { base: 5, hi: 7, lo: 2, soft: false });
  form(p, (s, c) => s.poly([at(-11, -40), at(0, -57), at(11, -40)], c), B, { base: 4, hi: 7, lo: 2 });
  p.rect(...at(-4, -29), 8, 11, N[0]); p.circle(...at(0, -28), 4, N[0]); p.rect(...at(-3, -28), 6, 9, M[6]); p.circle(...at(0, -28), 3, M[7]); p.rect(...at(0, -31), 1, 12, N[0]); p.rect(...at(-3, -24), 6, 1, N[0]);
  if (fins < 0.5) { p.rect(...at(-4, -9), 8, 9, N[0]); p.circle(...at(0, -9), 4, N[0]); p.rect(...at(-3, -8), 6, 8, M[2]); p.px(...at(1, -4), N[7]); }
  p.rect(...at(0, -64), 1, 8, N[6]);
  for (let q = 0; q < 11; q += 1) { const v = Math.round(Math.sin(q * 0.6 - wave) * 1.3); p.rect(...at(1 + q, -64 + v), 1, Math.max(1, 6 - Math.floor(q / 2.4)), A[q % 5 === 4 ? 6 : 5]); }
}
/** Fire below it, long and restless. */
function fire(p, y, long, k, x = 0) {
  for (const [C, w, l] of [[B, 15, 1], [M, 10, 0.72], [N, 5, 0.42]]) {
    const far = long * l * (0.88 + (hash(k, w) * 0.24));
    p.poly([[x - w / 2, y + 5], [x + w / 2, y + 5], [x + w * 0.36, y + 5 + far * 0.5], [x + (k % 2 ? 1 : -1), y + 5 + far], [x - w * 0.36, y + 5 + far * 0.5]], C[C === N ? 7 : C === M ? 6 : 5]);
  }
}
const LONG = 3.6;
export const sign = {
  area: "story", groups: ["Magic and sci-fi"], shift: [0, 5], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    halo(g, 0, 0, 36, A, 0.26);
    const tall = key(t, [0.08, 0.2], [0.26, 1.08, "out"], [0.34, 0.96], [0.42, 1]);
    if (t > 0.08) pressed(p, 0, FOOT + 2, 1, tall, (s) => tower(s, FOOT + 2, { wave: t * 10 }));
    hill(p, key(t, [0, 0.4], [0.14, 1, "out"]));
    dust(p, 0, FOOT + 5, t - 0.1, { wide: 22, r: 4, long: 0.35 });
  },
  stay({ p, g, t, k }) {
    const [SHAKE, UP, LAND] = [0.9, 1.45, 3.1];
    const e = t - UP;
    halo(g, 0, 0, 36, t > UP - 0.1 && t < LAND ? B : A, 0.28);
    // Up it goes until it is a star, and it comes down again behind its own smoke.
    const y = FOOT + 2 + (t < UP ? 0 : e < 0.3 ? key(e, [0, 0], [0.3, -9, "in"]) : ring(t - LAND, 2.4, 26, 0.35));
    const x = t > SHAKE && t < UP + 0.2 ? (k % 2 ? 1 : -1) : 0;
    const fins = key(t, [SHAKE + 0.1, 0], [SHAKE + 0.25, 1, "back"], [LAND + 0.1, 1], [LAND + 0.25, 0]);
    const isUp = t > UP && t < LAND;
    const isAway = e >= 0.3 && t < LAND;
    if (isUp && !isAway) fire(p, y, 10 + e * 40, k, x);
    if (!isAway) pressed(p, 0, y, isUp ? 1 - e * 0.5 : 1, t >= LAND && t < LAND + 0.05 ? 0.88 : 1, (s) => tower(s, y, { fins, x, wave: (t / LONG) * TAU * 5 }));
    // So quick that only its light is seen, up as well as down.
    if (isAway && e < 0.4) { p.beam(0, FOOT - 6, 0, -40, e < 0.35 ? 11 : 5, B[5]); p.beam(0, 0, 0, -40, e < 0.35 ? 6 : 3, N[7]); }
    if (e >= 0.4 && e < 0.6) wink(p, 0, -36, [3, 8, 5, 2][Math.min(3, Math.floor((e - 0.4) / 0.05))], N[7], B[6]);
    if (t > LAND - 0.45 && t < LAND - 0.1) wink(p, 0, -36, t < LAND - 0.3 ? 2 : 5, N[7], B[6]);
    if (t >= LAND - 0.1 && t < LAND) { p.beam(0, -38, 0, t < LAND - 0.05 ? -6 : FOOT, 9, B[5]); p.beam(0, -20, 0, t < LAND - 0.05 ? -6 : FOOT, 5, N[7]); }
    hill(p, 1, t < SHAKE + 0.2 ? 0 : key(t, [SHAKE + 0.2, 0.2], [UP, 1], [LAND, 1], [LAND + 0.3, 0]));
    if (t > SHAKE) bits(p, 0, FOOT + 4, (t - SHAKE) % 0.3, [[-50, -60, 2, 5], [44, -70, 2, 4], [18, -50, 2, 6]], t < UP ? N : [0, 0, 0, 0, 0, 0, 0, 0], { long: t < UP ? 0.25 : 0 });
    for (let q = 0; q < 8; q += 1) { const way = q % 2 ? 1 : -1; const v = clamp((t - UP + 0.25 - q * 0.05) / 1.3); puff(p, way * (6 + v * 26 + q * 1.5), FOOT + 5 - v * 7 * hash(q), 8, v, N, 5); }
    if (t > LAND - 0.35) { dust(p, 0, FOOT + 5, t - LAND + 0.25, { wide: 28, r: 6, long: 0.6 }); }
    if (e > 0.5 && e < 1.1) smoke(p, 0, 12, (e - 0.5) / 0.6, { many: 5, wide: 12, rise: 30, r: 5, seed: 4 });
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pressed(p, 0, FOOT + 2, [1.06, 0.96, 0.7][k], [0.92, 0.7, 0.3][k], (s) => tower(s, FOOT + 2)); hill(p, [1, 0.8, 0.4][k]); }
    dust(p, 0, FOOT + 6, k * 0.05 - 0.05, { wide: 22, r: 5, long: 0.3 });
    gone(p, 0, 14, 0, -38, k - 3, B);
  },
};
