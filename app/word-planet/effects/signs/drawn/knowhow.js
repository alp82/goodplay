import { A, at, B, form, gone, halo, key, N, pressed, rays, ring, rush, seg, wink } from "./_lib.js";

// Pin after pin, with feeling. The lock springs open, and behind it hangs a smaller lock.
const [X, Y] = [-12, 9];
const PINS = [-12, -4, 4, 12];
function shackle(p, x, y, w, h, up, open, thick) {
  // Its right leg comes out, and it turns away on the left one.
  const s = open ? 0.62 : 1;
  form(p, (q, c) => {
    const [l, r] = [x - w, x - w + w * 2 * s];
    const m = (l + r) / 2;
    q.arc(m, y - h - up, (r - l) / 2 + thick / 2, thick, Math.PI, Math.PI * 2, c);
    q.rect(l - thick / 2, y - h - up, thick, h + up + 3, c);
    q.rect(r - thick / 2, y - h - up, thick, open ? h * 0.7 : h + up + 3, c);
  }, N, { base: 5, hi: 7, lo: 3 });
}
/** The body, cut open, so that one sees the pins on their springs. */
function lock(p, pins, up, open, turn = 0) {
  shackle(p, X, Y - 14, 13, 13, up, open, 6);
  form(p, (s, c) => { s.rect(X - 22, Y - 15, 44, 35, c); s.rect(X - 21, Y - 16, 42, 37, c); }, A, { base: 4, hi: 7, lo: 2 });
  p.rect(X - 18, Y - 11, 36, 27, N[0]); p.rect(X - 18, Y + 5, 36, 11, A[1]);
  form(p, (s, c) => s.rect(X - 18, Y + 6, 37, 9, c), B, { base: turn ? 5 : 3, hi: turn ? 7 : 5, lo: 1, soft: false });
  p.rect(X - 17, Y + 9, 36, 3, N[0]);
  for (const [q, x] of PINS.entries()) {
    const h = Math.round(pins[q] * 7);
    for (let y = Y - 11; y < Y - 3 - h; y += 2) p.rect(X + x - 2 + (((y - Y) / 2) % 2 ? 1 : 0), y, 4, 1, N[4]);
    p.rect(X + x - 2, Y - 3 - h, 5, 8, pins[q] > 0.95 ? N[7] : N[5]); p.rect(X + x + 2, Y - 3 - h, 1, 8, N[3]);
    p.rect(X + x - 2, Y + 5 - h, 5, 4, B[pins[q] > 0.95 ? 7 : 5]); p.rect(X + x - 1, Y + 9 - h, 3, 1, B[3]);
  }
}
/** A hook on a handle. Its point is at (x, y). */
function pick(p, x, y, a = 0) {
  at(p, x, y, a, (s) => {
    s.line(0, 0, 2, 3, N[7]); s.rect(2, 3, 27, 2, N[6]); s.rect(2, 4, 27, 1, N[4]);
    form(s, (d, c) => d.beam(30, 4, 38, 4, 6, c), B, { base: 4, hi: 6, lo: 2 });
  });
}
function small(p, x, y, s = 1) {
  pressed(p, x, y, s, s, (d) => {
    shackle(d, x, y - 5, 5, 5, 0, false, 3);
    form(d, (q, c) => q.rect(x - 9, y - 6, 18, 15, c), B, { base: 4, hi: 7, lo: 2 });
    d.circle(x, y, 2, N[0]); d.rect(x - 1, y, 2, 5, N[0]);
  });
}
export const sign = {
  area: "brains", groups: ["Know-how"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // It snaps shut, and the pick is already on its way.
    halo(g, 0, 0, 36, A, 0.28);
    const s = key(t, [0, 0.4], [0.14, 1.1, "out"], [0.22, 1]);
    pressed(p, X, Y, s, s, (q) => lock(q, [0, 0, 0, 0], t < 0.2 ? 6 : 0, t < 0.2));
    if (t >= 0.2 && t < 0.3) rays(p, X, Y - 16, 14, t < 0.25 ? 20 : 23, 9, N, { turn: Math.PI });
    if (t > 0.3) pick(p, key(t, [0.3, 14], [0.5, X + 7, "out"]), Y + 9);
  },
  stay({ p, g, t }) {
    const STEP = 0.3;
    const OPEN = 1.45;
    const SHUT = 2.65;
    const e = t - OPEN;
    halo(g, 0, 0, 36, e >= 0 && e < 0.1 ? B : A, e >= 0 && e < 0.1 ? 0.5 : 0.28);
    const at0 = (q) => 0.25 + (3 - q) * STEP;
    const pins = PINS.map((_, q) => (t < SHUT ? key(t, [at0(q), 0], [at0(q) + 0.1, 1.15, "out"], [at0(q) + 0.16, 1]) : 0));
    const next = Math.max(0, Math.min(3, 3 - Math.floor((t - 0.25 + 0.12) / STEP)));
    const px = t < 0.13 ? X + 7 : X + PINS[next];
    const opens = t >= OPEN && t < SHUT;
    // The door in front swings away, and there it is.
    const door = key(t, [OPEN + 0.12, 1], [OPEN + 0.35, 0.12, "io"], [SHUT - 0.15, 0.12], [SHUT, 1, "in"]);
    if (door > 0.98) lock(p, pins, key(t, [OPEN, 0], [OPEN + 0.08, 8, "out"], [SHUT, 8], [SHUT + 0.08, 0, "in"]), opens, opens);
    else {
      shackle(p, X, Y - 14, 13, 13, 8, true, 6);
      form(p, (s, c) => s.rect(X - 22, Y - 16, 44, 37, c), A, { base: 2, hi: 4, lo: 1 });
      p.rect(X - 19, Y - 13, 38, 31, N[0]);
      if (door < 0.6) small(p, X + 1, Y + 3 + Math.round(ring(t - OPEN - 0.45, 1.6, 26, 0.4)), key(t, [OPEN + 0.2, 0.4], [OPEN + 0.42, 1.15, "out"], [OPEN + 0.5, 1]));
      pressed(p, X - 22, Y, Math.max(0.1, door), 1.02, (s) => { form(s, (d, c) => d.rect(X - 22, Y - 16, 44, 37, c), A, { base: 4, hi: 7, lo: 2 }); for (const [u, v] of [[-18, -12], [15, -12], [-18, 15], [15, 15]]) s.rect(X + u, Y + v, 3, 3, A[2]); });
      if (t > OPEN + 0.5 && t < OPEN + 0.75) wink(p, X + 7, Y - 4, t < OPEN + 0.65 ? 5 : 3, N[7], B[6]);
    }
    if (t < OPEN) { const v = pins[next]; pick(p, px, Y + 9 - Math.round(Math.min(1, v) * 6), v * 0.05); }
    else {
      // The pick stops, looks, and comes back smaller steps.
      const back = key(t, [OPEN, X - 12], [OPEN + 0.2, X + 20, "out"], [2.2, X + 20], [2.35, X + 24], [3, X + 7]);
      pick(p, back, Y + 9, key(t, [OPEN, 0], [OPEN + 0.2, -0.18, "out"], [OPEN + 0.6, -0.18], [OPEN + 0.75, 0.32, "back"], [2.3, 0.32], [2.5, 0]));
    }
    for (let q = 0; q < 4; q += 1) { const v = t - at0(q) - 0.05; if (v >= 0 && v < 0.1) wink(p, X + PINS[q], Y - 16, v < 0.05 ? 4 : 2, N[7], B[6]); }
    if (e >= 0 && e < 0.12) rays(p, X, Y - 24, 18, e < 0.05 ? 24 : 27, 11, N, { turn: Math.PI, sy: 0.8 });
    if (seg(t, OPEN + 0.85, OPEN + 0.86) && t < SHUT - 0.1) for (const q of [0, 1, 2]) p.rect(X + 26 + q * 4, Y - 12, 2, 2, N[7]);
  },
  go({ p, g, k }) {
    // The key to everything: a twist, and it is not there.
    halo(g, 0, 0, [36, 32, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) return pressed(p, X, Y, [0.7, 0.3, 0.1][k], [1.04, 1.1, 1][k], (s) => lock(s, [1, 1, 1, 1], 8, true, 1));
    p.rect(X - 1, Y - [18, 9, 3, 0][k - 3], 1, [36, 18, 6, 0][k - 3], N[7]);
    wink(p, X, Y, [6, 9, 4, 2][k - 3], N[7], A[6]);
    if (k < 6) gone(p, 14, Y + 12, 38, Y + 18, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2;
    lock(p, [k % 2, 1, 1 - (k % 2), 1], 0, false); pick(p, X + 4, Y + 6);
    p.tx += 2;
    rush(p, g, k, n, { long: 26, stretch: 1.03 });
  },
};
