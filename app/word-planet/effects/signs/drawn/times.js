import { A, B, dust, form, gone, halo, key, M, N, pressed, puff, rays, rush, smoke, TAU, wink } from "./_lib.js";

// The hand of a clock sweeps round, and with every quarter what stands before it is from another time.
const GROUND = 28;
const [CX, CY, R] = [0, -2, 33];
function clock(p, r = R) {
  p.circle(CX, CY, r + 1, A[0]);
  p.circle(CX, CY, r, (d, b) => (d > 0.9 ? A[b < -0.5 && b > -2.8 ? 6 : b > 0.4 && b < 2.6 ? 2 : 4] : d > 0.87 ? A[1] : N[b < 0 ? 6 : 5]));
  for (let q = 0; q < 12; q += 1) { const b = (q / 12) * TAU; const [c, s] = [Math.cos(b), Math.sin(b)]; if (q % 3) p.rect(CX + c * r * 0.78 - 0.5, CY + s * r * 0.78 - 0.5, 2, 2, N[3]); else p.beam(CX + c * r * 0.7, CY + s * r * 0.7, CX + c * r * 0.82, CY + s * r * 0.82, 2.600, B[3]); }
}
/** The hand lies over everything, so that one sees who does it. */
function hand(p, a) {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  form(p, (q, col) => { q.beam(CX - c * 7, CY - s * 7, CX + c * 22, CY + s * 22, 3, col); q.poly([[CX + c * 29, CY + s * 29], [CX + c * 20 - s * 5, CY + s * 20 + c * 5], [CX + c * 20 + s * 5, CY + s * 20 - c * 5]], col); q.circle(CX, CY, 3.600, col); }, B, { base: 4, hi: 6, lo: 2, soft: false });
}
const AGES = [
  (p) => { form(p, (s, c) => s.poly([[-24, GROUND], [0, GROUND - 32], [24, GROUND]], c), M, { base: 5, hi: 7, lo: 2 }); p.poly([[0, GROUND - 31], [23, GROUND - 1], [6, GROUND - 1]], M[3]); for (const [y, w] of [[-7, 15], [-14, 10], [-21, 5]]) { p.rect(-w - 2, GROUND + y, w + 4, 1, M[3]); p.rect(3, GROUND + y, w, 1, M[2]); } p.rect(-4, GROUND - 8, 5, 8, N[0]); },
  (p) => { form(p, (s, c) => { s.rect(-19, GROUND - 17, 38, 17, c); s.rect(-23, GROUND - 25, 10, 25, c); s.rect(13, GROUND - 25, 10, 25, c); s.rect(-6, GROUND - 30, 12, 30, c); for (const x of [-23, -16, 13, 20]) s.rect(x, GROUND - 28, 3, 4, c); for (const x of [-6, -1, 4]) s.rect(x, GROUND - 33, 2, 4, c); }, M, { base: 4, hi: 7, lo: 2 }); p.circle(0, GROUND - 6, 4, N[0]); p.rect(-4, GROUND - 6, 8, 6, N[0]); for (const x of [-19, 17]) p.rect(x, GROUND - 19, 2, 5, N[0]); p.rect(-1, GROUND - 24, 2, 5, N[0]); },
  (p, k) => { form(p, (s, c) => { s.poly([[-24, GROUND], [-24, GROUND - 16], [-13, GROUND - 23], [-13, GROUND - 16], [-2, GROUND - 23], [-2, GROUND - 16], [9, GROUND - 23], [9, GROUND], [9, GROUND]], c); s.poly([[12, GROUND], [13, GROUND - 33], [20, GROUND - 33], [22, GROUND]], c); }, M, { base: 4, hi: 7, lo: 2 }); for (const x of [-21, -13, -5, 3]) p.rect(x, GROUND - 11, 4, 5, A[6]); p.rect(12, GROUND - 29, 9, 2, M[1]); for (let q = 0; q < 3; q += 1) puff(p, 18 + q * 4 + (k % 3), GROUND - 37 - q * 4, 5, 0.3 + q * 0.2, N, 4); },
  (p, k) => { form(p, (s, c) => { s.poly([[0, GROUND - 40], [6, GROUND - 31], [7, GROUND - 9], [-7, GROUND - 9], [-6, GROUND - 31]], c); s.poly([[-7, GROUND - 18], [-15, GROUND - 5], [-7, GROUND - 7]], c); s.poly([[7, GROUND - 18], [15, GROUND - 5], [7, GROUND - 7]], c); }, M, { base: 5, hi: 7, lo: 2 }); p.circle(0, GROUND - 26, 3.600, N[0]); p.circle(0, GROUND - 26, 2.400, B[6]); p.rect(-6, GROUND - 13, 13, 2, B[4]); p.poly([[-4, GROUND - 8], [4, GROUND - 8], [0, GROUND - 1 + (k % 2) * 3]], A[7]); },
];
const floor = (p) => { form(p, (s, c) => s.ellipse(0, GROUND + 2, 31, 5, c), A, { base: 3, hi: 5, lo: 1 }); };
export const sign = {
  area: "world", groups: ["Times"], long: { come: 0.55, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The dial opens like an eye, the hand jumps to twelve.
    halo(g, 0, 0, 36, A, 0.28);
    clock(p, R * key(t, [0, 0.2], [0.16, 1.05, "out"], [0.24, 1]));
    if (t > 0.1) floor(p);
    const s = key(t, [0.14, 0], [0.28, 1.15, "out"], [0.36, 1]);
    if (s > 0) pressed(p, 0, GROUND, 2 - s > 1.6 ? 1.3 : 2 - s, s, (q) => AGES[0](q, k));
    if (t > 0.2) hand(p, key(t, [0.2, -Math.PI], [0.42, -Math.PI / 2 + 0.2, "in"], [0.5, -Math.PI / 2]));
    dust(p, 0, GROUND, t - 0.2, { wide: 26, r: 4, long: 0.3 });
  },
  stay({ p, g, t, k }) {
    // Four quarters. The last one takes off, because its time has not come yet.
    const q = Math.min(3, Math.floor(t / 0.8));
    const e = t - q * 0.8;
    const FLY = 0.42;
    const isRocket = q === 3;
    halo(g, 0, 0, 36, isRocket && e > FLY ? B : A, isRocket && e > FLY ? 0.4 : 0.28);
    clock(p);
    floor(p);
    const s = q === 0 && t < 0.3 ? 1 : key(e, [0, 0.2], [0.08, 1.16, "out"], [0.16, 0.95], [0.22, 1]);
    const sinks = !isRocket ? key(e, [0.68, 1], [0.8, 0.25, "in"]) : 1;
    const fly = isRocket ? key(e, [FLY - 0.12, 0], [FLY, 2], [FLY + 0.3, -58, "in"]) : 0;
    if (fly > -34) pressed(p, 0, GROUND, 1 + (1 - s * sinks) * 0.3, s * sinks, (d) => AGES[q](d, Math.floor(k / 2)), { dy: Math.round(fly), dx: isRocket && e > FLY - 0.12 && e < FLY + 0.05 ? (k % 2 ? 1 : -1) : 0 });
    if (isRocket) smoke(p, 0, GROUND, (e - FLY + 0.05) / 0.4, { many: 8, wide: 44, rise: 5, r: 6 });
    else if (e < 0.3 && q > 0) dust(p, 0, GROUND, e, { wide: 27, r: 4, long: 0.3 });
    const a = -Math.PI / 2 + (q + key(e, [0.5, 0], [0.6, -0.08, "out"], [0.76, 1.08, "in"], [0.8, 1])) * (Math.PI / 2);
    hand(p, a);
    if (e < 0.1) { const b = -Math.PI / 2 + q * (Math.PI / 2); rays(p, CX + Math.cos(b) * R * 0.9, CY + Math.sin(b) * R * 0.9, 3, e < 0.05 ? 7 : 9, 7, N, { turn: 0.2 }); }
    if (isRocket && e > 0.68) wink(p, 6, -26, 4, N[7], B[6]);
  },
  go({ p, g, k }) {
    // Time is up: it winds itself to nothing.
    halo(g, 0, 0, [36, 30, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) { const r = R * [1.04, 0.8, 0.45, 0.16][k]; clock(p, r); if (k < 2) hand(p, -Math.PI / 2 - k * 1.8); p.arc(CX, CY, r + 5, 2, k * 1.7, k * 1.7 + 2.200, N[7]); p.arc(CX, CY, r + 5, 2, k * 1.7 + Math.PI, k * 1.7 + Math.PI + 1.8, B[6]); return; }
    gone(p, 0, CY, 0, CY, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; clock(p); floor(p); AGES[k % 4](p, k); hand(p, (k / n) * TAU); p.tx += 2;
    rush(p, g, k, n, { long: 26, stretch: 1.04 });
  },
};
