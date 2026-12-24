import { A, at, B, bits, dust, form, gone, halo, key, M, N, pressed, rays, rush, wink } from "./_lib.js";

// A hammer beats a glowing bar into a sword, then into a horseshoe, and with great care into a spoon.
const TOP = 14;
function anvil(p) {
  form(p, (s, c) => { s.poly([[-34, TOP], [22, TOP], [26, TOP + 2], [22, TOP + 9], [8, TOP + 12], [8, TOP + 17], [16, TOP + 23], [16, TOP + 27], [-16, TOP + 27], [-16, TOP + 23], [-8, TOP + 17], [-8, TOP + 11], [-20, TOP + 8]], c); }, B, { base: 4, hi: 7, lo: 1 });
  p.rect(-30, TOP, 52, 2, B[6]); p.rect(12, TOP + 3, 5, 2, B[2]);
}
/** What lies on it, still hot or already done. It lies along x, its middle at 0. */
function work(p, what, y, hot = 0) {
  const C = hot > 0.6 ? A : N;
  const o = { base: hot > 0.6 ? 6 : 5, hi: 7, lo: hot > 0.6 ? 4 : 3, soft: false };
  at(p, 0, y, 0, (s) => {
    if (what === "bar") form(s, (q, c) => q.rect(-14, -5, 26, 5, c), C, o);
    if (what === "sword") { form(s, (q, c) => q.poly([[-33, -3], [-27, -6], [10, -6], [10, 0], [-27, 0]], c), C, o); s.line(-28, -3, 8, -3, C[4]); form(s, (q, c) => { q.rect(9, -10, 4, 14, c); }, hot > 0.6 ? A : M, { base: 5, soft: false }); form(s, (q, c) => { q.rect(13, -5, 11, 4, c); q.circle(25, -3, 3, c); }, hot > 0.6 ? A : M, { base: 3, soft: false }); }
    if (what === "shoe") { form(s, (q, c) => { for (let a = 0.55; a < Math.PI * 2 - 0.5; a += 0.12) q.circle(Math.cos(a) * 13 - 2, Math.sin(a) * 10.5 - 11, 3.6, c); }, C, o); for (const a of [1.2, 2.1, 3.2, 4.2, 5.1]) s.rect(Math.cos(a) * 13 - 3, Math.sin(a) * 10.5 - 12, 2, 2, C === N ? N[1] : A[2]); }
    if (what === "spoon") { form(s, (q, c) => { q.ellipse(-15, -5, 10, 5.5, c); q.beam(-6, -4, 22, -3, 3.4, c); q.ellipse(23, -3, 3.6, 2.6, c); }, C, o); s.ellipse(-15, -5, 6.5, 3, C[3]); s.rect(-19, -7, 4, 1, N[7]); }
  });
}
/** Hammer: its head hits at (x, y); a is how far it is lifted. */
function hammer(p, x, y, a, small = 1) {
  at(p, x + 34 * small, y - 2, a, (s) => {
    form(s, (q, c) => q.beam(-34 * small, -6 * small, 2, -2, 4.4 * small, c), M, { base: 3, hi: 6, lo: 1, soft: false });
    form(s, (q, c) => { q.rect(-34 * small - 7 * small, -18 * small, 14 * small, 20 * small, c); }, N, { base: 4, hi: 7, lo: 2 });
    s.rect(-34 * small - 7 * small, -8 * small, 14 * small, 3 * small, N[2]);
    form(s, (q, c) => { q.circle(4, -1, 5, c); q.beam(5, 0, 14, 5, 7, c); }, A, { base: 5, hi: 7, lo: 3 });
  });
}
const LIST = ["sword", "shoe", "spoon"];
const LONG = 1.1;
const sparks = (p, x, y, e, big = 1) => { bits(p, x, y, e, [[-120, -70, 2, 7], [-80, -130, 3, 6], [-30, -150, 2, 7], [40, -140, 2, 6], [90, -100, 3, 7], [130, -50, 2, 5]].slice(0, big ? 6 : 2), A, { long: big ? 0.35 : 0.2, g: 420 }); if (e >= 0 && e < 0.1) rays(p, x, y, big ? 6 : 2, (e < 0.05 ? 13 : 17) * (big ? 1 : 0.4), 9, e < 0.05 ? N : A, { turn: Math.PI, sy: 0.6 }); };
export const sign = {
  area: "building", groups: ["Making"], long: { come: 0.55, stay: LONG * 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // The anvil lands, the bar on it, and the first blow follows.
    halo(g, 0, 0, 34, A, 0.26);
    const s = key(t, [0, 1], [0.1, 0.84, "snap"], [0.2, 1.04, "out"], [0.26, 1]);
    pressed(p, 0, TOP + 27, 2 - s, s, (q) => { anvil(q); work(q, "bar", TOP, 1); }, { dy: key(t, [0, -16], [0.1, 0, "in"]) });
    dust(p, 0, TOP + 27, t - 0.1, { wide: 22, r: 4, long: 0.28 });
    if (t > 0.12) hammer(p, -4, TOP - 5, key(t, [0.12, 0.4], [0.3, 1.15, "out"], [0.55, 1.05]));
  },
  stay({ p, g, t }) {
    const n = Math.min(2, Math.floor(t / LONG + 1e-6));
    const e = t - n * LONG;
    halo(g, 0, 0, 34, A, 0.26);
    const what = LIST[n];
    const isSmall = what === "spoon";
    // Two blows make it. The first flattens the bar, the second one gives it its shape. A spoon needs many small ones.
    const [ONE, TWO] = isSmall ? [0.2, 0.62] : [0.22, 0.52];
    anvil(p);
    const hot = e >= ONE && e < TWO + 0.22 ? 1 : 0;
    if (e < ONE) work(p, "bar", TOP, 1);
    else if (e < TWO) pressed(p, 0, TOP, e < ONE + 0.05 ? 1.4 : 1.25, 0.7, (s) => work(s, "bar", TOP, 1));
    else {
      const up = e - TWO < 0.2 ? 0 : key(e, [TWO + 0.2, 0], [TWO + 0.3, 9, "out"], [LONG - 0.1, 9], [LONG, -2, "in"]);
      if (e < TWO + 0.05) pressed(p, 0, TOP, 1.05, 0.7, (s) => work(s, what, TOP, 1), { white: true });
      else if (e < LONG - 0.04) work(p, what, TOP - up, hot);
    }
    const lift = isSmall
      ? key(e, [0, 1.05], [0.08, 1.15], [ONE, 0, "in"], [0.26, 0.24, "out"], [0.32, 0, "in"], [0.38, 0.24, "out"], [0.44, 0, "in"], [0.5, 0.24, "out"], [0.56, 0.2], [TWO, 0, "in"], [0.72, 0.6, "out"], [LONG, 1.05])
      : key(e, [0, 1.05], [0.1, 1.2, "out"], [ONE, 0, "in"], [ONE + 0.05, 0.1], [0.38, 1.15, "out"], [TWO, 0, "in"], [TWO + 0.05, 0.12], [0.75, 0.95, "out"], [LONG, 1.05]);
    hammer(p, isSmall ? -10 : -4, TOP - 4, lift);
    for (const [at0, big] of isSmall ? [[ONE, 1], [0.32, 0], [0.44, 0], [TWO, 0]] : [[ONE, 1], [TWO, 1]]) sparks(p, isSmall ? -10 : -4, TOP - 4, e - at0, big);
    if (e > TWO + 0.28 && e < TWO + 0.42) wink(p, what === "sword" ? -26 : -14, TOP - 17, e < TWO + 0.35 ? 6 : 3, N[7], A[6]);
  },
  go({ p, g, k }) {
    // One blow too many: the anvil goes into the ground.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.25);
    if (k < 3) { pressed(p, 0, TOP + 27, [1, 1.1, 1.05][k], [1, 0.6, 0.2][k], anvil); hammer(p, -4, TOP - 4 + [0, 10, 21][k], 0, [1, 0.9, 0.6][k]); }
    sparks(p, -4, TOP + 6, (k - 1) / 20);
    gone(p, 0, 4, 26, -32, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 4; anvil(p); work(p, "sword", TOP, 1); hammer(p, -4, TOP - 12, 0.72 + (k % 2) * 0.05); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
