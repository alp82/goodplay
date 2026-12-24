import { A, at, B, dust, form, gone, halo, hash, key, M, N, pressed, rays, rush, seg, smoke, TAU, wink } from "./_lib.js";

// Somebody pushes a boulder up a mountain. At the top they cheer, and the boulder has other plans.
const FOOT = [-27, 25];
const TOP = [20, -5];
const on = (u) => [FOOT[0] + (TOP[0] - FOOT[0]) * u, FOOT[1] + (TOP[1] - FOOT[1]) * u];
const SLOPE = Math.atan2(TOP[1] - FOOT[1], TOP[0] - FOOT[0]);
function hill(p) {
  form(p, (s, c) => s.poly([[FOOT[0] - 8, 27], [FOOT[0], FOOT[1]], [TOP[0] - 3, TOP[1]], [TOP[0] + 12, TOP[1]], [TOP[0] + 16, 9], [TOP[0] + 15, 16], [TOP[0] + 20, 27]], c), A, { base: 3, hi: 5, lo: 1 });
  // Ledges in the light, cracks in the shadow.
  p.poly([[TOP[0] + 5, TOP[1] + 2], [TOP[0] + 11, TOP[1] + 1], [TOP[0] + 15, 9], [TOP[0] + 14, 16], [TOP[0] + 18, 26], [TOP[0] + 6, 26], [TOP[0] + 9, 12]], A[2]);
  for (const [x, y, l] of [[-10, 18, 7], [4, 11, 8], [-2, 22, 9], [12, 19, 6]]) { p.rect(x, y, l, 1, A[5]); p.rect(x + 1, y + 1, l, 1, A[2]); }
  // A flag stands up there, just to mock them.
  p.rect(TOP[0] + 9, TOP[1] - 15, 1, 15, N[5]);
}
const flag = (p, k) => { for (let q = 0; q < 9; q += 1) { const y = Math.round(Math.sin(q * 0.9 - k * 0.8) * 1.1); p.rect(TOP[0] + 10 + q, TOP[1] - 15 + y, 1, 6 - Math.floor(q / 4), B[q % 4 === 3 ? 3 : 5]); } };
const R = 9.500;
function boulder(p, x, y, a) {
  form(p, (s, c) => s.poly(Array.from({ length: 11 }, (_, k) => { const b = a + (k / 11) * TAU; const r = R * (0.93 + hash(k, 4) * 0.14); return [x + Math.cos(b) * r, y + Math.sin(b) * r]; }), c), N, { base: 4, hi: 7, lo: 2 });
  for (const [b, r, l] of [[0.3, 5, 4], [2.4, 4, 5], [4.4, 6, 3]]) { const [cx, cy] = [x + Math.cos(a + b) * r, y + Math.sin(a + b) * r]; p.line(cx, cy, cx + Math.cos(a + b + 1) * l, cy + Math.sin(a + b + 1) * l, N[2]); }
}
/** The hero, feet at (x, y): a big head with a headband whose ends fly. */
function man(p, x, y, pose, k) {
  at(p, x, y, pose === "push" ? SLOPE * 0.4 : 0, (s) => {
    if (pose === "flat") { form(s, (q, c) => q.rect(-10, -5, 15, 5, c), B, { base: 4 }); s.ellipse(9, -2, 6, 3, N[7]); s.rect(9, -5, 2, 6, B[5]); s.beam(-10, -2, -15, -1, 3, B[2]); s.line(12, -3, 12, -1, N[0]); return; }
    const leg = [[-5, 3], [-1, 0], [3, -5], [0, 4]][k % 4];
    const lean = pose === "push" ? 6 : pose === "run" ? 4 : 0;
    const wide = pose === "cheer" ? 0.5 : 1;
    s.beam(-1, -8, leg[0] * wide - 2, -1, 3.600, B[2]); s.beam(2, -8, leg[1] * wide + 2, -1, 3.600, B[3]);
    if (pose === "cheer") for (const way of [-1, 1]) s.beam(way * 3, -14, way * 9, -22 - ((k + (way > 0 ? 1 : 0)) % 2) * 2, 2.6, N[6]);
    form(s, (q, c) => q.beam(0, -8, lean, -15, 9, c), B, { base: 4, hi: 6, lo: 2 });
    if (pose === "push") { s.beam(lean, -15, lean + 10, -18, 2.6, N[6]); s.beam(lean, -12, lean + 10, -11, 2.6, N[5]); }
    else if (pose !== "cheer") { s.beam(lean, -14, lean - 7, -11, 2.6, N[5]); s.beam(lean, -14, lean + 7, -17, 2.6, N[6]); }
    const [hx, hy] = [lean + 1, -23];
    form(s, (q, c) => q.circle(hx, hy, 6, c), N, { base: 7, hi: 7, lo: 4 });
    s.poly([[hx - 6, hy - 2], [hx - 4, hy - 6], [hx, hy - 8], [hx + 5, hy - 5], [hx + 5, hy - 3]], M[2]);
    s.rect(hx - 6, hy - 3, 12, 3, B[5]);
    for (const q of [0, 1]) s.line(hx - 6, hy - 2 + q, hx - 11, hy - 3 + q * 3 + (k % 2), B[q ? 4 : 6]);
    s.rect(hx + 3, hy, 1, 3, N[0]); s.rect(hx, hy, 1, 3, N[0]);
    if (pose === "cheer") s.rect(hx, hy + 4, 4, 1, N[0]);
  });
}
/** Where the boulder lies when it touches the slope at `u`. */
const rolls = (u) => { const [x, y] = on(u); return [x + Math.sin(SLOPE) * R, y - Math.cos(SLOPE) * R]; };
const spot = (u) => { const [x, y] = on(u); return [x - 18.5, Math.min(26, y + 10)]; };
export const sign = {
  area: "action", groups: ["Challenge"], shift: [4, 0], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The mountain grows out of nothing, and the boulder falls onto its foot.
    halo(g, 0, 0, 34, A, 0.24);
    const s = key(t, [0, 0.35], [0.15, 1.1, "out"], [0.22, 1]);
    pressed(p, 0, 27, key(t, [0, 0.8], [0.15, 1]), s, (q) => { hill(q); flag(q, k); });
    const [x, y] = rolls(0.24);
    if (k > 2) boulder(p, x, key(t, [0.13, y - 34], [0.3, y, "in"], [0.36, y - 3, "out"], [0.42, y, "in"]), 0);
    if (k > 6) { const [mx, my] = spot(0.24); man(p, key(t, [0.33, mx - 12], [0.48, mx]), key(t, [0.33, 27], [0.48, my]), k > 8 ? "push" : "run", k); }
    if (t >= 0.3) dust(p, x, y + 8, t - 0.3, { wide: 14, r: 4, long: 0.25 });
  },
  stay({ p, g, t, k }) {
    const UP = 1.45;
    const TIPS = 1.95;
    const DOWN = 2.35;
    // Four pushes, and after each the boulder gives a little back.
    const u = key(t, [0, 0.24], [0.28, 0.42, "out"], [0.4, 0.38], [0.68, 0.62, "out"], [0.8, 0.57], [1.1, 0.8, "out"], [1.2, 0.76], [UP, 1, "out"], [TIPS, 0.985], [DOWN, 0.09, "in"], [DOWN + 0.1, 0.12, "out"], [2.75, 0.24], [3, 0.24]);
    halo(g, 0, 0, 34, A, 0.24);
    hill(p);
    flag(p, Math.floor(k / 2));
    let [x, y] = rolls(u);
    if (t > UP && t < TIPS) x += Math.round(Math.sin((t - UP) * 20) * 1.4);
    const [mx, my] = spot(t < UP ? u : 1);
    const hit = TIPS + 0.11;
    const drawMan = () => {
      if (t < UP) man(p, mx, my, "push", Math.floor(k / 2));
      else if (t < hit) man(p, mx, my, "cheer", Math.floor(k / 2));
      else if (t < DOWN + 0.1) at(p, mx, my, SLOPE, (s) => man(s, 0, 0, "flat", 0));
      else {
        // Up again, and after it.
        const v = seg(t, DOWN + 0.1, 2.85);
        const [ax, ay] = spot(1 - v * 0.76);
        man(p, ax, ay - (v < 0.2 ? Math.sin((v / 0.2) * Math.PI) * 7 : 0), t < 2.85 ? "run" : "push", Math.floor(k / 1.5));
      }
    };
    if (t >= TIPS && t < DOWN) { drawMan(); boulder(p, x, y, u * 7); } else { boulder(p, x, y, u * 7); drawMan(); }
    if (t < UP && k % 8 < 4) p.rect(mx - 6, my - 28 - (k % 8), 1, 3, N[6]);
    if (t >= TIPS + 0.1 && t < DOWN) for (const q of [6, 0, -6]) p.line(x + 11 - q * 0.2, y + q - 5, x + 20 - q * 0.2, y + q - 10, A[6]);
    const e = t - DOWN;
    if (e >= 0 && e < 0.1) rays(p, x - 4, y + 8, 7, 14, 8, N);
    dust(p, x, y + 8, e, { wide: 16, r: 5, long: 0.4 });
    if (t > UP && t < TIPS && k % 4 < 2) wink(p, x - 14, y - 12, 2, N[7], A[6]);
  },
  go({ p, g, k }) {
    // All of it breaks down, and the flag flies away.
    halo(g, 0, 0, 34, A, [0.26, 0.24, 0.2, 0, 0, 0, 0][k]);
    if (k < 3) {
      pressed(p, 0, 27, [1.02, 1.08, 1.12][k], [0.92, 0.55, 0.2][k], (s) => { hill(s); const [x, y] = rolls(0.24); boulder(s, x, y, 0); man(s, ...spot(0.24), "cheer", k); });
      if (k > 0) dust(p, 0, 27, k * 0.08, { wide: 34, r: 7, many: 4 });
    } else smoke(p, 0, 26, (k - 2) / 4.5, { many: 9, wide: 52, rise: 14, r: 6 });
    if (k > 0) gone(p, TOP[0] + 8, -14 + 0, TOP[0] + 14, -30, k - 1, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.28);
    at(p, -4, 0, 0, (s) => { hill(s); flag(s, k); const [x, y] = rolls(0.55); boulder(s, x, y, -k * 1.25); man(s, ...spot(0.55), "push", k); });
    rush(p, g, k, n, { long: 30, stretch: 1.02 });
  },
};
