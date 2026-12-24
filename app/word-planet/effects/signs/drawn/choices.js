import { A, B, form, gone, halo, key, M, N, pressed, ring, rush, seg, TAU, wink, at, dust } from "./_lib.js";

// Heart or skull: a coin shall decide. It lands on its edge, and rolls away.
const GROUND = 27;
const HEART = [".ww..ww.", "wwwwwwww", "wwwwwwww", "wwwwwwww", ".wwwwww.", "..wwww..", "...ww..."];
const SKULL = [".wwwwww.", "wwwwwwww", "w..ww..w", "w..ww..w", "wwwwwwww", ".wwwwww.", ".w.ww.w."];
const mark = (p, rows, x, y, c, z = 1) => { for (const [v, row] of rows.entries()) for (const [q, one] of [...row].entries()) if (one === "w") p.rect(Math.round(x + (q - 4) * z), Math.round(y + (v - 3.5) * z), z, z, c); };
/** One of the two answers: a board on a foot. `lean` bends it over, from its foot. */
function board(p, way, lean = 0, tall = 1) {
  const C = way < 0 ? A : B;
  pressed(p, way * 24, GROUND, 1, tall, (q) => at(q, way * 24, GROUND, lean, (s) => {
    form(s, (d, c) => { d.rect(-3, -8, 6, 8, c); d.rect(-8, -3, 16, 4, c); }, N, { base: 4, hi: 6, lo: 2, soft: false });
    form(s, (d, c) => { d.rect(-13, -41, 26, 34, c); d.rect(-14, -39, 28, 30, c); }, C, { base: 4, hi: 6, lo: 1 });
    s.rect(-10, -37, 20, 26, C[2]);
    mark(s, way < 0 ? HEART : SKULL, 0, -24, N[7], 2);
  }));
}
const stage = (p, w = 1) => form(p, (s, c) => { s.rect(-41 * w, GROUND, 82 * w, 5, c); s.rect(-36 * w, GROUND + 5, 72 * w, 3, c); }, N, { base: 3, hi: 6, lo: 1, soft: false });
/** The coin. `flat` squeezes it while it turns over; `a` rolls it. */
function coin(p, x, y, { flat = 1, a = 0, side = 0 } = {}) {
  pressed(p, x, y, 1, Math.max(0.16, Math.abs(flat)), (q) => at(q, x, y, a, (s) => {
    form(s, (d, c) => d.circle(0, 0, 9.5, c), M, { base: 5, hi: 7, lo: 2 });
    s.circle(0, 0, 7, side ? B[2] : A[2]);
    mark(s, side ? SKULL : HEART, 0, 0.5, N[7]);
  }));
}
const FLOOR = GROUND - 10;
const spins = (p, y, turn) => coin(p, 0, y, { flat: Math.cos(turn), side: Math.cos(turn) < 0 ? 1 : 0 });
export const sign = {
  area: "story", groups: ["Choices"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The two answers stand up, and the coin is in the air.
    halo(g, 0, 0, 34, A, 0.26);
    stage(p, key(t, [0, 0.4], [0.1, 1, "out"]));
    board(p, -1, 0, key(t, [0, 0.35], [0.14, 1.12, "out"], [0.22, 1]));
    if (k > 0) board(p, 1, 0, key(t, [0.05, 0.3], [0.2, 1.12, "out"], [0.28, 1]));
    if (k > 3) spins(p, key(t, [0.2, 14], [0.5, -30, "out"]), (t - 0.55) * 26);
  },
  stay({ p, g, t }) {
    const LAND = 0.4;
    const ROLL = 1.25;
    const EDGE = 1.95;
    const BACK = 2.65;
    halo(g, 0, 0, 34, A, 0.26);
    // Both lean in to see, are taken aback, and look after it.
    const both = key(t, [0.3, 0], [0.7, 0.1], [1.2, 0.1], [1.35, 0]);
    const after = key(t, [1.6, 0], [2, 0.16], [2.5, 0.16], [2.6, 0]);
    board(p, -1, both + after + ring(t - 2.6, 0.06, 26, 0.3));
    board(p, 1, -both + after * 0.9 - (t > 1.4 && t < 1.7 ? 0.05 : 0));
    stage(p);
    if (t < LAND) return spins(p, key(t, [0, -30], [0.08, -31], [LAND, FLOOR, "in"]), t * 26);
    const e = t - LAND;
    if (t < ROLL) {
      // On its edge. It trembles towards one, towards the other, and stands.
      const a = key(e, [0, 0], [0.15, 0.34, "out"], [0.35, -0.34], [0.52, 0.2], [0.66, 0]);
      coin(p, 0, FLOOR - (e < 0.12 ? Math.sin((e / 0.12) * Math.PI) * 5 : 0), { a });
      dust(p, 0, GROUND, e, { wide: 12, r: 3, long: 0.25, many: 2 });
      if (e > 0.62 && e < 0.76) wink(p, 7, FLOOR - 8, e < 0.68 ? 6 : 3, N[7], M[6]);
      return;
    }
    if (t < EDGE) { const u = seg(t, ROLL, EDGE); const x = 43 * u * u; return coin(p, x, FLOOR, { a: x / 9.5 }); }
    if (t < EDGE + 0.2) { const v = t - EDGE; return coin(p, 43 + v * 15, FLOOR + v * 60 + 260 * v * v, { a: 4.6 + v * 5, flat: 1 - v * 2 }); }
    // Somebody down there throws it back.
    if (t > BACK) { const u = (t - BACK) / (3 - BACK); spins(p, FLOOR - 4 - (FLOOR - 4 + 30) * (1 - (1 - u) ** 2), (t - 3) * 26); }
  },
  go({ p, g, k }) {
    // Both fold down, and the coin is off with a last flash.
    halo(g, 0, 0, [34, 30, 22, 0, 0, 0, 0][k], A, 0.25);
    if (k < 4) { stage(p, [1, 0.95, 0.6, 0.2][k]); board(p, -1, 0, [1.05, 0.7, 0.3, 0.1][k]); board(p, 1, 0, [1.05, 0.7, 0.3, 0.1][k]); }
    if (k < 3) spins(p, [-30, -34, -33][k], k * 1.2); else gone(p, 0, -28, 22, -40, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 3; board(p, -1, 0.06); board(p, 1, 0.06); stage(p, 0.94); coin(p, 0, -8, { flat: Math.cos((k / n) * TAU + 0.6), side: k > 2 ? 1 : 0 }); p.tx += 3;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
