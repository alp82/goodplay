import { A, at, B, bits, dust, eyes, form, gone, halo, key, N, pressed, puff, rays, ring, rush, smoke } from "./_lib.js";

// An egg that somebody is in. It looks out, has to sneeze, and that was a flame. It is so ashamed that it pulls the shell shut.
const [X, Y] = [0, 34];
const CRACK = [[-22, -24], [-15, -29], [-9, -22], [-2, -30], [5, -23], [11, -29], [17, -23], [22, -26]];
const SPOTS = [[-11, -12, 5], [8, -8, 6], [14, -20, 3.4], [-15, -22, 3], [0, -17, 3], [-5, -44, 5], [8, -38, 4.500], [-13, -34, 3]];
const inEgg = (x, y) => { const v = (y + 25) / (y < -25 ? 29 : 25); return x * x < 23 * 23 * (1 - v * v); };
/** One half of the shell. */
function shell(p, x, y, a, isTop) {
  at(p, x, y, a, (s) => {
    const edge = (u) => { for (let k = 1; k < CRACK.length; k += 1) if (u <= CRACK[k][0]) { const [[x0, y0], [x1, y1]] = [CRACK[k - 1], CRACK[k]]; return y0 + ((y1 - y0) * (u - x0)) / (x1 - x0); } return CRACK.at(-1)[1]; };
    form(s, (d, c) => d.shade(-24, -55, 24, 1, (u, v) => (inEgg(u, v) && (isTop ? v < edge(u) : v >= edge(u)) ? c : 0)), N, { base: 6, hi: 7, lo: 3 });
    for (const [u, v, r] of SPOTS) if ((v < -28) === isTop) s.circle(u, v, r, (d, b) => (inEgg(u, v) ? B[b > 0.4 && b < 2.6 && d > 0.5 ? 3 : 4] : 0));
  });
}
function dragon(p, x, y, { mood = "calm", look = 0, puffed = 0 } = {}) {
  // Neck, head, snout, two horns: all of it round, because it is young.
  form(p, (s, c) => { s.rect(x - 8, y, 16, Math.min(22, Y - 6 - y), c); s.circle(x, y - 6, 13 + puffed, c); s.ellipse(x - 9, y - 2, 10 + puffed, 7 + puffed, c); s.poly([[x + 5, y - 16], [x + 13, y - 26], [x + 13, y - 11]], c); s.poly([[x - 4, y - 17], [x - 1, y - 27], [x + 5, y - 16]], c); }, A, { base: 4, hi: 7, lo: 2 });
  for (const [u, v] of [[14, -8], [13, 0], [9, 7]]) form(p, (s, c) => s.poly([[x + u - 2, y + v - 3], [x + u + 5, y + v - 2], [x + u - 1, y + v + 4]], c), B, { base: 4, hi: 6, lo: 2, soft: false });
  if (y < 12) { p.rect(x - 6, y + 9, 9, 1, A[6]); p.rect(x - 6, y + 13, 9, 1, A[6]); }
  if (mood === "sneeze") { p.poly([[x - 19, y - 2], [x - 8, y - 4], [x - 9, y + 6], [x - 17, y + 5]], N[0]); p.rect(x - 16, y - 2, 2, 2, N[7]); }
  else if (mood === "shy") { p.rect(x - 14, y + 2, 5, 1, N[0]); p.circle(x + 3, y + 1, 2.400, B[6]); }
  else p.arc(x - 11, y - 1, 5, 1.300, 0.3, 2.4, N[0]);
  p.rect(x - 17, y - 5, 2, 2, N[0]);
  eyes(p, x - 1, y - 10, { gap: 4, rx: 2.8, ry: 3.8, look, shut: mood === "sneeze" || mood === "tickle", up: mood === "shy" ? 1 : 0 });
}
export const sign = {
  area: "world", groups: ["Creatures"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The egg drops, wobbles, cracks.
    halo(g, 0, 0, 36, A, 0.28);
    const y = key(t, [0, -14], [0.12, 0, "in"]);
    const s = key(t, [0, 0.6], [0.12, 0.84, "snap"], [0.2, 1.06, "out"], [0.28, 1]);
    const a = ring(t - 0.2, 0.2, 20, 0.4);
    const lift = key(t, [0.44, 0], [0.52, 8, "out"]);
    pressed(p, X, Y, 2 - s, s, (q) => { if (lift) dragon(q, X, 14, {}); shell(q, X, Y - lift, a, true); shell(q, X, Y, a, false); }, { dy: y });
    dust(p, X, Y, t - 0.12, { wide: 20, r: 3, long: 0.25 });
    if (k === 5 || k === 6) rays(p, X, Y - 26, 24, 29, 9, N, { turn: Math.PI });
  },
  stay({ p, g, t, k }) {
    const OUT = 0.35;
    const ACH = 1.35;
    const SHUT = 2.05;
    const e = t - ACH;
    const isFire = e >= 0 && e < 0.32;
    halo(g, 0, 0, 36, isFire ? B : A, isFire ? 0.5 : 0.28);
    // Peeks, comes out with the shell as a hat, breathes in three times, and out.
    const high = key(t, [0, 14], [OUT, 14], [OUT + 0.18, -8, "back"], [1, -8], [ACH - 0.05, -11, "out"], [ACH, -5, "in"], [SHUT - 0.15, -4], [SHUT, 20, "in"], [2.6, 20], [2.75, 14, "out"], [3, 14]);
    const cap = key(t, [0, 8], [OUT, 8], [OUT + 0.18, 23, "out"], [ACH - 0.05, 24], [ACH, 24], [ACH + 0.12, 26, "out"], [ACH + 0.4, 22, "in"], [SHUT - 0.12, 22], [SHUT, 0, "in"], [2.6, 0], [2.75, 8, "out"]);
    const gulp = t > 1 && e < 0 ? Math.floor((t - 1) / 0.12) : 0;
    const mood = e >= 0 && e < 0.3 ? "sneeze" : t > 1 && e < 0 ? "tickle" : e >= 0.3 ? "shy" : "calm";
    const hop = ring(t - SHUT, 0.1, 26, 0.4);
    if (t < SHUT || t > 2.6) dragon(p, X, high, { mood, look: t < 0.7 ? -1 : t < 0.95 ? 1 : e > 0.3 ? 1 : 0, puffed: gulp * 0.7 });
    shell(p, X + (cap > 10 ? 2 : 0), Y - cap, hop + (cap > 10 ? 0.08 + ring(e, 0.3, 24, 0.4) : 0), true);
    shell(p, X, Y, hop, false);
    if (isFire) {
      const w = key(e, [0, 8], [0.08, 26, "out"], [0.2, 26], [0.32, 4, "in"]);
      const at0 = [X - 17, high + 1];
      p.poly([[at0[0], at0[1] - 3], [at0[0] - w * 0.6, at0[1] - 9 + (k % 2) * 2], [at0[0] - w, at0[1] - 2], [at0[0] - w * 0.7, at0[1] + 2], [at0[0] - w * 0.92, at0[1] + 8], [at0[0] - w * 0.4, at0[1] + 9 - (k % 2)], [at0[0], at0[1] + 5]], B[5]);
      p.poly([[at0[0], at0[1] - 1], [at0[0] - w * 0.55, at0[1] - 5], [at0[0] - w * 0.72, at0[1] + 1], [at0[0] - w * 0.4, at0[1] + 6], [at0[0], at0[1] + 4]], B[7]);
    }
    if (e > 0.3 && t < SHUT) smoke(p, X - 20, high, (e - 0.3) * 2.500, { many: 4, wide: 8, rise: 14, r: 3.4 });
    if (t >= SHUT && t < SHUT + 0.1) rays(p, X, Y - 26, 25, 31, 9, N, { turn: Math.PI });
    // Only a little smoke still comes out of the crack.
    if (t > SHUT + 0.15 && t < 2.65) for (const q of [0, 1]) puff(p, X + 14 + q * 5, 6 - (t - SHUT) * 24 - q * 5, 3 - q, 0.3 + (t - SHUT - 0.15) * 1.2);
  },
  go({ p, g, k }) {
    // The shell bursts, and somebody can fly.
    halo(g, 0, 0, [36, 34, 20, 0, 0, 0, 0][k], A, 0.26);
    if (k === 0) return pressed(p, X, Y, 1.08, 0.88, (s) => { shell(s, X, Y, 0, true); shell(s, X, Y, 0, false); });
    bits(p, X, Y - 26, (k - 1) * 0.05 + 0.02, [[-150, -90, 6, 6], [-90, -170, 5, 7], [-30, -120, 6, 5], [60, -180, 5, 7], [120, -110, 6, 6], [150, -30, 4, 7], [-140, 10, 5, 5]], N, { long: 0.34, g: 420 });
    if (k < 3) dragon(p, X + k * 6, 4 - k * 7, {});
    if (k > 2) gone(p, 12, -18, 32, -36, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; dragon(p, X, 2, { look: -1 }); shell(p, X + 2, Y - 12, 0.1, true); shell(p, X, Y, 0, false); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.06 });
  },
};
