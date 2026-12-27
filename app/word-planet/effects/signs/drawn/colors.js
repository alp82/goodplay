import { A, B, form, gone, halo, key, M, N, pressed, puff, ring, rays, TAU, wink } from "./_lib.js";

// A chameleon before a wall. The wall changes its color, it changes too, and hardly anybody finds it. Then comes a chessboard.
const [LEFT, TOP, W, H] = [-40, -34, 80, 58];
/** What a place of the wall looks like: one color after the other, then stripes, then the board. `tone` is how light it is there. */
const WALLS = [(x, y, tone) => A[tone], (x, y, tone) => B[tone], (x, y, tone) => (Math.floor((x + y + 200) / 7) % 2 ? A : B)[tone], (x, y, tone) => ((Math.floor((x + 80) / 8) + Math.floor((y + 80) / 8)) % 2 ? N[Math.min(7, tone + 3)] : N[Math.max(0, tone - 3)])];
function wall(p, now, next, u, tall = 1) {
  const high = Math.round(H * tall);
  const top = Math.round(TOP + (H - high) / 2);
  form(p, (s, c) => s.rect(LEFT - 3, top - 3, W + 6, high + 6, c), M, { base: 3, hi: 5, lo: 1, soft: false });
  const edge = LEFT + W * u;
  p.shade(LEFT, top, LEFT + W, top + high, (x, y) => (u >= 1 || x < edge ? WALLS[next] : WALLS[now])(Math.floor(x), Math.floor(y), 3));
  if (u > 0 && u < 1) { p.rect(Math.round(edge) - 1, top, 3, high, N[7]); }
}
const branch = (p, w = 1) => form(p, (s, c) => { s.beam(-46 * w, 27, 46 * w, 24, 6, c); s.beam(26 * w, 25, 36 * w, 36, 4, c); s.beam(-30 * w, 27, -38 * w, 36, 3, c); }, M, { base: 2, hi: 5, lo: 1 });
/** The animal. `skin` says which wall it wears. `eye` is where it looks, `puffed` how much it holds its breath. */
function lizard(p, skin, { x = 0, y = 0, look = [0, 0], puffed = 0, light = 0, shut = false, mouth = 0 } = {}) {
  const own = WALLS[skin];
  const body = (s, c) => {
    s.ellipse(x - 1, y + 5, 20 + puffed * 2, 11 + puffed * 3, c);
    // Its back is a bow with small teeth.
    for (let q = -4; q < 5; q += 1) s.rect(x - 2 + q * 4, y - 7 + Math.abs(q) ** 1.6 * 0.75 - puffed * 3, 3, 4, c);
    s.ellipse(x + 21, y - 1, 11, 8, c); s.poly([[x + 12, y - 5], [x + 15, y - 17], [x + 25, y - 6]], c); s.poly([[x + 25, y - 6], [x + 34, y + 1], [x + 25, y + 6]], c);
    // The tail, rolled up.
    s.beam(x - 18, y + 7, x - 27, y + 9, 6, c); s.arc(x - 27, y + 2, 8, (v) => 5 - v * 2.4, 1.6, 7.2, c);
    for (const [fx, way] of [[-10, -1], [10, 1]]) { s.beam(x + fx, y + 11, x + fx + way * 4, y + 17, 5, c); s.rect(x + fx + way * 4 - 4, y + 17, 9, 4, c); }
  };
  const f = form(p, body, N, { base: 4, hi: 7, lo: 1 });
  // It wears the wall, with its own light and shadow.
  const tones = [...new Uint32Array(N)];
  for (let k = 0; k < p.C.length; k += 1) {
    if (!f.color[k]) continue;
    const [px, py] = [(k % p.w) - p.tx, Math.floor(k / p.w) - p.ty];
    const tone = tones.indexOf(p.C[k]);
    p.C[k] = own(px, py, Math.min(7, Math.max(1, tone + light)));
  }
  const [ex, ey] = [x + 20, y - 3];
  p.circle(ex, ey, 6.4, N[0]); p.circle(ex, ey, 5.4, own(1, 1, 6)); p.circle(ex, ey, 3.8, N[7]);
  if (shut) { p.circle(ex, ey, 4, own(1, 1, 4)); p.rect(ex - 4, ey, 8, 1, N[0]); } else p.rect(Math.round(ex - 1 + look[0]), Math.round(ey - 1 + look[1]), 3, 3, N[0]);
  p.line(x + 21, y + 4, x + 31, y + 2, N[0]);
  if (mouth > 0) { p.rect(x + 25, y + 3, 6, Math.round(mouth * 4), N[0]); p.rect(x + 26, y + 4, 4, Math.max(1, Math.round(mouth * 4) - 2), B[5]); }
}
const LONG = 4;
export const sign = {
  area: "world", groups: ["Colors"], shift: [0, 1], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    halo(g, 0, 0, 36, A, 0.24);
    wall(p, 0, 0, 0, key(t, [0, 0.1], [0.15, 1.05, "out"], [0.22, 1]));
    branch(p, key(t, [0.1, 0.4], [0.25, 1, "out"]));
    if (t > 0.2) lizard(p, 1, { y: key(t, [0.2, -26], [0.36, 3, "in"], [0.45, -1], [0.5, 0]), light: t < 0.3 ? 2 : 0, look: [1, 1] });
  },
  stay({ p, g, t }) {
    // It came in the wrong color. Each time the wall is there first, and then it looks, holds its breath, and has it.
    const steps = [{ at: -0.55, wall: 0, was: 3 }, { at: 0.75, wall: 1, was: 0 }, { at: 1.7, wall: 2, was: 1 }, { at: 2.65, wall: 3, was: 2 }, { at: LONG - 0.35, wall: 0, was: 3 }];
    const step = steps.findLast(({ at }) => t >= at);
    const e = t - step.at;
    halo(g, 0, 0, 36, step.wall === 1 ? B : A, 0.24);
    wall(p, step.was, step.wall, Math.min(1, e / 0.2));
    branch(p);
    const CHANGE = step.at < 0 ? 0.85 : 0.5;
    const isLast = step.wall === 3;
    const skin = step.at < 0 && e < CHANGE ? 1 : step.at > LONG - 1 ? 1 : e < CHANGE ? step.was : isLast ? 3 : step.wall;
    // At the board it takes all its breath, gets the stripes wrong twice, and stays a little too light.
    const tries = isLast && e < 0.95 && e >= 0.35 ? [2, 1, 0, 2][Math.floor((e - 0.35) / 0.15) % 4] : skin;
    const isHot = isLast && e > 0.35 && e < 0.95;
    const shut = e > CHANGE - 0.2 && e < CHANGE;
    lizard(p, isLast && e < 0.95 ? tries : skin, {
      look: e < 0.3 ? [-1, -2] : isLast ? [1, 0] : [1, 1], puffed: isHot ? 1 : shut ? 0.7 : 0, shut: shut && !isLast, light: e >= CHANGE && e < CHANGE + 0.06 ? 2 : 0,
      x: isHot ? Math.round(ring(((e - 0.35) % 0.15), 1.6, 50, 0.15)) : 0, mouth: isLast && e < 0.35 ? 1 : 0,
    });
    if (isHot) for (const q of [0, 1]) { const v = ((e * 3 + q / 2) % 1); p.rect(12 + q * 18, -14 - Math.round(Math.sin(v * Math.PI) * 8) + Math.round(v * 6), 2, 3, B[7]); }
    if (isLast && e > 1 && e < 1.15) wink(p, 22, -14, e < 1.05 ? 6 : 3, N[7], A[6]);
    if (isLast && e >= 0.95 && e < 1.05) rays(p, 0, 4, 30, 35, 12, A, { sy: 0.7, turn: TAU / 24 });
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.24);
    if (k < 4) pressed(p, 0, 0, [1, 0.96, 0.6, 0.2][k], [1, 0.8, 0.4, 0.08][k], (s) => { wall(s, 0, 0, 0); branch(s); if (k < 2) lizard(s, 0, { shut: true }); });
    if (k > 1 && k < 6) for (const [q, [x, y]] of [[-18, 6], [16, -8], [2, 14]].entries()) puff(p, x, y - k * 2, 6, 0.1 + k * 0.13, q % 2 ? B : A, 5);
    gone(p, 0, 0, 30, -26, k - 3, A);
  },
};
