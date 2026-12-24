import { A, at, B, bits, clamp, halo, hash, key, M, N, rush, smoke, wink } from "./_lib.js";

// A fire in the wind. It nearly goes out, one last ember is left, and then somebody finds a twig.
function flame(p, x, y, high, lean, beat, C0 = B, C1 = A) {
  if (high < 2) return;
  const tongue = (dx, h, w, C, tone, off) => {
    for (let q = 0; q < h; q += 1) {
      const u = q / h;
      const sway = Math.sin(u * 4.2 - beat * 1.25 + off) * (0.6 + u * 2.6) + lean * u * u * h * 0.9;
      const r = w * (u < 0.28 ? 0.72 + u : (1 - ((u - 0.28) / 0.72) ** 1.35));
      if (r > 0.4) p.rect(Math.round(x + dx * (1 - u * 0.6) + sway - r), Math.round(y - q), Math.max(1, Math.round(r * 2)), 1, C[tone]);
    }
  };
  const w = Math.min(11, 3 + high * 0.24);
  tongue(-w * 0.62, high * 0.62, w * 0.62, C0, 4, 2.2);
  tongue(w * 0.66, high * 0.7, w * 0.6, C0, 4, 4.1);
  tongue(0, high, w, C0, 4, 0);
  tongue(-w * 0.45, high * 0.42, w * 0.42, C1, 4, 2.2);
  tongue(w * 0.42, high * 0.48, w * 0.42, C1, 4, 4.1);
  tongue(0, high * 0.72, w * 0.68, C1, 5, 0.3);
  tongue(0, high * 0.42, w * 0.42, N, 7, 0.6);
}
function wood(p, glow) {
  for (const [x, y, r] of [[-20, 23, 4], [-12, 25, 4], [-3, 26, 4], [7, 26, 4], [15, 24, 4], [21, 22, 3.400]]) p.ellipse(x, y, r, r * 0.8, (d, a) => (a < -0.4 && a > -2.6 && d > 0.3 ? (Math.abs(x) < 14 && glow > 12 ? A[4] : N[5]) : N[d > 0.7 && a > 0 ? 1 : 3]));
  const log = (x0, y0, x1, y1, end) => { p.beam(x0, y0, x1, y1, 6, (u, v) => M[v > 0.75 ? 1 : 3]); p.line(x0 + 1, y0 - 2, x1 - 1, y1 - 2, M[glow > 8 ? 6 : 4]); p.circle(end ? x1 : x0, end ? y1 : y0, 3, (d) => (d > 0.6 ? M[2] : M[6])); };
  log(-15, 21, 13, 14, false);
  log(15, 21, -13, 14, false);
  p.circle(0, 18, 3, glow > 3 ? A[5] : B[3]);
}
const winds = (p, t, much) => {
  for (let q = 0; q < 5; q += 1) {
    const u = (t * 2.1 + hash(q, 2)) % 1;
    if (hash(q, 5) > much) continue;
    const [x, y] = [-40 + u * 82, -20 + q * 8.5 + Math.sin(u * 5 + q) * 2];
    const l = 13 * Math.sin(u * Math.PI);
    if (l > 2) { p.rect(x - l, y, l, 1, N[6]); p.rect(x - l * 1.7, y, l * 0.5, 1, N[3]); }
  }
};
const sparks = (p, t, much, lean) => { for (let q = 0; q < 6; q += 1) { const u = (t * 1.15 + q / 6) % 1; if (q / 6 < much && u > 0.1) p.rect(Math.round(Math.sin(q * 2.4 + u * 5) * 9 + lean * u * 26), Math.round(8 - u * 38), u < 0.6 ? 2 : 1, u < 0.6 ? 2 : 1, u < 0.4 ? A[6] : u < 0.75 ? B[5] : B[3]); } };
export const sign = {
  area: "action", groups: ["Survival"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The wood falls, a stone strikes, and it catches.
    const y = key(t, [0, -10], [0.1, 0, "in"], [0.15, -2], [0.2, 0]);
    const high = key(t, [0.2, 0], [0.38, 41, "out"], [0.5, 27], [0.6, 30]);
    halo(g, 0, 0, Math.max(10, high), B, 0.16 + high * 0.005);
    at(p, 0, y, 0, (s) => { if (high < 3) wood(s, high); });
    if (k === 3 || k === 4) wink(p, 0, 12, k === 3 ? 6 : 12, N[7], A[6]);
    if (high >= 3) { flame(p, 0, 19, high, 0, k); wood(p, high); }
    sparks(p, t, high > 25 ? 1 : 0, 0);
  },
  stay({ p, g, t, k }) {
    const beat = Math.floor(k / 2) * 2;
    const FED = 1.95;
    const high = key(t, [0.35, 30], [0.6, 20], [0.75, 23], [1.05, 7, "in"], [1.3, 5], [1.45, 0], [FED + 0.15, 0], [FED + 0.3, 45, "out"], [FED + 0.55, 27], [2.8, 31], [3, 30]) + (k % 4 < 2 ? 1 : -1);
    const wind = key(t, [0.3, 0], [0.6, 0.8, "out"], [1.1, 1.1], [1.4, 0]);
    const isOut = t > 1.45 && t < FED + 0.15;
    halo(g, 0, 0, Math.max(12, high * 1.2), B, isOut ? 0.1 : 0.14 + high * 0.006);
    if (!isOut) flame(p, 0, 19, Math.max(0, high), wind, beat);
    wood(p, isOut ? 0 : high);
    if (wind > 0.2) winds(p, t, wind);
    if (!isOut) sparks(p, t, high / 34, wind);
    if (isOut) {
      // One ember, breathing, and a thread of smoke.
      const on = Math.floor((t - 1.45) * 5) % 2 === 0;
      p.rect(-2, 14, 4, 3, on ? A[6] : B[4]);
      for (let q = 0; q < 22; q += 1) { const u = q / 22; if (u < (t - 1.45) * 3) p.rect(Math.round(Math.sin(u * 7 - t * 7) * (1 + u * 5)), 11 - q * 1.5, u < 0.4 ? 2 : 1, 2, N[u < 0.35 ? 5 : u < 0.7 ? 3 : 2]); }
    }
    // The twig.
    const e = t - (FED - 0.3);
    if (e >= 0 && e < 0.45) {
      const u = clamp(e / 0.42);
      at(p, 30 - 30 * u, -26 + 40 * u * u, e * 13, (s) => { s.beam(-7, 0, 7, 0, 3, M[5]); s.line(1, 0, 5, -5, M[4]); s.rect(-7, -1, 3, 2, M[6]); });
    }
    if (t >= FED + 0.15 && t < FED + 0.6) bits(p, 0, 10, t - FED - 0.15, [[-45, -90], [38, -95], [-20, -120, 2, 6], [18, -110, 2, 6], [60, -60], [-62, -58]], A, { long: 0.45 });
  },
  go({ p, g, k }) {
    // Somebody blows it out.
    const high = [30, 17, 6, 0, 0, 0, 0][k];
    halo(g, 0, 0, Math.max(0, high), B, 0.26);
    if (high > 0) flame(p, 0, 19, high, [0.3, 1.2, 1.8][k], k);
    if (k < 4) wood(p, high);
    else for (const [n, [x, y]] of [[-13, 19], [-4, 16], [6, 18], [14, 20], [0, 21]].entries()) p.rect(x, y + (k - 4) * 3, 5 - (k - 4) * 2 + (n % 2), 2, k < 5 ? M[4] : M[3]);
    smoke(p, 0, 12, k / 6.5, { many: 7, wide: 16, rise: 34, r: 7, lean: 12, base: 4 });
    if (k < 3) winds(p, 0.2 + k * 0.07, 1);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 40, B, 0.34);
    at(p, -8, 0, 0, (s) => { flame(s, -4, 17, 36, 0.75, k * 2 + 1); wood(s, 30); });
    rush(p, g, k, n, { long: 32, stretch: 1.02 });
  },
};
