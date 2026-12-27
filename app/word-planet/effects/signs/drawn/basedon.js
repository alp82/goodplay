import { A, at, B, dust, form, gone, halo, key, M, N, pressed, puff, rays, ring, TAU, wink } from "./_lib.js";

// One hero, four stories. Out of the book and into the television, out of that into a box of toys, and into a comic: the clothes are new each time, the feather stays.
const FLOOR = 36;
const SIDE = 27;
/** The hero, feet at (x, y), as each kind of story has them. The feather is always the same. */
function hero(p, x, y, as, { arms = 0, step = 0, lean = 0, happy = false, wide = 1, tall = 1, stiff = 0 } = {}) {
  pressed(p, x, y, wide, tall, (q) => at(q, x, y, lean, (s) => {
    const o = { soft: false };
    const isToy = as === "toy";
    // What hangs down behind.
    if (as === "comic") { const w = step % 2 ? 2 : 0; form(s, (d, c) => d.poly([[-4, -15], [4, -15], [10 + w, -2], [-10 - w, -2]], c), A, { base: 3, hi: 5, lo: 1, ...o }); }
    const C = { book: A, tv: N, toy: B, comic: B }[as];
    const base = as === "tv" ? 6 : 4;
    for (const way of [-1, 1]) s.rect(way * 3 - 2 + (stiff ? 0 : step * way), -6, isToy ? 5 : 4, 6, isToy ? A[3] : as === "tv" ? N[5] : N[3]);
    for (const way of [-1, 1]) {
      const [hx, hy] = arms > 0 ? [way * 10, -15 - arms * 5] : [way * 9, -8];
      s.beam(way * 4, -13, hx, hy, 5, N[0]); s.beam(way * 4, -13, hx, hy, 3.2, C[base]);
      if (isToy) { s.rect(hx - 2, hy - 2, 4, 2, A[6]); s.rect(hx - 2, hy, 1, 2, A[6]); s.rect(hx + 1, hy, 1, 2, A[6]); } else s.rect(hx - 1, hy - 1, 3, 3, N[7]);
    }
    form(s, (d, c) => { if (isToy) d.poly([[-5, -16], [5, -16], [7, -5], [-7, -5]], c); else if (as === "tv") d.ellipse(0, -10, 6.5, 6.5, c); else d.poly([[-5, -16], [5, -16], [as === "book" ? 7 : 4, -4], [as === "book" ? -7 : -4, -4]], c); }, C, { base, hi: 7, lo: base - 2, ...o });
    if (as === "comic") { s.poly([[-3, -14], [3, -14], [0, -9]], N[7]); s.rect(-4, -6, 9, 2, A[5]); }
    if (as === "book") { s.rect(-6, -8, 12, 2, M[1]); s.rect(-1, -8, 3, 2, N[7]); }
    if (as === "tv") { s.rect(-2, -12, 5, 3, B[4]); s.px(-1, -11, N[7]); s.px(1, -11, A[6]); }
    if (isToy) { s.rect(-2, -12, 5, 3, N[7]); s.rect(-3, -4, 6, 1, N[0]); }
    // The head.
    if (isToy) { form(s, (d, c) => { d.rect(-6, -26, 12, 10, c); d.rect(-3, -28, 6, 3, c); }, A, { base: 6, hi: 7, lo: 4, ...o }); }
    else form(s, (d, c) => d.ellipse(0, -21, 7, 6.4, c), N, { base: 6, hi: 7, lo: 5, ...o });
    if (as === "comic") { s.poly([[-7, -25], [7, -25], [7, -19], [2, -19], [0, -21], [-2, -19], [-7, -19]], A[3]); s.rect(-5, -23, 3, 3, N[7]); s.rect(2, -23, 3, 3, N[7]); }
    else if (happy) for (const e of [-3, 3]) { s.px(e - 1, -21, N[0]); s.px(e, -22, N[0]); s.px(e + 1, -21, N[0]); }
    else for (const e of [-4, 2]) s.rect(e, -23, 2, 3, N[0]);
    if (happy) s.rect(-2, -18, 4, 2, N[0]); else s.rect(-2, -17, 4, 1, N[0]);
    if (as === "book") form(s, (d, c) => { d.poly([[-10, -24], [11, -24], [7, -27], [2, -32], [-7, -29]], c); }, A, { base: 3, hi: 5, lo: 1, ...o });
    if (as === "tv") { s.ring(0, -21, 9.5, 1.2, N[6]); s.arc(0, -21, 8, 1.2, -2.6, -1.8, B[6]); }
    // The feather.
    const f = step % 2 ? 1 : 0;
    s.poly([[-4, -27], [-7 - f, -37], [-14 - f, -39 + f], [-12 - f, -32], [-7, -26]], N[0]);
    s.poly([[-5, -28], [-8 - f, -35], [-13 - f, -38 + f], [-11 - f, -32], [-7, -27]], B[6]); s.line(-5, -27, -11 - f, -36 + f, N[7]);
  }));
}
/** What each kind of story comes in, with its foot on the floor at x. `inside` draws the one who is in it. */
const THINGS = {
  book(p, x, inside) {
    form(p, (s, c) => s.rect(x - 24, 0, 48, FLOOR, c), A, { base: 3, hi: 5, lo: 1, soft: false });
    for (const way of [-1, 1]) form(p, (s, c) => s.poly([[x, 5], [x + way * 6, 2], [x + way * 21, 2], [x + way * 21, FLOOR - 4], [x + way * 6, FLOOR - 4], [x, FLOOR - 1]], c), N, { base: 7, hi: 7, lo: 5, soft: false });
    p.rect(x, 5, 1, 29, N[3]);
    for (let q = 0; q < 6; q += 1) p.rect(x - 18, 7 + q * 4, q === 5 ? 7 : 13, 1, N[3]);
    p.rect(x - 18, 7, 4, 5, A[4]);
    if (!inside) for (let q = 0; q < 6; q += 1) p.rect(x + 5, 7 + q * 4, q === 2 ? 8 : 13, 1, N[3]);
    p.rect(x + 13, FLOOR - 2, 4, 4, B[5]);
  },
  tv(p, x, inside, k) {
    p.line(x - 2, 0, x - 11, -9, N[6]); p.line(x + 2, 0, x + 10, -10, N[6]); p.rect(x - 12, -11, 3, 3, N[7]); p.rect(x + 9, -12, 3, 3, N[7]);
    for (const way of [-1, 1]) p.beam(x + way * 14, FLOOR - 4, x + way * 17, FLOOR, 3, N[4]);
    form(p, (s, c) => s.rect(x - 23, -1, 46, FLOOR - 2, c), B, { base: 3, hi: 6, lo: 1, soft: false });
    p.rect(x - 20, 2, 32, 28, N[0]); p.rect(x - 19, 3, 30, 26, inside ? B[1] : N[1]);
    if (inside) for (const [u, v] of [[-15, 7], [6, 5], [8, 16], [-17, 20], [-8, 5]]) p.rect(x + u, v, 1, 1, N[7]);
    else for (let q = 0; q < 6; q += 1) p.rect(x - 19 + ((q * 13 + Math.floor(k / 2) * 7) % 22), 5 + q * 4, 9, 1, N[4 + (q % 2) * 2]);
    for (const y of [6, 13]) { p.circle(x + 17.5, y, 2.6, N[0]); p.circle(x + 17.5, y, 1.7, N[6]); }
    for (const y of [19, 22, 25]) p.rect(x + 14, y, 6, 1, B[1]);
  },
  toy(p, x, inside) {
    form(p, (s, c) => { s.rect(x - 20, -3, 40, FLOOR + 3, c); s.rect(x - 6, -9, 12, 7, c); }, A, { base: 4, hi: 6, lo: 2, soft: false });
    p.rect(x - 2, -6, 5, 2, N[0]);
    p.rect(x - 16, 3, 32, 27, N[0]); p.rect(x - 15, 4, 30, 25, inside ? N[2] : N[1]);
    // Clear plastic in front, and a row of studs below.
    p.line(x + 7, 5, x + 13, 11, N[5]); p.line(x + 9, 5, x + 13, 9, N[5]);
    for (const q of [-15, -7, 1, 9]) p.rect(x + q, 31, 5, 2, B[5]);
    p.poly([[x - 20, -3], [x - 9, -3], [x - 20, 8]], B[5]); p.rect(x - 18, -1, 3, 3, N[7]);
  },
  comic(p, x, inside) {
    form(p, (s, c) => s.rect(x - 22, -4, 44, FLOOR + 3, c), N, { base: 7, hi: 7, lo: 4, soft: false });
    // Three small pictures, and the one with the hero.
    p.rect(x - 20, -2, 12, 16, B[4]); p.rect(x - 20, 16, 12, 17, A[4]); p.poly([[x - 11, -1], [x - 18, 6], [x - 14, 6], [x - 17, 13], [x - 9, 4], [x - 13, 4]], N[7]);
    p.poly([[x - 20, 33], [x - 20, 25], [x - 17, 27], [x - 17, 21], [x - 13, 24], [x - 13, 19], [x - 8, 23], [x - 8, 33]], B[2]);
    p.rect(x - 6, -2, 26, 35, inside ? A[5] : A[3]);
    if (inside) for (let q = 0; q < 12; q += 1) { const a = (q / 12) * TAU; p.poly([[x + 7, 16], [x + 7 + Math.cos(a) * 21, 16 + Math.sin(a) * 21], [x + 7 + Math.cos(a + 0.26) * 21, 16 + Math.sin(a + 0.26) * 21]].map(([u, v]) => [Math.min(x + 20, Math.max(x - 6, u)), Math.min(33, Math.max(-2, v))]), N[7]); }
    else {
      for (let v = 0; v < 8; v += 1) for (let u = 0; u < 6; u += 1) p.rect(x - 4 + u * 4 + (v % 2) * 2, v * 4 + 1, 1, 1, A[6]);
      const burst = (r) => Array.from({ length: 18 }, (_, q) => { const a = (q / 18) * TAU; const l = q % 2 ? r * 0.62 : r * (q % 4 ? 1 : 0.86); return [x + 7 + Math.cos(a) * l, 16 + Math.sin(a) * l * 0.95]; });
      p.poly(burst(14), N[0]); p.poly(burst(12), N[7]); p.poly(burst(7), B[5]);
    }
    p.rect(x - 6, -2, 26, 1, N[0]); p.rect(x - 6, 32, 26, 1, N[0]); p.rect(x - 6, -2, 1, 35, N[0]); p.rect(x + 19, -2, 1, 35, N[0]);
    // Somebody outside of the picture has something to say.
    form(p, (s, c) => { s.ellipse(x - 10, -8, 10, 5.5, c); s.poly([[x - 10, -4], [x - 4, -5], [x - 4, 1]], c); }, N, { base: 7, hi: 7, lo: 5, soft: false }); for (const q of [-15, -11, -7]) p.rect(x + q, -9, 2, 2, N[0]);
  },
};
/** Where the hero stands in each of them. */
const SPOT = { book: [12, 31], tv: [-4, 30], toy: [0, 30], comic: [7, 32] };
const ORDER = ["book", "tv", "toy", "comic"];
const EACH = 1.05;
const LONG = EACH * 4;
/** One leap: the one at `now` is left, and the one at `now + 1` is landed in. */
function scene(p, t, k) {
  const now = Math.floor(t / EACH) % 4;
  const e = t - Math.floor(t / EACH) * EACH;
  const [was, here, next] = [ORDER[(now + 3) % 4], ORDER[now], ORDER[(now + 1) % 4]];
  const x = now % 2 ? SIDE : -SIDE;
  const [LEAVES, LANDS] = [0.5, 0.9];
  // The other one is put away as soon as nobody looks, and the next one stands there.
  const [gone1, up] = [key(e, [0.05, 1], [0.12, 1.08], [0.24, 0, "in"]), key(e, [0.24, 0], [0.34, 1.16, "out"], [0.42, 0.95], [0.48, 1])];
  const hit = ring(e - LANDS, 0.14, 30, 0.2);
  if (gone1 > 0.05) pressed(p, -x, FLOOR, 1, gone1, (s) => THINGS[was](s, -x, false, k));
  else if (up > 0.05) pressed(p, -x, FLOOR, 1 + hit, up - hit, (s) => THINGS[next](s, -x, e > LANDS, k));
  const left = ring(e - LEAVES, 0.12, 30, 0.2);
  const [sx, sy] = [x + SPOT[here][0], SPOT[here][1]];
  const [nx, ny] = [-x + SPOT[next][0], SPOT[next][1]];
  pressed(p, x, FLOOR, 1 - left, 1 + left, (s) => THINGS[here](s, x, e < LEAVES, k));
  const beat = Math.floor(k / 3) % 2;
  if (e < LEAVES) {
    const deep = key(e, [0.34, 0], [0.46, 1, "out"]);
    const pose = { book: { arms: beat ? 1 : 0.4 }, tv: { arms: 0.4, step: beat }, toy: { stiff: 1, arms: beat, lean: beat ? 0.12 : -0.12 }, comic: { arms: beat ? 1.5 : 1, step: beat } }[here];
    hero(p, sx, sy, here, { ...pose, tall: 1 - deep * 0.28, wide: 1 + deep * 0.16 });
  } else if (e < LANDS) {
    // Up and over, once round. At the top the clothes change.
    const u = (e - LEAVES) / (LANDS - LEAVES);
    const [hx, hy] = [sx + (nx - sx) * u, sy + (ny - sy) * u - Math.sin(u * Math.PI) * 30];
    const way = x < 0 ? 1 : -1;
    at(p, hx, hy - 14, way * TAU * Math.min(1, u * 1.05), (s) => hero(s, 0, 14, u < 0.5 ? here : next, { arms: 1.2, step: 1, happy: true }));
    for (const q of [1, 2]) { const v = u - q * 0.14; if (v > 0) puff(p, sx + (nx - sx) * v, sy + (ny - sy) * v - 14 - Math.sin(v * Math.PI) * 30, 4 - q, 0.3 + q * 0.15, B, 6); }
    if (u > 0.4 && u < 0.62) rays(p, hx, hy - 14, 15, 21, 9, N);
  } else {
    const press = ring(e - LANDS, 0.28, 26, 0.2);
    hero(p, nx, ny, next, { arms: 0.4, tall: 1 - press, wide: 1 + press * 0.7 });
    if (e < LANDS + 0.1) wink(p, nx + 12, ny - 27, [3, 6][Math.floor((e - LANDS) / 0.05)] ?? 3, N[7], A[6]);
  }
  if (e < 0.05) return;
  dust(p, -x, FLOOR, e - 0.3, { wide: 26, r: 3.5, long: 0.25, many: 2 });
}
export const sign = {
  area: "world", groups: ["Based on"], shift: [0, 3], long: { come: 0.6, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    // The stories stand up, and one of them has somebody in it.
    halo(g, 0, 8, 28, A, 0.28);
    const [a, b] = [0.04, 0.16].map((w) => key(t, [w, 0], [w + 0.14, 1.14, "out"], [w + 0.22, 0.96], [w + 0.3, 1]));
    if (b > 0.05) pressed(p, SIDE, FLOOR, 1, b, (s) => THINGS.comic(s, SIDE, false, k));
    if (a > 0.05) pressed(p, -SIDE, FLOOR, 1, a, (s) => THINGS.book(s, -SIDE, true, k));
    const h = key(t, [0.3, 0.1], [0.42, 1.16, "out"], [0.5, 1]);
    if (t > 0.3) hero(p, -SIDE + 12, 31, "book", { arms: 1, tall: h, wide: 2 - h > 1.2 ? 1.2 : 1 });
    dust(p, -SIDE, FLOOR, t - 0.12, { wide: 17, r: 4, long: 0.3, many: 2 });
  },
  stay({ p, g, t, k }) { halo(g, 0, 8, 28, Math.floor(t / EACH) % 2 ? B : A, 0.28); scene(p, t, k); },
  go({ p, g, k }) {
    halo(g, 0, 8, [28, 26, 18, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) return pressed(p, 0, FLOOR, [1.04, 0.7, 0.3][k], [0.9, 0.5, 0.16][k], (s) => scene(s, 0, 0));
    gone(p, 0, 26, 30, -26, k - 3, B);
  },
};
