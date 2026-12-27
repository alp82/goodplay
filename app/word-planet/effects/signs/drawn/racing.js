import { A, at, B, clamp, dust, form, gone, halo, hash, key, N, puff, ring, wink } from "./_lib.js";

// The flag waves for the winner. The winner is so quick that nobody sees who it was, and the flag has to be fetched back.
const [PX, TOP, FOOT] = [-26, -36, 36];
const [COLS, ROWS, CELL] = [7, 5, 7];
/** A pole in a stone. `bend` leans it, `spin` is what it still trembles. */
function pole(p, bend = 0, tall = 1) {
  at(p, PX, FOOT, bend, (s) => {
    form(s, (d, c) => d.rect(-2, -72 * tall, 4, 72 * tall, c), N, { base: 5, hi: 7, lo: 3, soft: false });
    if (tall > 0.9) form(s, (d, c) => d.circle(0, -73, 3.6, c), B, { base: 5, hi: 7, lo: 3 });
  });
  form(p, (s, c) => { s.poly([[PX - 11, FOOT + 5], [PX - 7, FOOT - 3], [PX + 7, FOOT - 3], [PX + 11, FOOT + 5]], c); }, N, { base: 3, hi: 5, lo: 1 });
}
/** The flag, square after square, as the wind has it. `wave` is how much it moves, `out` how much of it is unrolled, `away` how far it was torn off. */
function flag(p, t, { out = 1, wave = 1, away = 0, lift = 0 } = {}) {
  const [x0, y0] = [PX + 2 + away, TOP + 4 + lift];
  const long = COLS * CELL * out;
  const at0 = (u) => Math.sin(u * 5.2 - t * 9) * 4.2 * wave * (0.25 + 0.75 * u) + u * 2;
  for (let q = 0; q < long; q += 1) {
    const u = q / (COLS * CELL);
    const y = Math.round(y0 + at0(u));
    const slope = Math.cos(u * 5.2 - t * 9) * wave;
    for (let v = 0; v < ROWS * CELL; v += 1) {
      const isLight = (Math.floor(q / CELL) + Math.floor(v / CELL)) % 2 === 0;
      const edge = v === 0 || v === ROWS * CELL - 1;
      p.px(x0 + q, y + v, isLight ? (slope > 0.45 ? N[5] : edge ? A[5] : slope < -0.35 ? N[7] : A[7]) : slope < -0.35 ? N[2] : N[1]);
    }
  }
}
/** Whoever it was: a line of wind and light, and nothing else. */
function whoosh(p, u) {
  if (u < 0 || u > 1.25) return;
  const head = -54 + u * 118;
  for (const [n, y, w, C, long] of [[0, 14, 7, A, 52], [1, 21, 9, B, 60], [2, 28, 5, A, 44], [3, 8, 2, N, 36], [4, 33, 2, N, 40]]) {
    const [x1, x0] = [Math.min(54, head - hash(n, 2) * 6), Math.max(-53, head - long)];
    if (x1 <= x0) continue;
    p.beam(x0, y, x1, y, w * 0.45, C[4]); p.beam((x0 + x1) / 2, y, x1, y, w, C[5]); p.beam(x0 + (x1 - x0) * 0.75, y, x1, y, Math.max(1, w - 3), C[7]);
  }
}
export const sign = {
  area: "action", groups: ["Racing"], shift: [-1, 0], long: { come: 0.55, stay: 3, go: 0.35 },
  come({ p, g, t }) {
    // The pole is thrown into the ground, and the flag unrolls.
    halo(g, 0, 0, 34, A, 0.26);
    const tall = key(t, [0, 0.4], [0.12, 1, "out"]);
    pole(p, ring(t - 0.12, 0.14, 30, 0.35), tall);
    dust(p, PX, FOOT + 3, t - 0.05, { wide: 14, r: 4, long: 0.35 });
    if (t > 0.18) flag(p, t - 0.55, { out: key(t, [0.18, 0.05], [0.42, 1.04, "out"], [0.5, 1]), wave: key(t, [0.2, 2], [0.55, 1]) });
  },
  stay({ p, g, t }) {
    const [PAST, FETCH] = [1.15, 2.3];
    // It waves in whole rounds, so that it is where it began.
    const wind = (t / 3) * ((Math.PI * 2 * 4) / 9);
    halo(g, 0, 0, 34, A, 0.26);
    const e = t - PAST;
    if (e < 0) { pole(p); flag(p, wind, { wave: 1 + clamp((t - 0.95) / 0.2) }); return whoosh(p, (e + 0.1) / 0.3); }
    if (t < FETCH) {
      // It takes the flag along. What is left is a pole that can't calm down.
      pole(p, key(e, [0, 0], [0.08, 0.32, "out"], [0.2, -0.2]) * (e < 0.2 ? 1 : 0) + ring(e - 0.2, -0.2, 26, 0.75));
      if (e < 0.2) flag(p, wind * 2, { away: 10 + e * 260, lift: -e * 40, out: 1 - e * 3, wave: 1.8 });
      whoosh(p, (e + 0.1) / 0.3);
      for (let q = 0; q < 6; q += 1) puff(p, -34 + q * 15, 33 - hash(q) * 6, 6, clamp((e - 0.02 - q * 0.03) / 0.6), N, 5);
      // One single square comes down behind it.
      if (e > 0.35) { const u = clamp((e - 0.35) / 0.7); const [x, y] = [6 + Math.sin(u * 11) * 10, -34 + u * 68]; at(p, x, y, Math.sin(u * 11) * 0.7, (s) => { s.rect(-4, -4, 8, 8, N[0]); s.rect(-3, -3, 6, 6, A[7]); s.rect(-3, -3, 3, 3, N[2]); s.rect(0, 0, 3, 3, N[2]); }); }
      return;
    }
    const f = t - FETCH;
    pole(p, ring(f - 0.12, 0.08, 28, 0.3));
    flag(p, wind, { out: key(f, [0, 0.05], [0.2, 1.05, "out"], [0.28, 1]), wave: key(f, [0, 2.4], [0.6, 1]) });
    if (f < 0.15) wink(p, PX, TOP - 1, [3, 7, 4][Math.floor(f / 0.05)], N[7], B[6]);
  },
  go({ p, g, k }) {
    // It rolls up, and shoots off after the winner.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pole(p, [0.05, -0.12, 0.3][k], [1, 0.95, 0.6][k]); flag(p, k * 0.1, { out: [0.8, 0.4, 0.1][k], wave: 1.6 }); }
    for (let q = 0; q < 3; q += 1) puff(p, PX + q * 9, FOOT - 1, 5, 0.1 + k * 0.14 + q * 0.04, N, 5);
    gone(p, -20, 10, 40, -4, k - 3, A);
  },
};
