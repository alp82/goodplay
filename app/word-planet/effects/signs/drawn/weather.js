import { A, B, ball, eyes, form, gone, halo, hash, key, N, puff, rays, rush, smoke, TAU, whiten } from "./_lib.js";

// One cloud can do everything: rain, snow, lightning. Only its own thunder still gives it a fright. Behind it the sun looks out.
const PUFFS = [[-20, 2, 9], [-9, -6, 12], [6, -8, 13], [19, 0, 10], [0, 3, 11], [-12, 4, 9], [11, 4, 10]];
function cloud(p, x, y, s, C, base, { mood = "calm", look = 0 } = {}) {
  form(p, (q, c) => { for (const [u, v, r] of PUFFS) q.circle(x + u * s, y + v * s, r * s, c); q.rect(x - 22 * s, y + 3 * s, 44 * s, 9 * s, c); }, C, { base, hi: 7, lo: Math.max(1, base - 3) });
  for (const [u, v, r] of PUFFS.slice(1, 3)) p.arc(x + u * s, y + v * s, (r - 3) * s, 1.4, 3.6, 5.2, C[7]);
  eyes(p, x, y + 1, { gap: 7, rx: mood === "fright" ? 3.4 : 2.4, ry: mood === "fright" ? 4.4 : 3, look, shut: mood === "strain", happy: mood === "glad" });
  if (mood === "fright") p.ellipse(x, y + 9, 2, 3, N[0]); else if (mood === "strain") p.rect(x - 4, y + 7, 8, 1, N[0]); else p.arc(x, y + 4, 4, 1.4, 0.4, 2.74, N[0]);
}
function sun(p, x, y, k) {
  rays(p, x, y, 14, 20 + (k % 2) * 2, 12, A, { turn: k * 0.13, w: 2, heat: 6 });
  ball(p, x, y, 12, 12, A, { base: 5 });
  eyes(p, x + 2, y - 3, { gap: 4, rx: 1.8, ry: 2.4, look: -1 });
}
/** What falls out of it. Each has its own way, and each comes round exactly once in `long`. */
function falls(p, kind, t, amount) {
  for (let k = 0; k < 9; k += 1) {
    if (k >= amount * 9) continue;
    const u = (t * (kind === "rain" ? 2.5 : 1.25) + hash(k, 3)) % 1;
    const x = -22 + ((k * 5) % 9) * 5.500;
    const y = 11 + u * 27;
    if (kind === "rain") { const l = u > 0.86 ? 2 : 5; if (y < 33) { p.line(x - u * 5, y, x - u * 5 - 1, y + l, B[6]); } else for (const w of [-2, 2]) p.rect(x - 5 + w, 36, 2, 1, B[7]); }
    else { const sx = Math.round(x + Math.sin(u * TAU + k) * 3); const sy = Math.round(y); p.rect(sx - 1, sy, 3, 1, N[7]); p.rect(sx, sy - 1, 1, 3, N[7]); }
  }
}
const BOLT = [[2, 0], [-8, 14], [-1, 14], [-7, 29], [9, 9], [2, 9], [8, 0]];
export const sign = {
  area: "world", groups: ["Weather"], long: { come: 0.55, stay: 3, go: 0.4, fast: 5 },
  come({ p, g, t, k }) {
    // It blows itself up with three breaths, and the sun has to step back.
    halo(g, 0, 0, 36, B, 0.28);
    const s = key(t, [0, 0.2], [0.1, 0.6, "out"], [0.16, 0.52], [0.26, 0.94, "out"], [0.32, 0.84], [0.42, 1.1, "out"], [0.5, 1]);
    sun(p, 18 * s, -8 - 9 * s, k);
    cloud(p, -4 * s, -6, s, N, 6, { mood: t < 0.45 ? "strain" : "calm" });
    if (t > 0.4) falls(p, "rain", 0, (t - 0.4) * 7);
  },
  stay({ p, g, t, k }) {
    const SNOW = 0.9;
    const DARK = 1.6;
    const FLASH = 1.9;
    const e = t - FLASH;
    const isFlash = e >= 0 && e < 0.15;
    halo(g, 0, 0, 36, isFlash ? A : B, isFlash ? 0.5 : 0.28);
    const hide = key(t, [DARK - 0.15, 0], [DARK + 0.1, 1], [2.55, 1], [2.75, -0.25, "out"], [2.9, 0]);
    if (hide < 0.6) sun(p, 18 - hide * 12, -17 + hide * 8, Math.floor(k / 3));
    const jump = key(e, [0.05, 0], [0.12, -8, "out"], [0.3, 0, "in"]);
    const squeeze = t > DARK && t < FLASH ? 1 + (t - DARK) * 0.35 : e >= 0 && e < 0.5 ? 0.86 + e * 0.28 : 1;
    if (t < SNOW) falls(p, "rain", t, 1); else if (t < DARK) falls(p, "snow", t - SNOW, Math.min(1, (t - SNOW) * 5)); else if (t > 2.75) falls(p, "rain", t - 3, (t - 2.75) * 5);
    if (e >= 0 && e < 0.3 && !(e >= 0.1 && e < 0.15)) form(p, (s, c) => s.poly(BOLT.map(([x, y]) => [x - 6, y + 8]), c), A, { base: e < 0.05 ? 7 : 6, hi: 7, lo: e < 0.05 ? 7 : 4, soft: false });
    const isDark = t > DARK && t < FLASH + 0.3;
    const mood = isDark && e < 0 ? "strain" : e >= 0 && e < 0.55 ? "fright" : t > 2.75 ? "glad" : "calm";
    const shiver = e > 0.1 && e < 0.5 ? (k % 4 < 2 ? 1 : -1) : 0;
    cloud(p, -4 + shiver, -6 + jump + Math.round(Math.sin(t * TAU / 1.5)), squeeze, N, isDark ? 3 : 6, { mood, look: e > 0.55 && t < 2.75 ? 1 : 0 });
    if (e >= 0 && e < 0.05) whiten(p);
    if (e >= 0 && e < 0.12) rays(p, -13, 35, 3, 8, 7, N, { turn: Math.PI, sy: 0.6 });
    if (e > 0.15 && e < 0.4) smoke(p, -13, 38, (e - 0.15) * 4, { many: 3, wide: 10, rise: 7, r: 3 });
  },
  go({ p, g, k }) {
    // Rained out: it gets smaller with every drop, and what is left is a ray.
    halo(g, 0, 0, [36, 32, 26, 16, 0, 0, 0, 0][k], B, 0.26);
    if (k < 4) { falls(p, "rain", k * 0.05, 1); if (k < 3) sun(p, 18 + k * 2, -17 - k * 2, k); return cloud(p, -4, -6 + k, [0.94, 0.72, 0.46, 0.2][k], N, 6, { mood: "glad" }); }
    for (const [x, y] of [[-10, 24], [2, 30], [12, 22]]) puff(p, x, y + k, 2.4, 0.2 + (k - 3) * 0.18, B, 5);
    gone(p, 6, -10, 30, -30, k - 4, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, B, 0.3);
    sun(p, 13, -16, k); falls(p, "rain", k / n / 2.5, 1); cloud(p, -8, -4, 1, N, 6, { mood: "calm", look: -1 });
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
