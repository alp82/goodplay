import { A, at, B, dust, form, gone, halo, key, M, N, pressed, ring, rush, wink } from "./_lib.js";

// The sign knows two ways. A paper plane listens to both and flies straight through the middle. The boards look after it.
const GROUND = 30;
function post(p, left, right, lean = 0) {
  at(p, 0, GROUND, lean, (s) => {
    form(s, (d, c) => { d.rect(-3, -52, 6, 52, c); d.poly([[-4, -52], [0, -57], [4, -52]], c); }, M, { base: 4, hi: 6, lo: 2 });
    for (const y of [-14, -9, -49]) s.rect(-1, y, 1, 3, M[2]);
    for (const [way, a, y, C] of [[-1, left, -42, A], [1, right, -26, A]]) at(s, 0, y, way * a, (q) => {
      form(q, (d, c) => d.poly([[way * -8, -7], [way * 24, -7], [way * 31, 0], [way * 24, 7], [way * -8, 7]], c), C, { base: 4, hi: 7, lo: 2 });
      // An arrow on it, so that nobody has to read.
      q.rect(way > 0 ? 3 : -18, -1, 15, 3, N[7]); q.poly([[way * 17, -5], [way * 25, 0.5], [way * 17, 6]], N[7]);
      q.rect(-1, -1, 2, 2, N[1]);
    });
  });
  form(p, (s, c) => s.ellipse(0, GROUND + 1, 14, 4, c), A, { base: 2, hi: 4, lo: 1 });
}
/** Seen from behind, on its way away from us. `size` 1 is near. */
function plane(p, x, y, a, size) {
  at(p, x, y, a, (s) => {
    const q = (u) => u * size;
    form(s, (d, c) => d.poly([[0, q(-15)], [q(15), q(9)], [q(3), q(5)], [0, q(12)], [q(-3), q(5)], [q(-15), q(9)]], c), B, { base: 5, hi: 7, lo: 3, soft: false });
    s.poly([[0, q(-14)], [q(3), q(5)], [0, q(11)]], B[2]); s.poly([[0, q(-14)], [0, q(11)], [q(-3), q(5)]], B[7]);
  });
}
const dots = (p, from, to, k) => { for (let y = from; y < to; y += 6) p.rect(Math.round(Math.sin(y * 0.16) * Math.max(0, (y - 24) * 0.5)) - 1, y + (k % 2), 2, 3, N[7]); };
export const sign = {
  area: "brains", groups: ["Your own way"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // Rammed into the ground, one board flips out to each side.
    halo(g, 0, 0, 36, A, 0.28);
    const s = key(t, [0, 0.3], [0.12, 1.12, "out"], [0.2, 1]);
    const out = key(t, [0.12, 1.5], [0.3, -0.16, "out"], [0.4, 0]);
    pressed(p, 0, GROUND, 2 - s, s, (q) => post(q, out, out));
    dust(p, 0, GROUND, t - 0.1, { wide: 18, r: 4, long: 0.3 });
    if (t > 0.35) plane(p, 0, key(t, [0.35, 40], [0.5, 19, "out"]), 0, 1);
  },
  stay({ p, g, t }) {
    const GO = 1.35;
    const e = t - GO;
    halo(g, 0, 0, 36, A, 0.28);
    // First one board praises its way, then the other.
    const pull = key(t, [0.25, 0], [0.4, 1, "back"], [0.65, 0], [0.8, -1, "back"], [1.05, 0]);
    const nod = (from) => (t > from && t < from + 0.3 ? [0.14, -0.06][Math.floor((t - from) * 10) % 2] : 0);
    // It has gone. Both turn after it, and hang their heads.
    const after = key(t, [GO + 0.12, 0], [GO + 0.28, 1.25, "back"], [2.1, 1.25], [2.3, -0.42, "in"], [2.55, -0.36], [2.75, 0, "out"]);
    post(p, -after - nod(0.35), -after - nod(0.75), ring(e - 0.1, 0.05, 30, 0.4));
    if (t < GO) {
      const crouch = key(t, [1.1, 0], [1.25, 5, "out"], [GO, 0, "in"]);
      dots(p, 31, 42, 0);
      return plane(p, pull * -7, 19 + crouch + Math.round(Math.sin(t * 9)), -pull * 0.4, 1);
    }
    const y = key(e, [0, 19], [0.2, -38, "in"], [0.35, -46, "out"]);
    if (e < 0.9) dots(p, Math.max(-44, y + 14) + (e > 0.4 ? (e - 0.4) * -10 : 0), 40 - Math.max(0, e - 0.35) * 160, 0);
    if (e < 0.3) plane(p, 0, y, 0, key(e, [0, 1.08], [0.3, 0.3]));
    if (e < 0.1) for (const way of [-1, 1]) for (const q of [0, 1]) p.line(way * (9 + q * 5), 10 + q * 6, way * (9 + q * 5), 24 + q * 6, N[7]);
    if (e >= 0.3 && e < 0.45) wink(p, 0, -33, e < 0.35 ? 8 : 4, N[7], B[6]);
    // The next one who does not ask.
    if (t > 2.6) plane(p, 0, key(t, [2.6, 40], [2.8, 17, "out"], [2.9, 19]), 0, 1);
  },
  go({ p, g, k }) {
    // Both boards fly their own way, and what is left is the plane.
    halo(g, 0, 0, [36, 32, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pressed(p, 0, GROUND, [1, 0.8, 0.5][k], [0.92, 0.6, 0.2][k], (s) => post(s, k * 0.3, k * 0.3)); return plane(p, 0, [20, 8, -10][k], 0, [1.05, 0.9, 0.7][k]); }
    gone(p, 0, 6, 0, -34, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2;
    post(p, 0.06 * (k % 2), 0.1, -0.08); plane(p, -16, 10, -1.25, 0.95);
    p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
