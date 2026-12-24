import { A, at, B, dust, form, gone, halo, hash, key, M, N, pressed, ring, rush, seg, wink } from "./_lib.js";

// Bricks fall and snap into a house, exactly by plan. One piece is left over. It always is.
const FLOOR = 35;
const U = 7; // one stud wide
const H = 9; // one brick high
/** One brick with its studs, its lower left corner at (x, y). */
function brick(p, x, y, n, C, tone = 4) {
  const w = n * U;
  for (let q = 0; q < n; q += 1) { p.rect(x + q * U + 1, y - H - 3, U - 2, 3, C[tone]); p.rect(x + q * U + 1, y - H - 3, U - 2, 1, C[Math.min(7, tone + 2)]); p.rect(x + q * U + U - 2, y - H - 2, 1, 2, C[tone - 2]); }
  p.rect(x, y - H, w, H, C[tone]);
  p.rect(x, y - H, w, 1, C[Math.min(7, tone + 2)]); p.rect(x, y - H, 1, H, C[Math.min(7, tone + 1)]);
  p.rect(x, y - 1, w, 1, C[tone - 2]); p.rect(x + w - 1, y - H, 1, H, C[tone - 2]);
}
// The plan, from below: column, row, how wide, color. Three walls with a door and a window, and a roof in steps.
const PLAN = [[-4, 0, 2, 0], [1, 0, 3, 0], [-4, 1, 2, 1], [1, 1, 1, 1], [3, 1, 1, 1], [-4, 2, 4, 0], [0, 2, 4, 1], [-3, 3, 3, 2], [0, 3, 3, 2], [-2, 4, 4, 2]];
const COLOR = [A, N, B];
const TONE = [4, 6, 4];
const X = -2;
const place = (c, r) => [X + c * U, FLOOR - 2 - r * H];
function ground(p) { form(p, (s, c) => s.rect(-38, FLOOR - 2, 76, 5, c), B, { base: 3, hi: 5, lo: 1, soft: false }); for (let q = 0; q < 10; q += 1) p.rect(-36 + q * U + 1, FLOOR - 4, 5, 2, B[q % 2 ? 4 : 5]); }
function inside(p) { const [x, y] = place(-2, 0); p.rect(x, y - 2 * H, 3 * U, 2 * H, B[1]); }
/** What stands of it. `drop(k)` is how high above its place each brick still is; null: not there yet. */
function house(p, drop, isDone = false) {
  if (drop(0) !== null) inside(p);
  if (isDone) { const [x, y] = place(-2, 0); p.rect(x + 1, y - 2 * H + 3, 2 * U + 4, 2 * H - 3, M[3]); p.rect(x + 13, y - 8, 2, 2, N[7]); }
  for (const [k, [c, r, n, color]] of PLAN.entries()) { const d = drop(k); if (d === null) continue; const [x, y] = place(c, r); brick(p, x, Math.round(y - d), n, COLOR[color], TONE[color]); }
}
/** The piece that belongs nowhere, with a face of its own. */
function rest(p, x, y, { a = 0, look = 0, shut = false, up = 0 } = {}) {
  at(p, x, y, a, (s) => { brick(s, -U, H / 2, 2, M, 5); if (shut) { s.rect(-4, 0, 3, 1, N[0]); s.rect(2, 0, 3, 1, N[0]); return; } for (const q of [-4, 2]) { s.rect(q, -2, 3, 4, N[7]); s.rect(q + 1 + look, -1 + up, 1, 2, N[0]); } });
}
export const sign = {
  area: "building", groups: ["Building games"], shift: [0, 1], long: { come: 0.7, stay: 2.8, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // All bricks at once, row after row, each with a click.
    halo(g, 0, 0, 34, A, 0.26);
    pressed(p, 0, FLOOR, key(t, [0, 0.2], [0.1, 1, "out"]), 1, ground);
    house(p, (k) => { const from = 0.02 + PLAN[k][1] * 0.09 + (k % 2) * 0.03; return t < from ? null : key(t, [from, 26 - PLAN[k][1] * 5], [from + 0.13, 0, "in"], [from + 0.16, 1], [from + 0.2, 0]); }, t > 0.6);
    dust(p, X, FLOOR - 2, t - 0.15, { wide: 34, r: 3, long: 0.25 });
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 0, 34, A, 0.26);
    ground(p);
    const HOP = 1.15;
    const POP = 1.62;
    const beat = Math.floor(k / 2);
    // The left over piece falls beside it, looks at the house, takes a run, and jumps onto the roof. The house does not want it.
    const land = t - 0.4;
    const squeeze = t >= HOP + 0.28 && t < POP ? 2 : 0;
    const spit = t - POP;
    house(p, (q) => {
      const r = PLAN[q][1];
      return -(squeeze && r > 2 ? 1 : 0) + (spit >= 0 && spit < 0.25 ? Math.max(0, ring(spit, 3, 20, 0.25)) * (r / 2) : 0) + (t < 0.12 && r > 3 ? Math.round(ring(t, 2, 26, 0.12)) : 0);
    }, true);
    const roof = place(0, 4)[1] - H - 5;
    if (t < 0.12) { wink(p, 24, -8, t < 0.06 ? 5 : 3, N[7], M[6]); }
    if (t >= 0.1 && t < 0.4) return rest(p, 32, key(t, [0.1, -32], [0.4, FLOOR - 7, "in"]), { a: (t - 0.4) * 9, look: -1 });
    if (t < 0.4) return;
    dust(p, 32, FLOOR - 3, land, { wide: 10, r: 3, long: 0.25, many: 2 });
    if (t < HOP) {
      const back = key(t, [0.95, 0], [1.1, 3]);
      return rest(p, 32 + back, FLOOR - 7 - Math.max(0, Math.round(ring(land, 3, 22, 0.25))), { a: back * 0.06, look: t > 0.6 && t < 0.75 ? 1 : -1, shut: (t > 0.75 && t < 0.83) || (t > 1 && t < HOP) });
    }
    if (t < HOP + 0.28) { const u = seg(t, HOP, HOP + 0.28); return rest(p, 35 + (X - 35) * u, FLOOR - 7 + (roof - FLOOR + 7) * u - Math.sin(u * Math.PI) * 14 * (1 - u * 0.4), { a: -u * 6.28, look: -1 }); }
    if (t < POP) return rest(p, X + (t > POP - 0.18 ? (beat % 2 ? 1 : -1) : 0), roof + 1, { up: 1, look: 0, shut: t < POP - 0.24 });
    // Off it goes in a high bow, over to where it lay before. By the time it lands another one could fall.
    if (spit < 0.55) { const u = spit / 0.55; const s = 1 - u * 0.5; pressed(p, X + 44 * u, roof - 30 * u + 62 * u * u, s, s, (d) => rest(d, X + 44 * u, roof - 30 * u + 62 * u * u, { a: u * 9, look: 1 })); }
    if (spit < 0.1) for (const w of [-1, 0, 1]) p.line(X + w * 9, roof + 3, X + w * 13, roof - 4 - (w ? 0 : 3), N[7]);
    const q = t - 2.3;
    if (q > 0 && q < 0.12) wink(p, place(-2, 0)[0] + 14, FLOOR - 12, 3, N[7], A[6]);
  },
  go({ p, g, k }) {
    // Thrown back into the box: everything jumps apart, and the box is shut.
    halo(g, 0, 0, [34, 30, 0, 0, 0, 0, 0][k], A, 0.25);
    if (k < 1) ground(p);
    if (k < 5) for (const [q, [c, r, n, color]] of PLAN.entries()) { if (k > 1 && q % 2) continue; const [x, y] = place(c, r); const v = k / 20; const s = [1, 0.95, 0.7, 0.5, 0.25][k]; const [bx, by] = [x + (x + n * 3) * v * 4, y - 60 * v - (r * 26) * v + 420 * v * v * (0.6 + hash(q))]; pressed(p, bx + 7, by - 4, s, s, (d) => brick(d, Math.round(bx), Math.round(Math.min(by, FLOOR)), Math.min(n, 3), COLOR[color], TONE[color])); }
    gone(p, 0, 4, 24, -32, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 5; ground(p); house(p, (q) => (PLAN[q][1] > 2 ? 2 + ((k + q) % 2) : 0), true); rest(p, 33, 2 + (k % 2) * 2, { a: -0.3, look: -1 }); p.tx += 5;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
