import { A, at, B, bits, dust, form, gone, halo, key, N, pressed, rush, wink } from "./_lib.js";

// The knight studies the board. Every way, every answer to it. Then it simply eats the pawn.
const GROUND = 25;
function board(p) {
  form(p, (s, c) => s.poly([[-38, GROUND + 11], [-30, GROUND - 5], [30, GROUND - 5], [38, GROUND + 11], [38, GROUND + 16], [-38, GROUND + 16]], c), A, { base: 2, hi: 5, lo: 1 });
  for (let r = 0; r < 3; r += 1) for (let q = 0; q < 6; q += 1) { const y = GROUND - 4 + r * 5; const [w0, w1] = [29 + r * 2.5, 31.500 + r * 2.5]; p.poly([[-w0 + (q * w0) / 3, y], [-w0 + ((q + 1) * w0) / 3, y], [-w1 + ((q + 1) * w1) / 3, y + 5], [-w1 + (q * w1) / 3, y + 5]], (r + q) % 2 ? A[1] : N[6]); }
}
/** Its foot at (x, y), looking right. `neck` bows it, `jaw` opens its mouth. */
function knight(p, x, y, neck, { jaw = 0, look = 0, shut = false, cheek = 0 } = {}) {
  form(p, (s, c) => { s.rect(x - 14, y - 5, 28, 6, c); s.rect(x - 11, y - 9, 22, 5, c); }, A, { base: 4, hi: 7, lo: 2 });
  at(p, x - 2, y - 8, neck, (s) => {
    form(s, (d, c) => d.poly([[-10, 2], [-12, -12], [-10, -24], [-4, -33], [-2, -40], [3, -34], [9, -31], [16, -24], [21, -18], [20, -13], [15, -11], [8, -15], [5, -13], [9, -4], [10, 2]], c), A, { base: 4, hi: 7, lo: 2 });
    // The lower jaw goes its own way.
    if (jaw) { s.poly([[8, -16], [19, -16 + jaw * 3], [17, -11 + jaw * 5], [9, -9 + jaw * 2]], N[0]); form(s, (d, c) => d.poly([[4, -13], [9, -12 + jaw * 2], [17, -11 + jaw * 5], [15, -7 + jaw * 5], [6, -7 + jaw]], c), A, { base: 3, hi: 5, lo: 1, soft: false }); s.rect(13, -16, 2, 3, N[7]); s.rect(16, -15, 2, 3, N[7]); }
    if (cheek) form(s, (d, c) => d.circle(12, -16, 5 + cheek, c), A, { base: 5, hi: 7, lo: 3 });
    // Its mane, cut in steps.
    for (let q = 0; q < 6; q += 1) s.rect(-13 + (q > 3 ? (q - 3) * 3 : 0), -8 - q * 5, 5, 3, B[q % 2 ? 4 : 5]);
    s.line(18, -18, 20, -17, A[1]);
    if (shut) s.rect(4, -26, 5, 1, N[0]); else { s.ellipse(7, -26, 4, 3.6, N[0]); s.ellipse(7, -26, 3, 2.800, N[7]); s.rect(7 + look, -26, 2, 2, N[0]); }
    s.line(3, -31, 10, -29, A[1]);
  });
}
function pawn(p, x, y, { scared = false, s = 1, a = 0 } = {}) {
  at(p, x, y, a, (q) => pressed(q, 0, 0, s, s, (d) => {
    form(d, (r, c) => { r.rect(-8, -4, 16, 5, c); r.poly([[-5, -4], [-3, -13], [3, -13], [5, -4]], c); r.rect(-5, -14, 10, 2, c); r.circle(0, -19, 5.500, c); }, B, { base: 4, hi: 7, lo: 2 });
    for (const w of [-1, 1]) { if (scared) d.circle(w * 2.500, -20, 2, N[7]); d.rect(w * 2.500 - 1, -20, 1, 2, N[0]); }
    if (scared) d.circle(0, -16, 1.300, N[0]);
  }));
}
const K = -13;
const P = 23;
export const sign = {
  area: "brains", groups: ["Thinking games"], long: { come: 0.55, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t }) {
    // Board, knight, pawn: tock, tock, tock.
    halo(g, 0, 0, 36, A, 0.28);
    const s = key(t, [0, 0.2], [0.1, 1.08, "out"], [0.16, 1]);
    pressed(p, 0, GROUND + 16, s, s, board);
    if (t > 0.06) { const y = key(t, [0.06, -14], [0.22, 0, "in"], [0.28, -3, "out"], [0.34, 0, "in"]); knight(p, K, GROUND + y, key(t, [0.06, -0.25], [0.22, 0.1], [0.36, 0])); }
    if (t > 0.26) pawn(p, P, GROUND + key(t, [0.26, -32], [0.38, 0, "in"], [0.44, -2, "out"], [0.5, 0]));
    dust(p, K, GROUND, t - 0.22, { wide: 16, r: 3, long: 0.22 }); dust(p, P, GROUND, t - 0.38, { wide: 10, r: 2.4, long: 0.2, many: 2 });
  },
  stay({ p, g, t }) {
    const EAT = 1.5;
    const e = t - EAT;
    halo(g, 0, 0, 36, A, 0.28);
    board(p);
    // It looks here, looks there, and thinks so long that the pawn yawns. Then the head is down in one picture.
    const neck = key(t, [0.15, 0], [0.3, 0.1], [0.75, 0.1], [0.9, -0.06], [1.2, -0.06], [EAT - 0.1, -0.24, "out"], [EAT, 0.62, "in3"], [EAT + 0.12, 0.62], [EAT + 0.35, -0.08, "out"], [EAT + 0.5, 0]);
    const chews = e > 0.4 && e < 1;
    const bite = e >= 0 && e < 0.12;
    const jaw = t > EAT - 0.12 && t < EAT + 0.02 ? 1.4 : 0;
    const look = t < 0.35 ? 1 : t < 0.6 ? -1 : t < 0.85 ? 1 : t < 1.1 ? -2 : 1;
    const isThere = t < EAT + 0.02;
    if (isThere) pawn(p, P, GROUND, { scared: t > EAT - 0.12 });
    knight(p, K, GROUND, neck + (chews ? [0.03, -0.03][Math.floor(e * 10) % 2] : 0), { jaw, look, shut: chews || bite || (t > 0.98 && t < 1.04), cheek: chews ? [1, 0.2][Math.floor(e * 10) % 2] : e >= 0.02 && e <= 0.4 ? 1.4 : 0 });
    if (t > 0.35 && t < 1.25) for (let q = 0; q < 3; q += 1) if (t > 0.45 + q * 0.22) { p.circle(K + 21 + q * 6, -20 - q * 4, 1.2 + q * 0.5, N[7]); }
    if (bite && e < 0.1) for (const q of [-1, 0, 1]) p.line(P + 9, GROUND - 14 + q * 5, P + 14, GROUND - 16 + q * 8, N[7]);
    if (chews) bits(p, K + 18, -6, e % 0.3, [[30, -30, 2, 6], [46, -10, 2, 5]], B, { long: 0.3 });
    // It spits out the little head, politely.
    const v = t - 2.5;
    if (v >= 0 && v < 0.2) { form(p, (s, c) => s.circle(K + 22 + v * 70, -10 + 150 * v * v * 3, 4, c), B, { base: 5, hi: 7, lo: 3 }); }
    if (t > 2.62) pawn(p, P, GROUND + key(t, [2.62, -30], [2.78, 0, "in"], [2.84, -2, "out"], [2.9, 0]), {});
    if (t > 2.4 && t < 2.55) wink(p, K + 8, -28, 3, N[7]);
  },
  go({ p, g, k }) {
    // One jump, two ahead and one aside, as it must be.
    halo(g, 0, 0, [36, 32, 24, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { pressed(p, 0, GROUND + 16, [1, 0.9, 0.6][k], [0.9, 0.5, 0.15][k], (s) => { board(s); if (k < 2) pawn(s, P, GROUND); }); knight(p, K + [0, 8, 18][k], GROUND - [-2, 14, 24][k], [0.2, -0.2, -0.3][k]); return; }
    gone(p, 8, -6, 24, -34, k - 3, A); if (k < 5) dust(p, 0, GROUND + 12, (k - 2) * 0.08, { wide: 30, r: 4, long: 0.35 });
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; board(p); at(p, 0, 0, 0, (s) => knight(s, -K - 4, GROUND, 0.1 + (k % 2) * 0.06, { jaw: k % 2 }), true); pawn(p, -24, GROUND, { scared: true }); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.03 });
  },
};
