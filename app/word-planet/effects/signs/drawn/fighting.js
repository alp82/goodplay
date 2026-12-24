import { A, at, B, burst, form, gone, halo, hash, key, N, puff, rays, ring, rush, TAU, whiten } from "./_lib.js";
import { Rng } from "../../core/index.js";

// Two of them in one cloud of dust: a fist here, a boot there, stars. Then they stop, look at us, and go on.
function fist(p, x, y, a, C = A) {
  at(p, x, y, a, (s) => {
    form(s, (q, c) => q.rect(-13, -3, 9, 7, c), N, { base: 6, hi: 7, lo: 4 });
    form(s, (q, c) => { q.circle(1, 0, 6.6, c); q.rect(-5, -5, 7, 11, c); }, C, { base: 4, hi: 6, lo: 2 });
    for (const ky of [-3, 0, 3]) s.line(3, ky, 6, ky, C[2]);
    s.beam(-2, 4, 3, 4, 3, C[5]);
  });
}
function boot(p, x, y, a) {
  at(p, x, y, a, (s) => {
    form(s, (q, c) => { q.rect(-10, -4, 9, 8, c); }, N, { base: 3 });
    form(s, (q, c) => { q.rect(-3, -5, 8, 10, c); q.beam(3, 4, 3, -9, 7, c); }, B, { base: 4, hi: 6, lo: 2 });
    s.rect(6, -12, 2, 17, N[7]);
  });
}
const PUFFS = [[-15, 6, 10], [-9, -7, 11], [6, -9, 12], [16, 2, 11], [8, 9, 11], [-4, 10, 11], [0, 0, 14]];
function cloud(p, beat, r = 1, still = false) {
  const list = PUFFS.map(([x, y, s], k) => {
    const a = still ? 0 : beat * 0.55;
    const j = still ? 0 : (hash(k, beat) - 0.5) * 5;
    return [(x * Math.cos(a) - y * Math.sin(a) * 1.25) * r, (x * Math.sin(a) * 0.8 + y * Math.cos(a)) * r, Math.max(1, (s + j) * r)];
  });
  form(p, (s, c) => { for (const [x, y, q] of list) s.circle(x, y, q, c); }, N, { base: 5, hi: 7, lo: 2, soft: true });
  // Folds of dust inside.
  for (const [k, [x, y, q]] of list.slice(0, 6).entries()) if (q > 5) p.arc(x, y, q - 2, 1.6, 0.5 + k, 2.5 + k, N[(k + beat) % 2 ? 3 : 4]);
  for (const [k, [x, y, q]] of list.slice(1, 4).entries()) if (q > 5) p.arc(x, y, q - 3, 2, 3.5 + k * 0.3, 4.9 + k * 0.3, A[6]);
}
const star = (p, x, y, k) => { p.sprite(k % 2 ? ["..a..", ".aba.", "abbba", ".aba.", "..a.."] : ["a...a", ".aba.", ".bbb.", ".aba.", "a...a"], { a: A[4], b: N[7] }, Math.round(x) - 2, Math.round(y) - 2); };
const LIMBS = [["fist", -0.5], ["boot", 2.7], ["fist", -2.2], ["boot", 0.6], ["fist", 3.5], ["fist", -1.4], ["boot", 1.8], ["fist", 0.2]];
function brawl(p, g, beat, r = 1) {
  halo(g, 0, 0, 38 * r, A, 0.26 + (beat % 2) * 0.08);
  for (const q of [0, 3]) {
    const [what, a] = LIMBS[(beat + q) % LIMBS.length];
    const far = (beat % 2 ? 24 : 28) * r;
    (what === "fist" ? fist : boot)(p, Math.cos(a) * far * 1.12, Math.sin(a) * far * 0.82, a, q ? B : A);
  }
  cloud(p, beat, r);
  for (let k = 0; k < 3; k += 1) {
    const a = hash(beat - (beat % 2), k) * TAU;
    const far = 24 + (beat % 2) * 7 + k;
    star(p, Math.cos(a) * far * 1.1, Math.sin(a) * far * 0.85, beat + k);
  }
}
function eyes(p, x, y, look, isShut, C) {
  for (const way of [-1, 1]) {
    const ex = x + way * 4.5;
    if (isShut) { p.rect(ex - 2, y, 5, 2, C[2]); continue; }
    p.ellipse(ex + 0.5, y, 4.4, 6, N[0]);
    p.ellipse(ex + 0.5, y, 3.4, 5, N[7]);
    p.rect(ex + look, y - 1, 2, 3, N[0]);
  }
}
export const sign = {
  area: "action", groups: ["Fighting"], long: { come: 0.55, stay: 2.6, go: 0.35, fast: 5 },
  come({ p, g, k }) {
    const far = [30, 23, 13, 7][k];
    if (k < 4) {
      halo(g, 0, 0, 14 + k * 8, A, 0.24);
      fist(p, -far, 0, 0, A);
      at(p, far, 0, 0, (s) => fist(s, 0, 0, 0, B), true);
      for (const way of [-1, 1]) for (const y of [-5, 0, 5]) p.rect(way > 0 ? far + 13 : -far - 13 - 9 + k, y, 9 - k * 2, 1, way > 0 ? B[5] : A[5]);
      if (k === 3) { whiten(p); rays(p, 0, 0, 10, 28, 12, N, { turn: 0.2, w: 2, sy: 0.85 }); }
      return;
    }
    halo(g, 0, 0, 40, A, 0.4);
    if (k === 4) { burst(p, 31, 0.8, 0, new Rng(4), A, B); return; }
    brawl(p, g, k >> 1, [0.7, 0.92, 1.12, 1.06, 1, 1][k - 5]);
  },
  stay({ p, g, t, k }) {
    const f = Math.floor(k / 2);
    if (t < 1.4 || t >= 2.3) return brawl(p, g, f % 7, t < 0.1 || (t >= 2.3 && t < 2.4) ? 1.08 : 1);
    const e = t - 1.4;
    halo(g, 0, 0, 36, A, 0.24);
    // Caught. One leg still stands in the air.
    boot(p, 25, -10, -0.5 + ring(e, 0.25, 30, 0.3));
    at(p, 0, 0, 0, (s) => cloud(s, 13, e < 0.05 ? 1.05 : 0.98, true));
    const up = key(e, [0.1, 9], [0.22, -1, "back"], [0.78, -1], [0.88, 9, "in"]);
    if (e > 0.1 && e < 0.88) {
      eyes(p, -10, -3 + up * 0.6, e < 0.35 ? 1 : 0, e > 0.52 && e < 0.6, A);
      eyes(p, 11, -5 + up * 0.6, e < 0.35 ? -1 : 0, e > 0.58 && e < 0.66, B);
    }
    if (e > 0.62 && e < 0.8) { p.line(-26, -22, -29, -26, N[7]); p.line(-22, -25, -23, -29, N[7]); }
  },
  go({ p, g, k }) {
    // The dust blows off, and nobody is in it.
    const u = k / 6;
    halo(g, 0, 0, 36 * (1 - u), A, 0.3);
    if (k === 0) return brawl(p, g, 3, 1.12);
    for (const [x, y, r] of PUFFS) puff(p, x * (1 + u * 1.2), y * (1 + u * 0.9) - u * 6, r * (1.05 - u * 0.5), 0.3 + u * 0.68, N, 5);
    const d = 15 + k * 4;
    if (k < 4) { fist(p, -d, -d * 0.55, -2.4 - k * 0.5, A); boot(p, d, -d * 0.5, -0.6 + k * 0.6); }
    else { gone(p, -26, -14, -38, -24, k - 3, A); gone(p, 26, -13, 38, -22, k - 3, B); }
    star(p, d * 0.7, d * 0.5, k); star(p, -d * 0.8, d * 0.45, k + 1);
  },
  fast({ p, g, k, n }) {
    halo(g, 4, 0, 40, A, 0.3, 0.7);
    fist(p, -26, -3 + (k % 2) * 3, Math.PI, A);
    boot(p, -9, k % 2 ? 18 : 16, 2.3);
    cloud(p, k * 2, 0.95);
    rush(p, g, k, n, { long: 24, stretch: 1.05 });
  },
};
