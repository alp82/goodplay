import { A, at, B, dust, form, gone, halo, key, M, N, pressed, rays, ring, rush, wink } from "./_lib.js";

// A map folds itself open, and up stand a mountain, a palm and a tower. The pin wants to go to the tower. It is not a good shot.
const Y = 14;
const FOLDS = [-37, -13, 13, 37];
/** Three panels, one bent up, one down. `open` 1 is flat. */
function map(p, open = 1) {
  const at0 = (x) => x * (0.12 + 0.88 * open);
  const top = [-7, -13, -7, -13];
  for (let q = 0; q < 3; q += 1) {
    const [x0, x1] = [at0(FOLDS[q]), at0(FOLDS[q + 1])];
    const [y0, y1] = [Y + top[q], Y + top[q + 1]];
    form(p, (s, c) => s.poly([[x0, y0], [x1, y1], [x1 + 0.5, y1 + 30], [x0, y0 + 30]], c), N, { base: q === 1 ? 5 : 7, hi: 7, lo: 3, soft: false });
    if (open < 0.9) continue;
    const dy = (x) => y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    const land = (pts, C, tone) => p.poly(pts.map(([x, y]) => [x, y + dy(x) + 1]), C[tone - (q === 1 ? 1 : 0)]);
    if (q === 0) land([[-35, 6], [-27, 3], [-16, 6], [-14, 16], [-20, 25], [-31, 23], [-35, 16]], A, 5);
    if (q === 1) { land([[-12, 8], [-4, 12], [2, 20], [12, 22], [12, 27], [-12, 27]], B, 5); land([[1, 6], [9, 5], [11, 12], [4, 14]], A, 5); }
    if (q === 2) land([[15, 6], [30, 3], [35, 10], [34, 22], [22, 26], [15, 20]], A, 5);
  }
  if (open > 0.9) for (const [x, y] of [[-20, 31], [-14, 34], [-8, 35], [-2, 33], [4, 30], [10, 29], [16, 31], [21, 29]]) p.rect(x, y, 3, 2, B[2]);
}
const mountain = (p, x, y) => { form(p, (s, c) => s.poly([[x - 13, y], [x - 4, y - 19], [x - 1, y - 16], [x + 3, y - 23], [x + 14, y]], c), M, { base: 3, hi: 5, lo: 1 }); p.poly([[x - 1, y - 16], [x + 3, y - 23], [x + 7, y - 14], [x + 4, y - 15], [x + 2, y - 12]], N[7]); p.poly([[x + 3, y - 23], [x + 13, y - 1], [x + 5, y - 1]], M[2]); p.poly([[x + 3, y - 23], [x + 7, y - 14], [x + 4, y - 15]], N[5]); };
function palm(p, x, y, bend = 0) {
  for (let q = 0; q < 16; q += 1) { const u = q / 16; p.rect(Math.round(x - 1 + Math.sin(u * 1.5) * 3 + bend * u * u * 14), Math.round(y - q * (1 - Math.abs(bend) * 0.25)), 3, 1, M[q % 3 ? 4 : 2]); }
  const [tx, ty] = [x + 3 + bend * 14, y - 16 + Math.abs(bend) * 5];
  for (const [a, l] of [[-2.9, 10], [-2.3, 9], [-0.8, 9], [-0.2, 11], [0.5, 8], [2.7, 8]]) form(p, (s, c) => s.poly([[tx, ty - 1], [tx + Math.cos(a) * l * 0.5, ty + Math.sin(a) * l * 0.6 - 3], [tx + Math.cos(a) * l, ty + Math.sin(a) * l * 0.5 + 2], [tx + Math.cos(a) * l * 0.5, ty + Math.sin(a) * l * 0.6]], c), A, { base: 4, hi: 6, lo: 3, soft: false });
  p.rect(tx - 1, ty, 2, 2, M[1]);
}
function tower(p, x, y) {
  form(p, (s, c) => s.rect(x - 5, y - 20, 11, 21, c), N, { base: 5, hi: 7, lo: 3 });
  form(p, (s, c) => { s.rect(x - 7, y - 24, 15, 5, c); for (const q of [-7, -2, 3, 6]) s.rect(x + q, y - 27, 2, 4, c); }, N, { base: 6, hi: 7, lo: 3, soft: false });
  p.rect(x, y - 16, 2, 5, B[1]); p.rect(x - 1, y - 6, 4, 7, B[1]);
  p.rect(x, y - 36, 1, 10, N[6]); p.poly([[x + 1, y - 36], [x + 9, y - 33], [x + 1, y - 30]], B[5]);
}
/** Its point is at (x, y). */
function pin(p, x, y, a = 0, s = 1) {
  at(p, x, y, a, (q) => pressed(q, 0, 0, 2 - s, s, (d) => {
    form(d, (r, c) => { r.circle(0, -17, 8, c); r.poly([[-7, -13], [7, -13], [0, 0]], c); }, B, { base: 4, hi: 7, lo: 2 });
    d.circle(0, -17, 3.4, N[7]); d.circle(0, -17, 1.4, B[1]);
  }));
}
const SPOTS = [[-25, 18], [-1, 17], [25, 18]];
const up = (t, from) => key(t, [from, 0], [from + 0.1, 1.2, "out"], [from + 0.16, 0.92], [from + 0.2, 1]);
const stands = (p, k, s, bend) => { if (s > 0) pressed(p, SPOTS[k][0], SPOTS[k][1], 2 - s > 1.5 ? 1 : 2 - s, s, (d) => [mountain, palm, tower][k](d, ...SPOTS[k], bend)); };
export const sign = {
  area: "world", groups: ["Places"], shift: [0, 3], long: { come: 0.65, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // Unfolded in two goes, and what is on it stands up.
    halo(g, 0, 0, 36, A, 0.28);
    map(p, key(t, [0, 0], [0.14, 0.62, "out"], [0.2, 0.62], [0.3, 1, "out"]));
    for (const q of [0, 1, 2]) stands(p, q, up(t, 0.3 + q * 0.06));
    if (t > 0.5) pin(p, 5, key(t, [0.5, -22], [0.6, -14, "out"]));
  },
  stay({ p, g, t }) {
    const MISS = 1;
    const HIT = 1.95;
    halo(g, 0, 0, 36, A, 0.28);
    map(p);
    const e = t - MISS;
    const bend = key(t, [MISS, 0], [MISS + 0.14, 0.95, "out"], [MISS + 0.4, 1.05], [MISS + 0.46, -0.6, "in"], [MISS + 0.6, 0.2], [MISS + 0.75, 0]);
    stands(p, 0, 1); stands(p, 2, t >= HIT ? 1 - Math.max(0, ring(t - HIT, 0.16, 22, 0.35)) : 1);
    // It aims long and carefully, at the tower.
    const aim = [5, -16];
    const sway = t < 0.7 ? Math.round(Math.sin(t * 9) * 2) : 0;
    if (e < 0) { stands(p, 1, 1, 0); pin(p, aim[0] + sway + key(t, [0.75, 0], [0.9, 3, "out"], [MISS, -3, "in"]), key(t, [0.7, aim[1]], [0.88, aim[1] - 6, "out"], [MISS, 0, "in3"]), sway * 0.05); if (t < 0.7) for (let q = 0; q < 4; q += 1) p.rect(11 + q * 4, -16 + q * q * 0.6, 2, 2, N[7]); return; }
    palm(p, ...SPOTS[1], bend);
    if (e < 0.44) pin(p, 2 + bend * 14, 1 + Math.abs(bend) * 7, bend * 0.9, e < 0.05 ? 0.75 : 1);
    else if (t < 2.62) {
      const x = key(t, [MISS + 0.44, 12], [HIT, 25.5, "line"]);
      const y = key(t, [MISS + 0.44, 4], [MISS + 0.7, -24, "out"], [HIT, SPOTS[2][1] - 23, "in"]);
      const v = t - HIT;
      if (v < 0) pin(p, x - Math.sin(((t - MISS - 0.44) / 0.51) * Math.PI) * 26, y, (t - MISS) * -13.2, 1);
      else pin(p, 25, y - 3, ring(v, 0.3, 28, 0.4), v < 0.05 ? 0.7 : 1);
      if (v >= 0 && v < 0.12) rays(p, 25, -7, 6, v < 0.05 ? 13 : 16, 9, N, { turn: 0.3 });
    } else pin(p, key(t, [2.62, 25], [2.9, 5]), key(t, [2.62, -8], [2.75, -20, "out"], [2.9, -16]), 0);
    if (e < 0.1) rays(p, 2, 2, 8, e < 0.05 ? 14 : 17, 7, N, { turn: 0.5 });
    if (t > HIT + 0.2 && t < HIT + 0.35) wink(p, 32, -32, 4, N[7], B[6]);
  },
  go({ p, g, k }) {
    // Everything lies down, the map folds up, and somebody puts it away.
    halo(g, 0, 0, [36, 34, 24, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { map(p, [1, 0.6, 0.14][k]); if (k === 0) for (const q of [0, 1, 2]) stands(p, q, 0.45); pin(p, 5, [-18, -22, -14][k]); return; }
    dust(p, 0, Y + 14, (k - 3) * 0.08, { wide: 12, r: 3, long: 0.25, many: 2 });
    gone(p, 0, Y, 34, -20, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; map(p); stands(p, 0, 1); stands(p, 1, 1, 0.4); stands(p, 2, 1); pin(p, -4, -16 + (k % 2) * 2, -0.5); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
