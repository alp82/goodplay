import { A, at, B, ball, clamp, crescent, form, gone, halo, key, M, N, pressed, ring, rush, TAU, whiten, wink } from "./_lib.js";

// A sword that is proud of itself. Somebody throws an apple, and it is two.
function sword(p, x, y, a, gleam = -1) {
  at(p, x, y, a, (s) => {
    const LONG = 40;
    // The blade: one half in the light, one in the shadow, and a groove between them.
    form(s, (q, c) => q.poly([[-5, -6], [-5, -LONG + 6], [0, -LONG - 2], [5, -LONG + 6], [5, -6]], c), N, { base: 6, hi: 7, lo: 5, soft: false });
    s.poly([[0, -6], [0, -LONG - 1], [5, -LONG + 6], [5, -6]], N[4]);
    s.rect(-1, -LONG + 8, 1, LONG - 16, N[3]);
    if (gleam >= 0 && gleam < 1) { const q = -8 - gleam * (LONG - 6); s.poly([[-5, q + 3], [5, q - 3], [5, q - 7], [-5, q - 1]], N[7]); }
    form(s, (q, c) => { q.beam(-12, -4, 12, -4, 5, c); q.circle(-12, -5, 3.300, c); q.circle(12, -5, 3.300, c); }, A, { base: 4, hi: 7, lo: 2, soft: false });
    s.rect(-1, -5, 3, 3, B[5]);
    for (let q = 0; q < 9; q += 1) s.rect(-2, -2 + q, 4, 1, B[q % 3 === 2 ? 1 : q % 3 ? 3 : 4]);
    ball(s, 0, 9, 3.6, 3.6, A, { base: 4 });
  });
}
function apple(p, x, y, a, half = 0) {
  at(p, x, y, a, (s) => {
    const cut = (nx) => (half < 0 ? nx > 0.08 : half > 0 ? nx < -0.08 : false);
    s.ellipse(0, 0, 7, 6.6, (d, b) => {
      const [nx, ny] = [Math.cos(b) * d, Math.sin(b) * d];
      if (cut(nx)) return 0;
      if (half && Math.abs(nx) < 0.34) return Math.abs(nx) < 0.22 && Math.abs(ny) < 0.22 ? B[1] : N[7];
      return B[nx < -0.25 && ny < -0.25 && d < 0.75 ? 6 : d > 0.72 && ny > 0 ? 2 : nx > 0.45 ? 3 : 4];
    });
    if (half <= 0) { s.line(0, -6, 1, -9, M[2]); s.rect(1, -10, 4, 2, A[4]); s.rect(2, -9, 3, 1, A[6]); }
  });
}
const REST = [-6, 14, 0.36];
export const sign = {
  area: "action", groups: ["Weapons"], long: { come: 0.55, stay: 2.6, go: 0.3, fast: 5 },
  come({ p, g, k, u }) {
    // It falls in and turns so quickly that it is a ring. Then it stands.
    halo(g, 0, 0, 34 * Math.min(1, u * 1.6), A, 0.28);
    if (k < 6) {
      const y = [-6, -6, -5, -3, 2, 8][k];
      const a = -5.4 + k * 1.02;
      crescent(p, 0, y, 31, 6, a - Math.PI / 2 - 0.9, 0.9, A, -1);
      crescent(p, 0, y, 28, 3, a - Math.PI / 2 - 0.5, 0.55, N, 1);
      sword(p, Math.sin(a) * -8, y + Math.cos(a) * 8, a);
      return;
    }
    const e = (k - 6) / 20;
    sword(p, REST[0], REST[1], REST[2] + ring(e, 0.34, 34, 0.32));
    if (k === 6) whiten(p);
    if (k < 9) wink(p, 10, -25, [9, 7, 4][k - 6], N[7], A[6]);
  },
  stay({ p, g, t }) {
    halo(g, 2, -2, 34, A, t > 1.1 && t < 1.25 ? 0.44 : 0.28);
    const HIT = 1.1;
    const breath = Math.round(Math.sin((t / 2.6) * TAU) * 1);
    const a = key(t, [0.62, REST[2]], [0.88, 1.15, "out"], [1.02, 1.2], [HIT, -1.05, "snap"], [1.35, -1.25, "out"], [1.62, -1.2], [1.95, REST[2] + 0.12, "io"], [2.1, REST[2]]);
    const x = key(t, [0.62, REST[0]], [0.9, -9, "out"], [HIT, 4, "snap"], [1.6, 5], [1.95, REST[0]]);
    const y = REST[1] + breath + key(t, [0.62, 0], [0.9, 5, "out"], [HIT, 3, "snap"], [1.6, 3], [1.95, 0]);
    // The apple stands still for a moment before it notices.
    const e = t - HIT;
    if (t > 0.55 && e < 0.1) {
      const u = clamp((t - 0.55) / 0.55);
      apple(p, 38 - 34 * u, 6 - 26 * Math.sin(u * 1.75), e >= 0 ? 0 : (1 - u) * 5);
    }
    if (e >= 0 && e < 0.1) {
      crescent(p, 3, 12, 40, e < 0.05 ? 15 : 9, -Math.PI / 2 - 0.05, 1.15, A, e < 0.05 ? 2 : 0);
      if (e < 0.05) crescent(p, 3, 12, 37, 6, -Math.PI / 2 - 0.3, 0.8, N, 3);
    }
    sword(p, x, y, a, key(t, [0.1, -1], [0.12, 0, "snap"], [0.42, 1, "line"], [2.15, 1], [2.151, 0, "snap"], [2.4, 1, "line"]));
    if (e >= 0 && e < 0.05) p.line(-14, -26, 22, -14, N[7]);
    if (e >= 0.1 && e < 0.75) for (const way of [-1, 1]) {
      const q = e - 0.1;
      if (q > 0.5 && Math.floor(t * 20) % 2) continue;
      apple(p, 4 + way * (3 + 34 * q), -19 - 34 * q + 150 * q * q, way * q * 5, way);
      if (q < 0.25) for (const j of [0, 1, 2]) p.rect(4 + way * (6 + 60 * q + j * 3), -22 - 20 * q + j * 5 + 90 * q * q, 2, 2, j ? B[5] : N[7]);
    }
    if (t > 2.4 && t < 2.55) wink(p, 10, -25, t < 2.45 ? 4 : t < 2.5 ? 8 : 4, N[7], A[6]);
  },
  go({ p, g, k }) {
    // Somebody took it: it leaves upwards.
    halo(g, 0, 0, [34, 28, 16, 0, 0, 0][k], A, 0.26);
    if (k > 2) return gone(p, -3, 24, 1, -34, k - 3, k === 3 ? N : A);
    const [y, a, long] = [[15, 0.3, 0.95], [18, 0.08, 0.86], [14, 0.08, 1.05]][k];
    if (k === 2) for (const dx of [-8, 8]) p.line(-3 + dx, 14, -4 + dx, 30, A[5]);
    pressed(p, -3, 20, 1, long, (s) => sword(s, -3, y, a));
  },
  fast({ p, g, k, n }) {
    halo(g, 4, 0, 40, A, 0.26, 0.6);
    // It cuts its way: the blade turned towards us, and all of it leaves light behind.
    sword(p, 8, 21, -0.72 + (k % 2) * 0.06);
    rush(p, g, k, n, { long: 36, stretch: 1.12, squash: 1 });
  },
};
