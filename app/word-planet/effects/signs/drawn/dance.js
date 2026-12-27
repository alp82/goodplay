import { A, at, B, dust, form, gone, halo, hash, key, N, pressed, puff, rays, shine, TAU, wink } from "./_lib.js";

// The ball turns, and everybody dances. Then it can't stand it any longer, puts on its glasses, and shows them how.
const R = 19;
const [X, Y, FLOOR] = [0, 4, 34];
const ROWS = 9;
function disco(p, x, y, turn, r = R) {
  p.circle(x, y, r + 1, A[0]);
  p.circle(x, y, r, (d, a) => {
    const [nx, ny] = [Math.cos(a) * d, Math.sin(a) * d];
    const wide = Math.sqrt(Math.max(0.0001, 1 - ny * ny));
    const lon = Math.asin(Math.max(-1, Math.min(1, nx / wide))) + turn;
    const row = Math.floor(((Math.asin(ny) / Math.PI) + 0.5) * ROWS);
    const v = (((Math.asin(ny) / Math.PI) + 0.5) * ROWS) % 1;
    const many = Math.max(4, Math.round(16 * Math.sin(((row + 0.5) / ROWS) * Math.PI)));
    const c = (lon / TAU + 4) * many;
    if (v < 0.16 || (c % 1) < 0.14) return A[1];
    const l = -nx * 0.6 - ny * 0.7;
    const own = hash(row, Math.floor(c) % many);
    const tone = Math.max(1, Math.min(7, Math.round(3.4 + l * 3 + (own - 0.5) * 3)));
    return own > 0.86 && l > -0.2 ? N[7] : (own > 0.45 && own < 0.72 ? B : A)[tone];
  });
}
/** Two glasses with a bridge, and a mouth below them. */
function face(p, x, y) {
  for (const way of [-1, 1]) {
    p.poly([[x + way * 1, y - 7], [x + way * 14, y - 8], [x + way * 12, y + 1], [x + way * 4, y + 2]], N[0]);
    p.line(x + way * 4, y - 5, x + way * 7, y - 5, N[6]);
  }
  p.rect(x - 2, y - 7, 5, 2, N[0]);
  p.line(x - 4, y + 7, x, y + 9, N[0]); p.line(x, y + 9, x + 5, y + 6, N[0]); p.line(x - 4, y + 8, x, y + 10, N[0]); p.line(x, y + 10, x + 5, y + 7, N[0]);
}
/** An arm or a leg in two pieces, with what it ends in. */
function limb(p, list, C) {
  for (let k = 1; k < list.length; k += 1) p.beam(...list[k - 1], ...list[k], 4.4, N[0]);
  for (let k = 1; k < list.length; k += 1) p.beam(...list[k - 1], ...list[k], 2.4, C);
}
const glove = (p, x, y) => { p.circle(x, y, 4, N[0]); p.circle(x, y, 3, N[7]); p.rect(Math.round(x), Math.round(y) + 1, 2, 1, N[4]); };
const shoe = (p, x, y, way) => form(p, (s, c) => { s.rect(x - 3, y - 4, 6, 4, c); s.rect(way > 0 ? x : x - 7, y - 2, 7, 3, c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
/** One of its two moves: up with one hand, down with the other. */
function dancer(p, x, way, down) {
  const y = Y - 5 + down;
  const lean = way * 0.12;
  for (const leg of [-1, 1]) {
    const bent = leg === way;
    const foot = [x + leg * (bent ? 15 : 9), FLOOR - (bent ? 0 : 0)];
    limb(p, [[x + leg * 7, y + R - 4], [x + leg * (bent ? 16 : 9), y + R + 3], foot], B[5]);
    shoe(p, foot[0], foot[1], leg);
  }
  const [up, low] = [[x + way * 35, y - 27], [x - way * 31, y + 17]];
  limb(p, [[x + way * 17, y - 5], [x + way * 27, y - 9], up], A[5]);
  limb(p, [[x - way * 17, y], [x - way * 28, y + 4], low], A[5]);
  glove(p, ...up); glove(p, ...low);
  if (way > 0) p.beam(up[0], up[1] - 2, up[0] + 2, up[1] - 7, 2, N[7]); else p.beam(up[0], up[1] - 2, up[0] - 2, up[1] - 7, 2, N[7]);
  at(p, x, y, lean, (s) => { disco(s, 0, 0, 0.4); face(s, 0, 0); });
}
/** Its beams, which wander. */
function lights(g, t) {
  for (const [n, a] of [0.5, 2.35, 3.75, 5.6].entries()) {
    const b = a + Math.sin(t * TAU + n * 1.7) * 0.16;
    const far = 31;
    const edge = (turn, r, sx = 1) => [X + Math.cos(b + turn) * r * sx, Y + Math.sin(b + turn) * r];
    shine(g, [edge(-0.06, R), edge(-0.2, far, 1.25), edge(0.2, far, 1.25), edge(0.06, R)], n % 2 ? A : B, 0.42);
  }
}
const cord = (p, y, top = -34) => { p.rect(X, top, 1, Math.max(0, y - R - top - 2), N[5]); form(p, (s, c) => s.rect(X - 4, y - R - 4, 9, 5, c), N, { base: 4, hi: 6, lo: 2, soft: false }); };
const LONG = 3.2;
export const sign = {
  area: "action", groups: ["Rhythm"], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    // It drops on its cord, bounces, and the light goes on.
    halo(g, 0, 0, 36, A, t > 0.3 ? 0.34 : 0.2);
    const y = key(t, [0, Y - 17], [0.18, Y + 6, "in"], [0.3, Y - 3], [0.4, Y]);
    if (t > 0.32) lights(g, 0);
    cord(p, y); disco(p, X, y, t * 5 - 2.75);
    if (t >= 0.3 && t < 0.45) wink(p, X - 9, Y - 10, [9, 6, 3][Math.round((t - 0.3) * 20)], N[7], B[6]);
  },
  stay({ p, g, t }) {
    const [DROP, UP] = [0.9, 2.65];
    halo(g, 0, 0, 36, A, 0.32);
    if (t >= DROP && t < UP) {
      const e = t - DROP;
      if (e < 0.15) {
        // Off its cord, and down on its own feet.
        p.rect(X, -34, 1, 9, N[5]);
        const y = Y + [0, 5, 9][Math.floor(e / 0.05)];
        disco(p, X, y, 0.4); face(p, X, y);
        for (const leg of [-1, 1]) shoe(p, X + leg * 8, FLOOR, leg);
        return;
      }
      const beat = Math.floor((e - 0.15) / 0.2);
      const v = ((e - 0.15) % 0.2) / 0.2;
      const way = beat % 2 ? -1 : 1;
      dancer(p, way * 2, way, v < 0.5 ? 2 : 0);
      if (beat === 0) dust(p, 0, FLOOR, e - 0.15, { wide: 24, r: 4, long: 0.2 });
      for (const [n, x, y] of [[0, -40, -22], [1, -42, 8], [2, 41, 4], [3, 26, -34]]) if ((beat + n) % 2) p.rect(x, y, 3, 2, (n % 2 ? A : B)[6]);
      return;
    }
    // Pulled up again, as if nothing had been.
    const back = t >= UP;
    const e = back ? t - UP : t;
    const v = (e % 0.45) / 0.45;
    const y = Y + (back ? key(e, [0, 9], [0.12, -4, "out"], [0.25, 0]) : 0) + Math.round(-Math.abs(Math.sin(v * Math.PI)) * 2);
    lights(g, t / LONG);
    cord(p, y); disco(p, X, y, ((back ? t - LONG : t) / (DROP + LONG - UP)) * TAU);
    if (!back && t > DROP - 0.3) face(p, X, y - key(t, [DROP - 0.3, 12], [DROP - 0.15, 0, "in"]));
    const beat = Math.floor(t / 0.225);
    for (const [n, x, yy] of [[0, -34, -14], [1, -30, 20], [2, 31, -18], [3, 34, 14], [4, -22, 32], [5, 22, 31]]) if ((beat + n) % 3) p.rect(x + (beat % 2) * 2, yy, 3, 2, (n % 2 ? A : B)[6]);
    if (v < 0.4) wink(p, X - 10 + (beat % 2) * 16, y - 10, v < 0.2 ? 5 : 2, N[7], B[6]);
    if (back && e < 0.1) rays(p, X, Y, R + 3, R + 9, 12, A);
  },
  go({ p, g, k }) {
    // The cord is pulled up.
    halo(g, 0, 0, [36, 34, 26, 0, 0, 0, 0][k], A, 0.3);
    if (k < 4) { const y = Y + [3, -2, -15, -30][k]; if (k < 3) pressed(p, X, y, [1.05, 0.96, 0.8][k], [0.95, 1.06, 0.9][k], (s) => { cord(s, y); disco(s, X, y, k, R - k); }); else p.beam(0, -22, 0, -12, 4, A[5]); }
    if (k > 2) wink(p, 0, -18, [4, 8, 5, 2][k - 3], N[7], A[6]);
    if (k > 1 && k < 6) for (const [x, y] of [[-16, 6], [14, 10], [-4, 22]]) puff(p, x, y + k * 2, 3, 0.3 + k * 0.1, B, 5);
    if (k === 6) gone(p, 0, 0, 0, 0, 4);
  },
};
