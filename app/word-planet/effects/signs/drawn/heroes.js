import { A, at, B, dust, form, gone, halo, key, N, pressed, rays, streak, TAU, turned, wink } from "./_lib.js";

// A hero in a cape, hands on hips. They turn around, and have a mustache, and other plans.
const GROUND = 34;
function cape(p, isBad, wind) {
  const C = isBad ? A : B;
  const s1 = Math.round(Math.sin(wind) * 2);
  const s2 = Math.round(Math.sin(wind + 1.4) * 3);
  form(p, (s, c) => s.poly([[-9, -10], [9, -10], [22 + s1, 24 + s2], [13, 21 - s1], [5, 26 + s1], [-4, 21], [-13, 26 - s2], [-23 + s2, 22 + s1]], c), C, { base: isBad ? 2 : 4, hi: isBad ? 4 : 6, lo: 1 });
}
function head(p, isBad, { shut = false, laugh = 0 } = {}) {
  form(p, (s, c) => { s.ellipse(0, -21, 11, 12, c); }, N, { base: 6, hi: 7, lo: 4 });
  if (isBad) {
    // A tall hat, one glass, and what a villain has below the nose.
    form(p, (s, c) => { s.rect(-14, -31, 28, 4, c); s.rect(-9, -45, 18, 15, c); }, N, { base: 2, hi: 4, lo: 0, soft: false });
    p.rect(-9, -34, 18, 3, B[5]);
    p.line(-8, -26, -2, -23, N[0]); p.line(8, -26, 2, -23, N[0]); p.line(-8, -25, -2, -22, N[0]); p.line(8, -25, 2, -22, N[0]);
    p.rect(-6, -21, 3, 3, N[0]); p.ring(5, -20, 4, 1.2, B[5]); p.rect(4, -21, 3, 3, N[0]); p.line(9, -19, 12, -10, B[5]);
    for (const way of [-1, 1]) { p.beam(0, -14, way * 7, -13, 3, N[0]); p.line(way * 7, -13, way * 12, -17, N[0]); p.line(way * 7, -14, way * 12, -18, N[0]); }
    if (laugh) { p.rect(-4, -11, 8, 3 + laugh, N[0]); p.rect(-3, -11, 6, 1, N[7]); }
    return;
  }
  // Hair with a curl, a mask, and a smile.
  form(p, (s, c) => { s.poly([[-12, -22], [-12, -31], [-4, -36], [8, -35], [12, -28], [12, -22], [8, -28], [-6, -28]], c); }, A, { base: 2, hi: 4, lo: 1 });
  p.beam(-2, -29, 1, -25, 2, A[2]);
  p.poly([[-12, -25], [12, -25], [11, -18], [4, -17], [0, -20], [-4, -17], [-11, -18]], B[4]); p.rect(-11, -25, 22, 1, B[6]);
  for (const way of [-1, 1]) if (shut) p.rect(way * 5 - 2, -21, 4, 1, N[0]); else { p.ellipse(way * 5, -21, 2.6, 2.4, N[7]); p.rect(way * 5 - 1, -22, 2, 2, N[0]); }
  p.line(-4, -14, 0, -13, N[0]); p.line(0, -13, 5, -15, N[0]); p.rect(3, -14, 1, 1, N[7]);
}
/** All of them, seen from the front. */
function figure(p, isBad, wind, how = {}) {
  cape(p, isBad, wind);
  const [C, T] = isBad ? [N, B] : [A, B];
  const base = isBad ? 2 : 4;
  for (const way of [-1, 1]) {
    form(p, (s, c) => { s.poly([[way * 1, 12], [way * 8, 12], [way * 9, 28], [way * 3, 28]], c); }, C, { base: base - 1, hi: base + 1, lo: 1, soft: false });
    form(p, (s, c) => { s.rect(way > 0 ? 2 : -11, 26, 9, 8, c); s.rect(way > 0 ? 2 : -13, 31, 11, 3, c); }, isBad ? N : T, { base: isBad ? 3 : 4, hi: isBad ? 5 : 6, lo: 1, soft: false });
  }
  form(p, (s, c) => s.poly([[-14, -9], [14, -9], [9, 14], [-9, 14]], c), C, { base, hi: base + 2, lo: 1 });
  p.rect(-9, 10, 18, 3, T[5]); p.rect(-2, 10, 5, 3, N[7]);
  if (isBad) { for (const y of [-4, 1, 6]) p.rect(-1, y, 2, 2, B[6]); form(p, (s, c) => { s.poly([[-3, -5], [-17, -18], [-15, -4]], c); s.poly([[3, -5], [17, -18], [15, -4]], c); }, A, { base: 3, hi: 5, lo: 1, soft: false }); } else { p.poly([[0, -6], [7, -2], [0, 7], [-7, -2]], N[7]); p.poly([[0, -4], [5, -1], [0, 5], [-5, -1]], B[5]); wink(p, 0, 0, 2, N[7], N[7]); }
  // Hands on hips. A villain rubs them instead.
  const rub = how.rub ?? 0;
  for (const way of [-1, 1]) {
    const hand = isBad ? [way * 3, 5 + (way > 0 ? rub : -rub)] : [way * 10, 9];
    const elbow = isBad ? [way * 15, 5] : [way * 22, 3];
    p.beam(way * 13, -6, ...elbow, 6.4, N[0]); p.beam(...elbow, ...hand, 6, N[0]);
    p.beam(way * 13, -6, ...elbow, 4.6, C[base + 1]); p.beam(...elbow, ...hand, 4, C[base]);
    p.circle(...hand, 4, N[0]); p.circle(...hand, 3, isBad ? N[7] : B[6]);
  }
  head(p, isBad, how);
}
const LONG = 3.4;
export const sign = {
  area: "story", groups: ["Hero or villain"], shift: [0, 3], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    // They land on one knee, and stand up.
    halo(g, 0, 0, 34, A, 0.26);
    if (t < 0.1) return streak(p, 6, -42, 1, t < 0.05 ? -14 : 22, 7, B, 1);
    const press = key(t, [0.15, 0.62], [0.3, 0.7], [0.42, 1.06, "out"], [0.5, 1]);
    pressed(p, 0, GROUND, t < 0.15 ? 0.8 : 2 - press > 1.2 ? 1.14 : 1, t < 0.15 ? 1.1 : press, (s) => figure(s, false, t * 14, { shut: t < 0.35 }));
    dust(p, 0, GROUND, t - 0.15, { wide: 32, r: 6, long: 0.35 });
    if (t >= 0.15 && t < 0.25) rays(p, 0, GROUND, 14, 30, 10, N, { sy: 0.3, turn: Math.PI });
  },
  stay({ p, g, t, k }) {
    const [TURN, BACK, LONG_TURN] = [1.2, 2.85, 0.3];
    const isTurning = (t >= TURN && t < TURN + LONG_TURN) || t >= BACK && t < BACK + LONG_TURN;
    const u = t < TURN ? 0 : t < BACK ? Math.min(1, (t - TURN) / LONG_TURN) : 1 - Math.min(1, (t - BACK) / LONG_TURN);
    const isBad = u >= 0.5;
    halo(g, 0, 0, 34, isBad ? B : A, 0.28);
    const wind = (t / LONG) * TAU * 4;
    const e = t - TURN - LONG_TURN;
    const laughs = isBad && !isTurning && e > 0.35 && e < 1.05;
    const hop = laughs ? -Math.abs(Math.round(Math.sin(((e - 0.35) / 0.175) * Math.PI) * 2)) : 0;
    const draw = (s) => figure(s, isBad, wind, { shut: !isBad && t > 0.7 && t < 0.78, laugh: laughs ? 1 + (Math.floor(e / 0.0875) % 2) * 2 : 0, rub: isBad && !laughs ? (k % 4 < 2 ? 1 : -1) : 0 });
    pressed(p, 0, GROUND, isTurning ? Math.max(0.12, Math.abs(turned(u))) : 1, 1, draw, { dy: hop });
    // What shines on a hero, and what on a villain.
    if (t > 0.3 && t < 0.5) wink(p, 7, -13, [3, 6, 4, 2][Math.floor((t - 0.3) / 0.05)], N[7], A[6]);
    if (isBad && e > 0.05 && e < 0.25) wink(p, 7, -21, [3, 7, 4, 2][Math.min(3, Math.floor((e - 0.05) / 0.05))], N[7], B[6]);
    if (isTurning) for (const y of [-20, -4, 14]) for (const way of [-1, 1]) p.rect(way * 24 - 5, y + way * 3, 10, 1, N[6]);
    if (t >= BACK + LONG_TURN && t < BACK + LONG_TURN + 0.1) rays(p, 0, -4, 34, 39, 12, A, { sy: 0.9 });
    dust(p, 0, GROUND, t - TURN - 0.1, { wide: 18, r: 3, long: 0.3, many: 2 });
  },
  go({ p, g, k }) {
    // Up and away, the cape last.
    halo(g, 0, 0, [34, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) at(p, 0, 0, 0, () => pressed(p, 0, GROUND, [1.12, 0.86, 0.5][k], [0.8, 1.1, 0.8][k], (s) => figure(s, false, k * 2), { dy: [0, -4, -10][k] }));
    dust(p, 0, GROUND, k * 0.05 - 0.05, { wide: 26, r: 5, long: 0.3 });
    gone(p, 0, 6, 10, -38, k - 3, B);
  },
};
