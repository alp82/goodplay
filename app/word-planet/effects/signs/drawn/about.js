import { A, at, B, form, gone, halo, key, N, pressed, rush, wink } from "./_lib.js";

// What is it about? A magnifying glass runs over the page: love, war, and something that looks back.
const R = 15;
const page = (p, x = 0, tall = 1) => pressed(p, 0, -32, 1, tall, (q) => {
  form(q, (s, c) => s.poly([[x - 27, -32], [x + 18, -32], [x + 27, -23], [x + 27, 34], [x - 27, 34]], c), N, { base: 6, hi: 7, lo: 3 });
  q.poly([[x + 18, -32], [x + 18, -23], [x + 27, -23]], N[4]);
  q.rect(x - 20, -26, 22, 4, B[4]);
  for (let k = 0; k < 9; k += 1) { const y = -17 + k * 5; let from = x - 20; for (const l of [[9, 14, 12], [15, 8, 13], [7, 11, 17], [12, 17, 7]][k % 4]) { if (k === 8 && from > x) break; q.rect(from, y, l, 2, A[k % 3 === 2 ? 4 : 3]); from += l + 3; } }
});
const HEART = (s, z) => { s.circle(-4 * z, -2, 4.6 * z, B[4]); s.circle(4 * z, -2, 4.6 * z, B[4]); s.poly([[-8.5 * z, 0], [8.5 * z, 0], [0, 10 * z]], B[4]); s.rect(-6 * z, -5, 3, 2, N[7]); };
/** What the lens shows of the page. */
function seen(s, what, { look = 0, up = 0, lid = 0, z = 1 } = {}) {
  s.circle(0, 0, R - 1, N[7]);
  if (what === "text") { for (const y of [-9, 0, 9]) { s.rect(-13, y - 2, 11, 4, A[3]); s.rect(2, y - 2, 11, 4, A[3]); } }
  if (what === "heart") HEART(s, z);
  if (what === "swords") for (const way of [-1, 1]) { s.beam(way * -8, 9, way * 9, -10, 4.6, A[3]); s.beam(way * -10, 2, way * -2, 10, 3.4, B[4]); s.line(way * -6, 6, way * 8, -9, A[6]); }
  if (what === "eye") {
    s.circle(0, 0, R - 1, B[3]);
    const h = 9.5 * (1 - lid);
    if (h > 1.5) { s.ellipse(0, 0, 13.5, h, N[7]); s.circle(look, up, Math.min(6.5, h), A[4]); s.circle(look, up, Math.min(3.4, h), A[0]); s.rect(look + 1, up - 4, 2, 2, N[7]); } else s.rect(-12, 0, 24, 2, B[1]);
  }
  // Only what lies inside the ring.
}
function glass(p, x, y, what, how = {}) {
  at(p, x, y, 0, (s) => {
    form(s, (q, c) => q.beam(R * 0.72, R * 0.72, R * 0.72 + 12, R * 0.72 + 12, 7, c), B, { base: 4, hi: 6, lo: 2 });
    s.beam(R * 0.72 - 1, R * 0.72 - 1, R * 0.72 + 3, R * 0.72 + 3, 5, N[5]);
    const was = s.C.slice();
    seen(s, what, how);
    for (let v = -R - 6; v <= R + 6; v += 1) for (let q = -R - 6; q <= R + 6; q += 1) if ((q + 0.5) ** 2 + (v + 0.5) ** 2 > (R - 0.5) ** 2) { const [X, Y] = [Math.floor(s.toX(q + 0.5, v + 0.5)), Math.floor(s.toY(q + 0.5, v + 0.5))]; if (X >= 0 && Y >= 0 && X < s.w && Y < s.h) s.C[Y * s.w + X] = was[Y * s.w + X]; }
    s.ring(0, 0, R + 1, 3, (v, a) => (a < -0.5 && a > -2.7 ? N[7] : a > 0.4 && a < 2.6 ? N[3] : N[5]));
    s.arc(0, 0, R - 4, 1.6, Math.PI + 0.4, Math.PI + 1, N[7]);
  });
}
export const sign = {
  area: "story", groups: ["About"], long: { come: 0.55, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The page rolls down, and the glass swings in.
    halo(g, 0, 0, 34, A, 0.28);
    page(p, 0, key(t, [0, 0.2], [0.15, 1.05, "out"], [0.22, 1]));
    if (k > 2) glass(p, key(t, [0.15, 27], [0.4, -11, "out"], [0.5, -9]), key(t, [0.15, 14], [0.4, -11, "out"], [0.5, -10]), t < 0.4 ? "text" : "heart", { z: 1 });
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 0, 34, A, 0.28);
    page(p);
    const SEE = 1.75;
    const OFF = 2.5;
    // Heart, on to the swords, on to the end of the page, and there is somebody.
    const x = key(t, [0.4, -9], [0.75, 9], [1.2, 9], [SEE, -4], [OFF, -4], [OFF + 0.1, 5, "out"], [2.8, 5], [3.15, -9]);
    const y = key(t, [0.4, -10], [0.75, -4], [1.2, -4], [SEE, 14], [OFF, 14], [OFF + 0.1, -6, "out"], [2.8, -6], [3.15, -10]);
    const what = t < 0.52 || t > 3 ? "heart" : t < 0.64 ? "text" : t < 1.34 ? "swords" : t < 1.52 ? "text" : t < OFF + 0.05 ? "eye" : "text";
    const shake = t > OFF + 0.1 && t < 2.85 ? (Math.floor(k / 2) % 2 ? 1 : -1) : 0;
    const lid = key(t, [1.6, 1], [1.78, 0, "out"], [2.05, 0], [2.1, 1], [2.17, 0], [2.25, 0], [2.3, 1], [2.37, 0]);
    glass(p, x + shake, y, what, { z: t < 0.4 && Math.floor(k / 4) % 2 ? 1.12 : 1, lid, look: t < 1.95 ? key(t, [1.8, -4], [1.92, 4]) : 0, up: t > 1.95 ? -1 : 0 });
    if (t > 1 && t < 1.1) wink(p, 15, -12, 4, N[7], A[6]);
    if (t > OFF + 0.08 && t < 2.8) for (const way of [-1, 0, 1]) p.beam(5 + way * 8 + shake, -26 - (way ? 0 : 2), 5 + way * 10 + shake, -31 - (way ? 0 : 2), 2, B[5]);
  },
  go({ p, g, k }) {
    // The page rolls up, and the glass is put into a pocket.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) page(p, 0, [0.92, 0.6, 0.3, 0.1][k]);
    if (k < 3) pressed(p, 0, 0, [1, 0.8, 0.45][k], [1, 0.8, 0.45][k], (s) => glass(s, -9 + k * 10, -10 + k * 4, "text"));
    gone(p, 14, 2, 36, -20, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 4; page(p, 4); glass(p, -14, -2 + (k % 2), "eye", { look: -5 }); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
