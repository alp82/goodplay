import { A, at, B, form, gone, halo, key, M, N, pressed, ring, rush, smoke, wink } from "./_lib.js";

// A typewriter that writes whatever it is told: a romance, a murder, a journey to the stars. The last one takes off by itself.
const TOP = 6;
/** A typed page, its foot at (x, y): what it tells is a picture. */
function sheet(p, x, y, a, what, far = 1) {
  at(p, x, y, a, (s) => {
    form(s, (q, c) => q.rect(-12, -32 * far, 24, 32 * far, c), N, { base: 6, hi: 7, lo: 4, soft: false });
    if (far > 0.35) s.rect(-9, -32 * far + 3, 11, 2, A[3]);
    const y0 = -32 * far + 18;
    if (y0 > -7 && far < 0.8) return;
    if (what === "heart") { s.circle(-4, y0 - 3, 4.6, B[4]); s.circle(4, y0 - 3, 4.6, B[4]); s.poly([[-8.5, y0 - 1], [8.5, y0 - 1], [0, y0 + 9]], B[4]); s.rect(-6, y0 - 5, 3, 2, N[7]); }
    if (what === "dagger") { s.poly([[-3, y0 - 4], [3, y0 - 4], [3, y0 + 5], [0, y0 + 10], [-3, y0 + 5]], A[4]); s.rect(-1, y0 - 4, 1, 11, A[6]); s.rect(-7, y0 - 6, 14, 3, A[2]); s.rect(-1, y0 - 12, 3, 6, A[2]); s.circle(5, y0 + 9, 1.8, B[4]); }
    if (what === "rocket") rocket(s, 0, y0);
  });
}
function rocket(s, x, y) { s.poly([[x - 4, y + 5], [x - 5, y - 3], [x, y - 11], [x + 5, y - 3], [x + 4, y + 5]], A[4]); s.poly([[x - 4, y - 5], [x, y - 11], [x + 4, y - 5]], B[4]); for (const w of [-1, 1]) s.poly([[x + w * 4, y], [x + w * 9, y + 7], [x + w * 4, y + 6]], B[4]); s.circle(x, y - 1, 2, N[7]); }
/** The machine. `tap` is the key that is down, `way` how far its carriage has gone. */
function machine(p, tap = -1, way = 0, paper = null) {
  // The roller, then the paper that comes out of it, then the body in front.
  form(p, (s, c) => { s.rect(-26 + way, TOP - 4, 52, 8, c); s.rect(-30 + way, TOP - 3, 4, 6, c); s.rect(26 + way, TOP - 3, 4, 6, c); }, N, { base: 3, hi: 5, lo: 1, soft: false });
  if (paper) paper();
  form(p, (s, c) => s.rect(-27 + way, TOP, 54, 5, c), N, { base: 4, hi: 6, lo: 2, soft: false });
  form(p, (s, c) => s.poly([[-24, TOP + 5], [24, TOP + 5], [27, TOP + 14], [35, TOP + 30], [-35, TOP + 30], [-27, TOP + 14]], c), B, { base: 4, hi: 6, lo: 1 });
  p.poly([[-10, TOP + 5], [10, TOP + 5], [6, TOP + 12], [-6, TOP + 12]], A[1]);
  if (tap >= 0) p.beam(0, TOP + 12, (tap % 5 - 2) * 0.6, TOP + 1, 2, N[7]);
  for (let row = 0; row < 3; row += 1) for (let q = 0; q < 6 + row; q += 1) { const x = Math.round((q - (5 + row) / 2) * 8); const y = TOP + 16 + row * 5; const isDown = tap === (row * 5 + q); p.rect(x - 2, y + (isDown ? 1 : 0), 5, 3, N[isDown ? 5 : 7]); p.rect(x - 2, y + 3, 5, 1, B[1]); }
}
const KINDS = ["heart", "dagger", "rocket"];
const LONG = 1.05;
// Where finished pages stand: behind the machine, to the left and to the right.
const LEFT = [-27, 6, -0.36];
const RIGHT = [27, 6, 0.36];
export const sign = {
  area: "story", groups: ["Kinds of story"], long: { come: 0.55, stay: LONG * 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The machine drops, rings, and two stories are written before one can look.
    halo(g, 0, 0, 34, A, 0.28);
    const s = key(t, [0, 0.7], [0.1, 0.82], [0.2, 1.05, "out"], [0.26, 1]);
    const out = (from) => key(t, [from, 0], [from + 0.14, 1.1, "out"], [from + 0.2, 1]);
    for (const [q, n] of [[LEFT, 0], [RIGHT, 1]]) { const u = out(0.14 + n * 0.1); if (u > 0) sheet(p, q[0] * u, q[1] + 10 * (1 - u), q[2] * u, n ? "dagger" : "rocket"); }
    pressed(p, 0, TOP + 30, 2 - s, s, (q) => machine(q, k % 16, 0, t > 0.3 ? () => sheet(q, 0, TOP + 2, 0, "heart", key(t, [0.3, 0.1], [0.5, 1, "out"])) : null), { dy: key(t, [0, -10], [0.1, 0, "in"]) });
  },
  stay({ p, g, t, k }) {
    const n = Math.min(2, Math.floor(t / LONG + 1e-6));
    const e = t - n * LONG;
    halo(g, 0, 0, 34, A, 0.28);
    // One is finished in the machine, one stands left, one right. It is torn out, and pushes the others on.
    const [now, old, last] = [KINDS[n], KINDS[(n + 1) % 3], KINDS[(n + 2) % 3]];
    const TEAR = 0.3;
    const u = key(e, [TEAR, 0], [TEAR + 0.2, 1, "out"]);
    const down = key(e, [TEAR, 0], [TEAR + 0.12, 34, "in"]);
    if (down < 34) sheet(p, RIGHT[0], RIGHT[1] + down, RIGHT[2], old);
    const w = key(e, [TEAR, 0], [TEAR + 0.22, 1]);
    sheet(p, LEFT[0] + (RIGHT[0] - LEFT[0]) * w, LEFT[1] + Math.sin(w * Math.PI) * 6, LEFT[2] + (RIGHT[2] - LEFT[2]) * w, last);
    // The rocket has not understood that it is only drawn.
    const isFlying = now === "rocket";
    if (u > 0) {
      const v = isFlying ? key(e, [TEAR, 0], [TEAR + 0.4, 1, "line"]) : u;
      const [x, y, a] = [LEFT[0] * v, LEFT[1] - Math.sin(v * Math.PI) * (isFlying ? 14 : 8) - (1 - v) * 4, LEFT[2] * v + (v === 1 ? ring(e - (isFlying ? 0.7 : 0.5), 0.12, 26, 0.3) : 0)];
      if (isFlying && v < 1) at(p, x, y, a, (s) => { s.poly([[-6, 0], [6, 0], [k % 4 < 2 ? 2 : -2, 15]], B[5]); s.poly([[-3, 0], [3, 0], [0, 8]], N[7]); });
      sheet(p, x, y, a, now);
    }
    // The keys hammer, the carriage runs, and the next one is there.
    const isTyping = e > 0.48 && e < 0.98;
    const beat = Math.floor(k / 3);
    const tap = isTyping ? [3, 11, 7, 14, 1, 9][beat % 6] : -1;
    const next = Math.floor(key(e, [0.48, 0], [0.98, 4, "line"])) / 4;
    const shake = isTyping ? (beat % 2 ? 1 : 0) : 0;
    machine(p, tap, isTyping ? Math.round((next - 0.5) * -9) : 0, () => { if (u === 0) sheet(p, 0, TOP + 2 - (e > TEAR - 0.1 ? 2 : 0), 0, now); else if (next > 0) sheet(p, isTyping ? Math.round((next - 0.5) * -9) : 0, TOP + 2 + shake, 0, KINDS[(n + 1) % 3], Math.max(0.16, next)); });
    if (e > 0.98 || e < 0.08) wink(p, 27, TOP - 7, e > 0.98 ? 5 : 3, N[7], M[6]);
  },
  go({ p, g, k }) {
    // All pages at once fly up, and the machine is closed.
    halo(g, 0, 0, [34, 30, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) for (const [q, what] of [[LEFT, "rocket"], [RIGHT, "dagger"], [[0, 0, 0], "heart"]]) pressed(p, q[0], -10, 1 - k * 0.3, 1 - k * 0.3, (s) => sheet(s, q[0] * (1 + k * 0.1), q[1] - k * 9, q[2] * (1 + k), what));
    if (k < 3) pressed(p, 0, TOP + 30, [1.03, 1.08, 1.1][k], [0.94, 0.55, 0.2][k], (s) => machine(s));
    if (k === 3) smoke(p, 0, 34, 0.4, { many: 5, wide: 44, rise: 5, r: 4 });
    gone(p, 0, -10, 20, -38, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, A, 0.3);
    p.tx -= 5; sheet(p, -25, 6, -0.34, "rocket"); sheet(p, 25, 6, 0.34, "dagger"); machine(p, k * 3, 0, () => sheet(p, 0, TOP + 2 - (k % 2), 0, "heart")); p.tx += 5;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
