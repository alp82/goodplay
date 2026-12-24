import { A, at, B, bits, dust, form, gone, halo, hash, key, N, ring, rush, smoke, TAU, wink } from "./_lib.js";

// A house of cards on a board. The last card is a joker, it takes a deep breath, and that was the house.
const GROUND = 28;
const SUITS = [["b.b", "bbb", ".b."], [".a.", "aaa", ".a."], [".a.", "aaa", "a.a"], [".b.", "bbb", ".b."]];
/** One card around its middle. */
function card(p, x, y, a, suit, { back = false } = {}) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => d.rect(-6, -9, 12, 18, c), N, { base: 7, hi: 7, lo: 4, soft: false });
    if (back) { s.rect(-4, -7, 8, 14, A[3]); for (let q = -6; q < 6; q += 3) s.rect(-3, q, 6, 1, A[5]); return; }
    s.sprite(SUITS[suit % 4], { a: A[2], b: B[4] }, -2, -2); s.px(-4, -7, suit % 4 === 0 || suit % 4 === 3 ? B[4] : A[2]); s.px(3, 6, suit % 4 === 0 || suit % 4 === 3 ? B[4] : A[2]);
  });
}
/** One that stands in the house, seen almost from its edge: the left one of a pair shows its face, the right one its back. */
function edge(p, x, y, a, k) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => d.rect(-2, -9, 5, 19, c), k % 2 ? A : N, { base: k % 2 ? 3 : 7, hi: k % 2 ? 6 : 7, lo: k % 2 ? 1 : 4, soft: false });
    if (k % 2) for (let q = -6; q < 8; q += 4) s.rect(-1, q, 3, 2, A[5]);
    else { s.rect(-1, -6, 2, 3, B[4]); s.rect(0, 4, 2, 3, B[4]); }
  });
}
/** Where each stands: x, y, how it leans. The flat ones lie on the pairs below. */
const LEAN = 0.46;
const HOUSE = [
  [-25, 19, LEAN], [-16, 19, -LEAN], [-4.500, 19, LEAN], [4.500, 19, -LEAN], [16, 19, LEAN], [25, 19, -LEAN],
  [-11, 9.500, 0, 1], [11, 9.500, 0, 1],
  [-14.500, 0, LEAN], [-5.500, 0, -LEAN], [5.500, 0, LEAN], [14.500, 0, -LEAN],
  [0, -9.500, 0, 1],
];
function board(p) {
  form(p, (s, c) => s.poly([[-34, GROUND + 8], [-28, GROUND - 1], [28, GROUND - 1], [34, GROUND + 8], [34, GROUND + 11], [-34, GROUND + 11]], c), A, { base: 3, hi: 6, lo: 1 });
  for (let r = 0; r < 3; r += 1) for (let q = 0; q < 8; q += 1) if ((r + q) % 2) { const w0 = 27 + r * 2; const w1 = 29 + r * 2; const y = GROUND + r * 3; p.poly([[-w0 + (q * w0) / 4, y], [-w0 + ((q + 1) * w0) / 4, y], [-w1 + ((q + 1) * w1) / 4, y + 3], [-w1 + (q * w1) / 4, y + 3]], N[7]); }
}
function flat(p, x, y, a = 0, C = B) { at(p, x, y, a, (s) => form(s, (d, c) => d.rect(-11, -1, 22, 2, c), C, { base: 5, hi: 7, lo: 3, soft: false })); }
/** The joker stands on his edge, with a cap and a face. `puffed` is how much air he has. */
function joker(p, x, y, a, { puffed = 0, blows = false, grin = false } = {}) {
  at(p, x, y, a, (s) => {
    form(s, (d, c) => d.rect(-8, -11, 16, 22, c), N, { base: 7, hi: 7, lo: 4, soft: false });
    form(s, (d, c) => { d.poly([[-6, -6], [-11, -15], [-4, -11], [0, -18], [4, -11], [11, -15], [6, -6]], c); }, B, { base: 4, hi: 6, lo: 2 });
    for (const [u, v] of [[-11, -15], [0, -18], [11, -15]]) s.circle(u, v, 1.8, A[6]);
    if (puffed) for (const way of [-1, 1]) s.circle(way * 5, 3, 3 * puffed, B[5]);
    for (const way of [-1, 1]) { if (blows || grin) s.line(way * 4 - 1, -3, way * 4 + 1, -3, N[0]); else s.rect(way * 4 - 1, -4, 2, 3, N[0]); }
    if (blows) s.circle(0, 4, 2.4, N[0]); else if (puffed) s.rect(-1, 4, 2, 1, N[0]); else s.arc(0, 1, 5, 2, 0.3, 2.84, N[0]);
  });
}
const TOP = [0, -21];
/** All of it: `up` is how many stand, `fall` the time since it was blown down. */
function house(p, up, fall = -1) {
  for (const [k, [x, y, a, isFlat]] of HOUSE.entries()) {
    if (k >= up) continue;
    if (fall < 0) { const j = Math.min(1, up - k); const dy = (1 - j) * -8; if (isFlat) flat(p, x, y + dy); else edge(p, x, y + dy, a, k); continue; }
    // Each has its own way down, the upper ones the longest.
    const e = Math.max(0, fall - (k < 6 ? 0.1 : k < 8 ? 0.06 : 0));
    const way = x === 0 ? 0.3 : Math.sign(x);
    const end = GROUND + 2 + hash(k, 2) * 7;
    const fy = y - 26 * e + 210 * e * e;
    const isDown = fy >= end;
    const u = isDown ? 1 : e;
    const fx = x + way * Math.min(0.34, e) * (26 + hash(k) * 30);
    if (isDown || u === 1) flat(p, Math.max(-31, Math.min(31, fx)), end, (hash(k, 5) - 0.5) * 0.3, k % 3 ? N : A);
    else if (isFlat) flat(p, fx, fy, e * way * 7);
    else card(p, fx, fy, a + e * way * (6 + hash(k, 3) * 6), k, { back: Math.floor(e * 9 + k) % 2 === 1 });
  }
}
export const sign = {
  area: "brains", groups: ["Cards and boards"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The board is dealt, and the cards run up on it.
    halo(g, 0, 0, 36, A, 0.28);
    p.ty += Math.round(key(t, [0, 6], [0.12, 0, "out"], [0.2, 0])); board(p); p.ty -= Math.round(key(t, [0, 6], [0.12, 0, "out"], [0.2, 0]));
    house(p, Math.max(0, (k - 1) * 1.7));
    if (t > 0.42) joker(p, TOP[0], key(t, [0.42, -28], [0.55, TOP[1], "in"]), key(t, [0.42, -0.6], [0.55, 0]));
  },
  stay({ p, g, t }) {
    const BLOW = 1.25;
    const e = t - BLOW;
    halo(g, 0, 0, 36, A, 0.28);
    board(p);
    if (e < 0.08) {
      const wob = t < 0.35 ? [0.04, -0.04][Math.floor(t * 10) % 2] : 0;
      house(p, 99);
      const air = key(t, [0.75, 0], [0.95, 0.6, "out"], [1.02, 0.6], [1.18, 1.2, "out"]);
      return joker(p, TOP[0], TOP[1] - air, wob, { puffed: air, blows: e >= 0 });
    }
    if (t < 2.4) {
      house(p, 99, e);
      if (e < 0.4) for (const [q, y] of [[0, -14], [1, -8], [2, -2]]) for (const way of [-1, 1]) p.rect(way * (6 + q * 5 + e * 60) - (way < 0 ? 8 : 0), y + e * 40, 8, 1, N[7]);
      dust(p, 0, GROUND + 4, e - 0.3, { wide: 32, r: 5, long: 0.4, many: 4 });
      // He hangs in the air a moment longer, sails down and is very satisfied.
      const y = key(e, [0.08, TOP[1]], [0.25, TOP[1] - 4], [0.6, GROUND - 9, "in"], [0.68, GROUND - 13, "out"], [0.76, GROUND - 9, "in"]);
      return joker(p, 0, y, e < 0.6 ? Math.sin(e * 14) * 0.2 : ring(e - 0.6, 0.12, 30, 0.3), { grin: e > 0.3, blows: e < 0.2 });
    }
    // Swept together and built again before anybody noticed.
    const up = (t - 2.4) * 34;
    house(p, up);
    const jy = key(t, [2.4, GROUND - 9], [2.62, -25, "out"], [2.78, TOP[1], "in"]);
    joker(p, 0, jy, key(t, [2.4, 0], [2.78, TAU]));
    if (up < 6) smoke(p, 0, GROUND, up / 6, { many: 4, wide: 40, rise: 5, r: 4 });
    if (t > 2.82 && t < 2.95) wink(p, 9, -32, t < 2.88 ? 4 : 2, N[7], B[6]);
  },
  go({ p, g, k }) {
    // The dealer's hand shoves it together: one pack, one flick.
    halo(g, 0, 0, [36, 32, 24, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { if (k < 2) board(p); for (const [q, [x, y, a, isFlat]] of HOUSE.entries()) { const u = [0.35, 0.75, 1][k]; if (!isFlat) card(p, x * (1 - u) + q * 0.3, y * (1 - u) + 8, a * (1 - u), q, { back: q % 2 === 0 }); } return joker(p, 0, [-14, -4, 6][k], 0, { grin: true }); }
    gone(p, 0, 6, 36, -18, k - 3, A); gone(p, 0, 6, -34, -22, k - 3, B);
    bits(p, 0, 0, (k - 2) * 0.05, [[-60, -60, 3, 7], [40, -90, 3, 6], [80, -20, 2, 7]], N, { long: 0.3 });
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; board(p); house(p, 99); joker(p, 0, TOP[1], (k % 2) * 0.08); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
