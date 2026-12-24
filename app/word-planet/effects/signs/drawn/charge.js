import { A, at, B, ball, dust, eyes, form, gone, halo, key, M, N, pressed, puff, rays, ring, rush, wink } from "./_lib.js";

// The chair of the boss, large and heavy, with its back to us. It turns around, and somebody very small sits in it, who stamps whatever comes. When nobody looks the chair is there for spinning.
const GROUND = 34;
/** What stays while the rest turns: the pole and five feet on wheels. */
function foot(p, roll = 0) {
  p.rect(-3, 17, 6, 10, N[4]);
  p.rect(-3, 17, 2, 10, N[6]);
  form(p, (s, c) => { s.beam(0, 26, -22, 30, 5, c); s.beam(0, 26, 22, 30, 5, c); s.beam(0, 25, 0, 31, 5, c); }, N, { base: 4, hi: 6, lo: 2 });
  for (const [k, x] of [-22, 0, 22].entries()) { p.circle(x, GROUND, 3.2, N[1]); p.rect(x - 1 + ((k + roll) % 2), GROUND - 2, 2, 2, N[6]); }
}
const BACK = [[-24, -36], [-17, -45], [17, -45], [24, -36], [26, 10], [-26, 10]];
const knobs = (p, tone) => { for (let r = 0; r < 4; r += 1) for (let k = -1; k <= 1; k += 1) { const x = k * 12 + (r % 2 ? 6 : 0); if (Math.abs(x) < 15) { p.rect(x - 1, -35 + r * 10, 3, 2, B[0]); p.rect(x - 1, -36 + r * 10, 2, 1, B[tone]); } } };
function arms(p) {
  for (const w of [-1, 1]) { form(p, (s, c) => s.rect(w > 0 ? 28 : -31, -2, 3, 14, c), N, { base: 3, soft: false }); form(p, (s, c) => s.rect(w > 0 ? 24 : -34, -9, 10, 7, c), B, { base: 5 }); }
}
function behind(p) {
  arms(p);
  form(p, (s, c) => { s.rect(-22, 8, 44, 10, c); }, B, { base: 2, hi: 3, lo: 1 });
  form(p, (s, c) => s.poly(BACK, c), B, { base: 4, hi: 7, lo: 2 });
  knobs(p, 6);
}
function aside(p) {
  // From the side it is a thin back, a seat, and feet that stick out.
  form(p, (s, c) => { s.poly([[-14, -44], [-7, -45], [-5, 8], [18, 8], [20, 18], [-12, 18]], c); }, B, { base: 4, hi: 7, lo: 2 });
  p.beam(4, 5, 22, 4, 4, N[2]);
  ball(p, 0, -13, 7, 8, A, { base: 5 });
  form(p, (s, c) => s.rect(-5, -5, 9, 12, c), N, { base: 6 });
  form(p, (s, c) => s.rect(-6, -8, 22, 6, c), B, { base: 5 });
}
/** The hand with the stamp, over the paper on the arm of the chair. `y` is how high it is. */
function stamp(p, x, y) {
  form(p, (s, c) => { s.rect(x - 1, y - 9, 4, 8, c); s.poly([[x - 3, y - 3], [x + 4, y - 3], [x + 7, y + 2], [x - 6, y + 2]], c); }, M, { base: 4, hi: 7, lo: 2, soft: false });
  p.rect(x - 6, y + 2, 13, 2, B[6]);
}
function sheet(p, x, y, a) {
  at(p, x, y, a, (s) => { form(s, (q, c) => q.rect(-7, -8, 14, 16, c), N, { base: 7, hi: 7, lo: 5, soft: false }); s.beam(-4, 1, -1, 4, 2.6, B[4]); s.beam(-1, 4, 4, -4, 2.6, B[4]); });
}
/** Seen from the front, with whoever sits in it. */
function front(p, { y = -30, look = 0, up = 0, how = "", kick = 0, hop = 0, has = true } = {}) {
  form(p, (s, c) => s.poly(BACK, c), B, { base: 4, hi: 7, lo: 2 });
  form(p, (s, c) => { s.poly([[-17, -34], [-12, -39], [12, -39], [17, -34], [19, 8], [-19, 8]], c); }, B, { base: 2, hi: 1, lo: 3, soft: false });
  knobs(p, 4);
  form(p, (s, c) => s.poly([[-26, 6], [26, 6], [29, 18], [-29, 18]], c), B, { base: 4, hi: 7, lo: 2 });
  arms(p);
  if (has) { p.rect(23, -11, 13, 2, N[7]); p.rect(24, -12, 12, 1, N[5]); }
  const b = -hop;
  // Its feet don't reach the edge of the seat.
  for (const [k, x] of [-6, 2].entries()) { const f = kick ? (k ? kick : -kick) : 0; p.rect(x, 7 + b, 4, 7 + f, N[1]); form(p, (s, c) => s.rect(x - 1, 13 + b + f, 6, 4, c), M, { base: 2, hi: 4, lo: 1, soft: false }); }
  form(p, (s, c) => s.poly([[-6, -6 + b], [6, -6 + b], [8, 8 + b], [-8, 8 + b]], c), N, { base: 6, hi: 7, lo: 4 });
  form(p, (s, c) => s.poly([[-2, -5 + b], [2, -5 + b], [4, 5 + b], [0, 9 + b], [-4, 5 + b]], c), B, { base: 3, hi: 5, lo: 1, soft: false });
  const isUp = how === "whee";
  if (isUp) { p.beam(-7, -3 + b, -17, -17 + b, 4, N[6]); ball(p, -18, -19 + b, 3, 3, A, { base: 5 }); p.beam(7, -3 + b, 17, -17 + b, 4, N[6]); ball(p, 18, -19 + b, 3, 3, A, { base: 5 }); }
  else { p.beam(-7, -3 + b, -13, 5 + b, 4, N[5]); ball(p, -13, 6 + b, 2.4, 2.4, A, { base: 5 }); }
  ball(p, 0, -14 + b, 11, 9, A, { base: 5 });
  // What is left of the hair, and the glasses.
  for (const w of [-1, 1]) { p.rect(w > 0 ? 9 : -11, -17 + b, 3, 6, M[1]); p.rect(w > 0 ? 9 : -10, -19 + b, 2, 2, M[1]); }
  eyes(p, 0, -14 + b, { gap: 4, look, up, happy: isUp, shut: how === "shut" });
  if (!isUp) { p.beam(7, -3 + b, 28, y - 1, 4, N[6]); p.beam(7, -5 + b, 26, y - 3, 1, N[7]); stamp(p, 29, y + 6); ball(p, 30, y - 3, 3, 3, A, { base: 5 }); }
}
/** Turned by so many full rounds. */
function chair(p, u, how = {}) {
  const c = Math.cos(u * Math.PI * 2);
  foot(p);
  if (Math.abs(c) < 0.38) return pressed(p, 0, 0, Math.sin(u * Math.PI * 2) > 0 ? 1 : -1, 1, aside);
  pressed(p, 0, 0, Math.abs(c) > 0.94 ? 1 : Math.abs(c), 1, (s) => (c > 0 ? front(s, how) : behind(s)));
}
const [ONE, TWO, SPIN, END] = [0.3, 0.9, 1.5, 2.5];
export const sign = {
  area: "building", groups: ["In charge of"], long: { come: 0.75, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    halo(g, 0, 0, 34, A, 0.26);
    // It stands there with its back to us, and lets us wait a moment.
    const big = key(t, [0, 0.3], [0.12, 1, "out"]);
    const lift = key(t, [0, 16], [0.06, 18], [0.14, 0, "in"]);
    const u = key(t, [0.42, 0.5], [0.72, 1, "io"]);
    if (t < 0.12) pressed(p, 0, GROUND, big, big, (s) => chair(s, 0.5), { dy: -lift * (1 - big) });
    else if (t < 0.18) pressed(p, 0, GROUND, 1.06, 0.92, (s) => chair(s, 0.5));
    else chair(p, u);
    dust(p, 0, GROUND, t - 0.14, { wide: 26, r: 4, long: 0.3 });
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 0, 34, A, 0.26);
    if (t >= SPIN && t < END) {
      // Nobody looks. Two rounds.
      const u = key(t, [SPIN, 0], [SPIN + 0.15, 0.06], [END, 2, "out"]);
      chair(p, u, { how: "whee", kick: k % 4 < 2 ? 2 : -2, has: false });
      if (t < END - 0.25) for (const [x, y, w] of [[-44, -22, 9], [38, -4, 10], [-46, 6, 7]]) p.rect(x + ((k * 3) % 5), y, w, 1, N[6]);
      return;
    }
    const hits = [ONE, TWO];
    let y = -30;
    for (const at0 of hits) if (t > at0 - 0.1 && t < at0 + 0.3) y = key(t, [at0 - 0.1, -30], [at0 - 0.04, -34], [at0, -20, "in"], [at0 + 0.14, -20], [at0 + 0.28, -30, "out"]);
    const last = t >= END ? t - END : -1;
    const hop = hits.reduce((sum, h) => sum + Math.max(0, ring(t - h, 2, 24, 0.16)), 0);
    if (last >= 0) {
      // As if nothing had been.
      chair(p, 0, { look: last < 0.3 ? [-1, 1, 0][Math.floor(last * 10) % 3] : 0, how: last > 0.42 && last < 0.52 ? "shut" : "", y: key(last, [0, -24], [0.3, -30]) });
      if (last < 0.3) wink(p, -20 + last * 20, -34, 2, N[7], A[6]);
      return;
    }
    const slyly = t > TWO + 0.32;
    chair(p, 0, { y, hop, look: slyly ? (t < SPIN - 0.14 ? -1 : 1) : t < 0.1 ? 0 : 1, up: slyly ? 0 : 1 });
    for (const [q, h] of hits.entries()) {
      const e = t - h;
      if (e >= 0 && e < 0.12) rays(p, 30, -11, 9, 15, 7, N, { turn: Math.PI, sy: 0.7 });
      // Done. It goes up, and away.
      const f = (e - 0.16) / 0.5;
      if (f > 0 && f < 1) { const s = 1 - Math.max(0, f - 0.7) * 3; if (s > 0.25) pressed(p, 34 + 10 * f, -14 - 24 * f + 10 * f * f, s, s, (z) => sheet(z, 34 + 10 * f, -14 - 24 * f + 10 * f * f, 0.25 + f * (q ? 1.1 : 0.7))); }
    }
  },
  go({ p, g, k }) {
    // It shows us its back again, and it is gone.
    halo(g, 0, 0, [34, 30, 20, 0, 0, 0, 0][k], A, 0.25);
    if (k === 0) chair(p, 0.25);
    if (k === 1) chair(p, 0.5);
    if (k === 2) pressed(p, 0, GROUND, 0.5, 0.35, (s) => chair(s, 0.5));
    if (k < 5) puff(p, -10, GROUND - 3, 5, (k + 1) / 6, N, 5);
    gone(p, 0, 6, 26, -30, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 4;
    at(p, 0, 0, -0.08, (s) => { foot(s, k); front(s, { how: "whee", kick: k % 2 ? 2 : -2, has: false, hop: k % 2 }); });
    p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.02 });
  },
};
