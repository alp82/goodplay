import { A, at, B, dust, eyes, form, gone, halo, key, M, N, pressed, rays, ring, rush, wink } from "./_lib.js";

// A costume with nobody in it but two eyes. What it puts on is who it is.
const HEAD = -5;
/** The coat under the head: a ruler's fur, a knight's plate, a witch's rags. */
function coat(p, who) {
  const shape = (s, c) => s.poly([[-9, 8], [9, 8], [19, 13], [25, 22], [27, 35], [-27, 35], [-25, 22], [-19, 13]], c);
  if (who === "crown") {
    form(p, shape, B, { base: 4, hi: 6, lo: 2 });
    form(p, (s, c) => s.poly([[-10, 6], [10, 6], [22, 14], [18, 22], [5, 17], [4, 35], [-4, 35], [-5, 17], [-18, 22], [-22, 14]], c), N, { base: 6, hi: 7, lo: 4 });
    for (const [x, y] of [[-14, 14], [-7, 12], [7, 12], [14, 14], [0, 22], [0, 30]]) p.rect(x, y, 2, 3, A[1]);
  } else if (who === "helmet") {
    form(p, shape, N, { base: 4, hi: 6, lo: 2 });
    for (const way of [-1, 1]) form(p, (s, c) => s.ellipse(way * 21, 17, 9, 7, c), N, { base: 5, hi: 7, lo: 3 });
    form(p, (s, c) => s.poly([[-11, 16], [11, 16], [9, 28], [0, 34], [-9, 28]], c), A, { base: 4, hi: 6, lo: 2 });
    p.rect(-1, 18, 3, 13, N[7]); p.rect(-5, 21, 11, 3, N[7]);
  } else {
    form(p, (s, c) => { shape(s, c); for (const q of [-22, -12, 0, 12, 22]) s.poly([[q - 6, 33], [q + 6, 33], [q, 40]], c); }, A, { base: 3, hi: 5, lo: 1 });
    form(p, (s, c) => s.poly([[-10, 7], [10, 7], [17, 14], [0, 21], [-17, 14]], c), M, { base: 4, hi: 6, lo: 2 });
    p.circle(0, 19, 3, N[7]); p.circle(0, 19, 1.6, B[4]);
  }
}
/** The dark where a face should be. */
const nobody = (p, how) => { p.circle(0, HEAD, 13.5, A[0]); p.ellipse(0, HEAD, 12.5, 12.5, (d, a) => A[d > 0.8 && a < -0.4 && a > -2.8 ? 2 : 1]); if (how) eyes(p, 0, HEAD + 1, { gap: 5, rx: 2.8, ry: 3.6, ...how }); };
function hat(p, who, y, a = 0, shut = 0) {
  at(p, 0, y, a, (s) => {
    if (who === "crown") {
      form(s, (q, c) => q.poly([[-14, -9], [-17, -25], [-8, -17], [0, -29], [8, -17], [17, -25], [14, -9]], c), M, { base: 5, hi: 7, lo: 3 });
      s.rect(-14, -12, 28, 4, M[3]); for (const [x, y0, C] of [[-17, -26, B], [0, -30, B], [17, -26, B], [-8, -11, N], [0, -11, A], [8, -11, N]]) s.circle(x, y0, 2, C[5]);
    } else if (who === "helmet") {
      form(s, (q, c) => { q.ellipse(0, -5, 17, 18, c); q.rect(-17, -5, 6, 17, c); q.rect(11, -5, 6, 17, c); }, N, { base: 5, hi: 7, lo: 3 });
      s.poly([[-11, -6], [11, -6], [11, 13], [-11, 13]], A[1]);
      for (const [q, l] of [[0, 8], [1, 11], [2, 8]]) form(s, (d, c) => d.beam(1 + q * 4, -22 - (q === 1 ? 2 : 0), 7 + q * 6, -24 + q * 4 - l * 0.3, 6, c), B, { base: 4, hi: 6, lo: 2 });
    } else {
      form(s, (q, c) => { q.ellipse(0, -8, 27, 5.5, c); q.poly([[-14, -9], [-7, -28], [2, -37], [14, -33], [8, -28], [14, -9]], c); }, B, { base: 3, hi: 6, lo: 1 });
      s.poly([[-13, -13], [-11, -18], [11, -18], [13, -13]], N[7]); s.rect(-3, -19, 7, 7, M[6]); s.rect(-1, -17, 3, 3, B[2]);
    }
  });
  // The helmet's visor, which has a will of its own.
  if (who === "helmet") { const v = Math.round((1 - shut) * -13); form(p, (s, c) => s.poly([[-13, y - 7 + v], [13, y - 7 + v], [15, y + 2 + v], [0, y + 13 + v], [-15, y + 2 + v]], c), N, { base: 6, hi: 7, lo: 3 }); for (const q of [-9, -5, 3, 7]) p.rect(q, y + 1 + v, 2, 5, A[1]); p.rect(-10, y - 3 + v, 20, 2, A[0]); }
}
const WHO = ["crown", "helmet", "witch"];
const LONG = 1.1;
export const sign = {
  area: "story", groups: ["You are"], long: { come: 0.55, stay: LONG * 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The coat rises, two eyes open in the dark, and a crown falls on it.
    halo(g, 0, 0, 34, A, 0.28);
    const up = key(t, [0, 0.3], [0.14, 1.08, "out"], [0.22, 1]);
    pressed(p, 0, 35, 2 - up, up, (s) => { nobody(s, k > 3 && { shut: k === 4 }); coat(s, "crown"); });
    if (t > 0.1) hat(p, "crown", HEAD + key(t, [0.1, -8], [0.35, 0, "in"], [0.42, -4, "out"], [0.5, 0, "in"]), 0);
    if (k === 7 || k === 8) rays(p, 0, HEAD - 12, 19, k === 7 ? 23 : 26, 9, N, { turn: Math.PI });
  },
  stay({ p, g, t }) {
    const q = Math.min(2, Math.floor(t / LONG + 1e-6));
    const e = t - q * LONG;
    const who = WHO[q];
    const next = WHO[(q + 1) % 3];
    halo(g, 0, 0, 34, A, 0.28);
    // Off with the old one, and the next one falls. The coat follows the hat.
    const OFF = 0.78;
    const isNext = e >= 1.02;
    const lands = key(e, [0, 0], [0.05, 2, "out"], [0.14, 0]);
    const isShut = q === 1 ? key(e, [0.36, 0], [0.42, 1, "in"], [0.62, 1], [0.7, 0, "out"]) : 0;
    const tooBig = q === 2 ? key(e, [0.26, 0], [0.34, 13, "in"], [0.56, 13], [0.68, 0, "out"]) : 0;
    const look = q === 0 ? key(e, [0.2, 0], [0.3, -2], [0.45, -2], [0.55, 2], [0.7, 2], [0.76, 0]) : 0;
    const sees = e > OFF;
    nobody(p, { look: Math.round(look), up: sees ? -2 : 0, shut: (e > 0.02 && e < 0.1) || (q === 1 && e > 0.38 && e < 0.5) });
    coat(p, isNext ? next : who);
    if (e < OFF + 0.14) hat(p, who, HEAD + lands + tooBig - key(e, [OFF, 0], [OFF + 0.14, 4, "in"]), key(e, [OFF, 0], [OFF + 0.14, 0.7, "in"]) + (q === 2 ? ring(e - 0.7, 0.12, 30, 0.2) : 0), isShut);
    if (e > OFF + 0.14) hat(p, next, HEAD - key(e, [0.92, 6], [1.1, 1, "in"]), 0, 0);
    if (isNext) rays(p, 0, HEAD + 10, 25, 30, 12, N, { turn: 0.26, sy: 0.8 });
    if (q === 0 && e > 0.5 && e < 0.64) wink(p, 15, -31, e < 0.57 ? 5 : 3, N[7], M[6]);
    if (q === 1 && e >= 0.4 && e < 0.5) for (const way of [-1, 1]) p.line(way * 20, HEAD + 4, way * 25, HEAD + 7, N[7]);
  },
  go({ p, g, k }) {
    // There never was anybody: the coat falls flat, and the crown rolls on.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pressed(p, 0, 35, [1.03, 1.15, 1.25][k], [0.9, 0.45, 0.14][k], (s) => { if (k < 1) nobody(s, { shut: true }); coat(s, "crown"); }); pressed(p, 0, HEAD, 1, 1, (s) => hat(s, "crown", HEAD + [2, 12, 22][k])); }
    if (k > 1) dust(p, 0, 35, (k - 2) / 20, { wide: 30, r: 5, long: 0.25 });
    gone(p, 0, 14, 30, -20, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 3; nobody(p, { look: -2 }); coat(p, "crown"); hat(p, "crown", HEAD - (k % 2)); p.tx += 3;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
