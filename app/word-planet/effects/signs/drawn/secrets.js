import { A, B, form, gone, halo, key, N, pressed, rays, ring, wink } from "./_lib.js";

// Somebody looks through the keyhole, to see whether the coast is clear. Then they see us.
const [X, Y] = [0, 0];
const [HOLE, FOOT] = [-7, 27];
/** The plate of the lock, with a screw above and below. */
function plate(p, tall = 1) {
  pressed(p, X, Y, 1, tall, (q) => {
    form(q, (s, c) => { s.rect(-22, -30, 44, 60, c); s.ellipse(0, -30, 22, 9, c); s.ellipse(0, 30, 22, 9, c); }, A, { base: 4, hi: 6, lo: 2 });
    form(q, (s, c) => { s.rect(-18, -28, 36, 56, c); s.ellipse(0, -28, 18, 7, c); s.ellipse(0, 28, 18, 7, c); }, A, { base: 3, hi: 2, lo: 5, soft: false });
    for (const y of [-31, 32]) { q.circle(0, y, 3, A[1]); q.circle(0, y, 2.2, A[6]); q.line(-2, y + 1, 2, y - 1, A[1]); }
    for (const way of [-1, 1]) for (const y of [-20, 20]) { q.rect(way * 14 - 1, y, 2, 2, A[6]); }
  });
}
const inHole = (x, y) => Math.hypot(x, y - HOLE) < 14.5 || (y >= HOLE && y < FOOT && Math.abs(x) < 4.5 + (y - HOLE) * 0.16);
/** The hole, and the eye behind it. `lid` closes it from above, `x` and `y` are where it looks, `near` is how close it comes. */
function hole(p, { lid = 0, low = 0, x = 0, y = 0, near = 1, small = 0, flap = 0 } = {}) {
  p.shade(-17, HOLE - 17, 17, FOOT + 2, (px, py) => {
    const [qx, qy] = [Math.floor(px) + 0.5, Math.floor(py) + 0.5];
    if (!inHole(qx, qy)) return Math.hypot(qx, qy - HOLE) < 16.5 || (inHole(qx * 0.76, qy - 1) && qy > HOLE) ? A[qx + qy < -8 ? 1 : 7] : 0;
    if (flap > 0 && qy < HOLE - 15 + flap * 50) return A[Math.floor(qx + 50) % 7 === 0 ? 3 : 5];
    const [ex, ey] = [qx, qy - HOLE];
    // The skin around it, and then the ball of the eye.
    const r = 12.5 * near;
    const open = Math.abs(ey) < r * Math.sqrt(Math.max(0, 1 - (ex / (r * 1.25)) ** 2)) * 0.86;
    const upper = -r * 0.86 + lid * r * 1.72;
    if (near < 0.35) return N[0];
    if (Math.hypot(ex / 1.2, ey) > r) return N[0];
    if (!open || ey < upper || ey > r * (1 - low * 0.7)) return near < 0.7 ? N[0] : Math.abs(ey - upper) < 1.6 && open ? B[1] : ey < 0 ? B[4] : B[3];
    const d = Math.hypot(ex - x * 5, ey - y * 4);
    if (Math.hypot(ex - x * 5 + 2.5, ey - y * 4 + 2.5) < 1.7) return N[7];
    if (d < 3.4 - small * 1.5) return N[0];
    if (d < 7 - small) return A[d < 5 ? 5 : 3];
    return N[ey < upper + 2.5 ? 5 : 7];
  });
}
const LONG = 3.6;
export const sign = {
  area: "story", groups: ["Secrets and lies"], long: { come: 0.55, stay: LONG, go: 0.35 },
  come({ p, g, t }) {
    halo(g, 0, 0, 34, A, 0.28);
    const s = key(t, [0, 0.25], [0.14, 1.1, "out"], [0.22, 0.96], [0.28, 1]);
    plate(p, s);
    if (t > 0.18) hole(p, { near: key(t, [0.3, 0.3], [0.5, 1, "out"]), lid: 0.35, low: 0.4 });
    if (t >= 0.15 && t < 0.25) rays(p, 0, 0, 42, 47, 12, A, { sy: 0.9, heat: 6 });
  },
  stay({ p, g, t }) {
    // Left, right, and then straight into our eyes. The cover falls. After a while it is lifted a little.
    const [SEES, SHUT, PEEK] = [1.35, 1.75, 2.6];
    const flap = key(t, [SHUT, 0], [SHUT + 0.12, 1, "in"], [PEEK, 1], [PEEK + 0.15, 0.28], [PEEK + 0.6, 0.28], [LONG - 0.1, 0]);
    halo(g, 0, 0, 34, t > SEES && t < SHUT ? B : A, 0.28);
    const shake = Math.round(ring(t - SHUT - 0.12, 2, 40, 0.3));
    p.tx += shake;
    plate(p);
    const x = key(t, [0.1, 0], [0.25, -1], [0.6, -1], [0.75, 1], [1.15, 1], [SEES - 0.05, 0, "in"], [PEEK, 0], [PEEK + 0.25, -0.8], [PEEK + 0.4, -0.8], [PEEK + 0.55, 0.8], [PEEK + 0.75, 0.8], [LONG, 0]);
    const hit = t >= SEES && t < SHUT + 0.1;
    hole(p, { x, y: t > PEEK && t < LONG - 0.2 ? 0.7 : 0, lid: hit ? 0 : t > 0.66 && t < 0.72 ? 0.9 : 0.35, low: hit ? 0 : 0.4, small: hit ? 1 : 0, near: hit ? 1.12 : 1, flap });
    if (hit && t < SEES + 0.1) rays(p, 0, HOLE, 19, t < SEES + 0.05 ? 24 : 27, 12, B, { heat: 6 });
    if (t > SHUT + 0.12 && t < SHUT + 0.22) rays(p, 0, HOLE, 18, 23, 8, N);
    if (t > SHUT + 0.4 && t < SHUT + 0.55) wink(p, 15, -24, t < SHUT + 0.45 ? 5 : 3, N[7], A[6]);
    p.tx -= shake;
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [34, 32, 22, 0, 0, 0, 0][k], A, 0.28);
    if (k < 4) pressed(p, 0, 0, [1, 0.8, 0.4, 0.1][k], [1, 1.04, 1, 0.9][k], (s) => { plate(s); hole(s, { lid: 1, flap: [0.5, 1, 1, 1][k] }); });
    gone(p, 0, 0, 0, -34, k - 3, A);
  },
};
