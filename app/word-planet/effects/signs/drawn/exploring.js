import { A, at, B, dust, eyes, form, gone, halo, hash, key, M, N, puff, ring, rush, shine, wink } from "./_lib.js";

// Somebody walks through the dark with a lantern, and out of it come ruins, one after the other. One of the stones blinks.
const GROUND = 28;
const LONG = 96;
const [LX, LY] = [2, 0];
/** Things on the way: where, and how they look. The third is no stone. */
const RUINS = [
  [10, (p, x) => { form(p, (s, c) => { s.rect(x - 5, GROUND - 38, 10, 38, c); s.rect(x - 8, GROUND - 42, 16, 5, c); s.rect(x - 8, GROUND - 4, 16, 5, c); }, M, { base: 3, hi: 6, lo: 1 }); for (const q of [-3, 0, 3]) p.rect(x + q, GROUND - 36, 1, 30, M[2]); p.poly([[x + 1, GROUND - 43], [x + 9, GROUND - 43], [x + 9, GROUND - 36]], 0); for (const [u, v] of [[-7, -30], [-6, -26], [-8, -23]]) p.rect(x + u, GROUND + v, 3, 2, A[5]); }],
  [42, (p, x) => { form(p, (s, c) => { s.rect(x - 13, GROUND - 30, 7, 30, c); s.rect(x + 6, GROUND - 30, 7, 30, c); s.arc(x, GROUND - 28, 13, 7, Math.PI, Math.PI * 2, c); }, M, { base: 3, hi: 6, lo: 1 }); for (const y of [-24, -16, -8]) { p.rect(x - 13, GROUND + y, 7, 1, M[1]); p.rect(x + 6, GROUND + y, 7, 1, M[1]); } for (const [u, l] of [[-10, 6], [8, 9], [3, 5]]) p.rect(x + u, GROUND - 32, 2, l, A[5]); }],
  [74, (p, x, wakes) => { form(p, (s, c) => { s.ellipse(x, GROUND - 8, 14, 11 + (wakes ? 1 : 0), c); s.rect(x - 14, GROUND - 7, 28, 8, c); }, N, { base: 3, hi: 5, lo: 1 }); p.rect(x - 9, GROUND - 17, 7, 2, A[5]); p.rect(x + 2, GROUND - 19, 6, 2, A[4]); if (wakes === 1) { p.rect(x - 7, GROUND - 9, 5, 1, N[0]); p.rect(x + 2, GROUND - 9, 5, 1, N[0]); } if (wakes === 2) eyes(p, x, GROUND - 9, { gap: 5, rx: 3, ry: 3.6, look: -1 }); if (wakes) p.rect(x - 2, GROUND - 3, 4, 1, N[0]); }],
];
function wanderer(p, x, y, step, { stops = false, look = 1, swing = 0 } = {}) {
  const l = stops ? 0 : Math.sin(step) * 5;
  p.beam(x - 1, y - 9, x - 2 + l, y - 1, 3.400, B[2]); p.beam(x + 1, y - 9, x + 2 - l, y - 1, 3.400, B[3]);
  form(p, (s, c) => s.rect(x - 12, y - 25, 9, 14, c), M, { base: 4, hi: 6, lo: 2 }); form(p, (s, c) => s.beam(x - 11, y - 27, x - 4, y - 27, 5, c), N, { base: 5, hi: 7, lo: 3 });
  form(p, (s, c) => s.poly([[x - 5, y - 24], [x + 5, y - 24], [x + 6, y - 7], [x - 6, y - 7]], c), B, { base: 4, hi: 6, lo: 2 });
  form(p, (s, c) => s.circle(x + 1, y - 29, 6, c), N, { base: 7, hi: 7, lo: 4 });
  p.rect(x + (look > 0 ? 4 : -3), y - 30, 2, 3, N[0]);
  form(p, (s, c) => { s.ellipse(x + 1, y - 33, 10, 2.600, c); s.ellipse(x + 1, y - 35, 6, 4, c); }, M, { base: 5, hi: 7, lo: 3, soft: false });
  // The arm, and on it the lantern.
  p.beam(x + 3, y - 21, x + 12, y - 25, 3, B[5]);
  at(p, x + 13, y - 25, swing, (s) => { s.line(0, 0, 0, 4, N[6]); form(s, (d, c) => d.rect(-4, 4, 9, 11, c), N, { base: 4, hi: 6, lo: 2, soft: false }); s.rect(-2, 6, 5, 7, A[6]); s.rect(-1, 8, 3, 4, A[7]); });
}
/** All that the lantern reaches is there. What is further away is only its edge, and then nothing. */
function scene(p, shift, reach, wakes) {
  for (const [q, [at0, draw]] of RUINS.entries()) for (const turn of [-1, 0, 1]) {
    const x = at0 - shift + turn * LONG;
    if (x < -52 || x > 56) continue;
    draw(p, x, q === 2 ? wakes : 0);
  }
  form(p, (s, c) => s.poly([[-46, GROUND], [46, GROUND], [41, GROUND + 9], [-41, GROUND + 9]], c), A, { base: 3, hi: 5, lo: 1, soft: false });
  for (let k = 0; k < 14; k += 1) { const x = ((k * 17 - shift) % LONG + LONG) % LONG - 46; if (x > -41 && x < 40) p.rect(x, GROUND + 2 + hash(k) * 4, 3 + (k % 3), 1, A[k % 2 ? 5 : 2]); }
  // The dark comes back in steps.
  for (let y = -47; y < 43; y += 1) for (let x = -54; x < 58; x += 1) {
    const i = (Math.round(p.ty) + y) * p.w + Math.round(p.tx) + x;
    if (!p.C[i]) continue;
    const d = Math.hypot(x - LX - 6, (y - LY - 6) * 1.05);
    if (d > reach) p.C[i] = 0;
    else if (d > reach - 5) { const c = p.C[i]; const s = (v, k) => Math.round(((c >>> v) & 255) * k); p.C[i] = ((255 << 24) | (s(16, 0.45) << 16) | (s(8, 0.45) << 8) | s(0, 0.45)) >>> 0; }
  }
}
const glow = (g, r) => { shine(g, Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return [LX + 6 + Math.cos(a) * r, LY + 2 + Math.sin(a) * r]; }), A, 0.16); shine(g, Array.from({ length: 20 }, (_, k) => { const a = (k / 20) * Math.PI * 2; return [LX + 6 + Math.cos(a) * r * 0.6, LY + 2 + Math.sin(a) * r * 0.6]; }), A, 0.2); };
export const sign = {
  area: "world", groups: ["Exploring"], long: { come: 0.6, stay: 3.300, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // A match, a flame, and around it there is suddenly a world.
    if (t < 0.15) { wink(p, LX + 4, LY + 8, [3, 6, 9][k], N[7], A[6]); return halo(g, 0, 0, 20, A, 0.3); }
    const r = key(t, [0.15, 6], [0.35, 42, "out"], [0.45, 36], [0.55, 38]);
    scene(p, 0, r, 0); glow(g, r * 0.9);
    wanderer(p, -9, GROUND + 1, 0, { stops: true, swing: ring(t - 0.15, 0.4, 18, 0.45) });
  },
  stay({ p, g, t, k }) {
    const STOP = 1.6;
    const ON = 2.45;
    // They walk, stop at the third stone, look back at it, and walk on a little faster.
    const shift = key(t, [0, 0], [STOP - 0.1, 50, "line"], [STOP, 52, "out"], [ON, 52], [ON + 0.1, 56, "in"], [3.300, LONG, "line"]);
    const isStill = t >= STOP && t < ON;
    const wakes = t < 1.75 ? 0 : t < 1.85 ? 1 : t < 2.05 ? 2 : t < 2.12 ? 1 : t < 2.35 ? 2 : t < 2.42 ? 1 : 0;
    const r = 38 + (Math.floor(k / 3) % 2);
    scene(p, Math.round(shift), r, wakes); glow(g, r * 0.9);
    const scared = t >= 2.12 && t < ON;
    const hop = key(t, [2.12, 0], [2.2, -7, "out"], [2.3, 0, "in"]);
    wanderer(p, -9, GROUND + 1 + Math.round(hop) - (isStill ? 0 : Math.round(Math.abs(Math.sin(t * 9)) * 1.4)), t * 9, { stops: isStill, swing: isStill ? ring(t - STOP, 0.3, 16, 0.5) + (scared ? (k % 2 ? 0.1 : -0.1) : 0) : Math.sin(t * 9) * 0.14 });
    if (scared) { p.rect(-9, GROUND - 48, 2, 6, N[7]); p.rect(-9, GROUND - 40, 2, 2, N[7]); }
    if (t > ON) dust(p, -16, GROUND, (t - ON) % 0.3, { wide: 8, r: 2.4, long: 0.3, many: 1 });
  },
  go({ p, g, k }) {
    // Blown out. For a moment only the two eyes are left.
    if (k < 2) { scene(p, 0, [24, 12][k], 0); glow(g, [20, 10][k]); if (k === 0) wanderer(p, -9, GROUND + 1, 0, { stops: true }); return; }
    if (k < 6) eyes(p, 14, 14, { gap: 5, rx: 3, ry: k === 2 ? 3.6 : 3, shut: k > 3 });
    for (const q of [0, 1]) puff(p, 5 + q * 4, 2 - k * 4 - q * 5, 4 - q, 0.2 + k * 0.12);
    if (k === 6) gone(p, 0, 0, 14, 14, 3);
  },
  fast({ p, g, k, n }) {
    glow(g, 34);
    p.tx -= 2; scene(p, 32 + k * 2, 40, 0); at(p, 0, 0, 0, (s) => wanderer(s, 8, GROUND + 1, k * 1.3, { swing: -0.5 }), true); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
