import { A, B, form, gone, halo, key, N, pressed, ring, rush, TAU, wink } from "./_lib.js";

// Paper dolls, hand in hand. All of them wave, one with the wrong hand. It changes over, and so do the others.
const Y = 33;
const STEP = 29;
const COLORS = [N, B, A];
/** One doll, feet at (x, Y). `left` and `right` are where its hands are: 0 holds hands, 1 is up. */
function doll(p, x, who, { left = 0, right = 0, hop = 0, look = 0, oh = false, wave = 0 } = {}) {
  const C = COLORS[who];
  const y = Y - hop;
  form(p, (s, c) => {
    for (const [way, up] of [[-1, left], [1, right]]) {
      const [hx, hy] = up > 0 ? [way * (14.5 - up * 2) + (up === 1 ? wave * 2 : 0), -30 - up * 26] : [way * (STEP / 2), -29 + hop];
      if (up > 0.5) { s.beam(x + way * 5, y - 32, x + way * 11, y - 40, 5.5, c); s.beam(x + way * 11, y - 40, x + hx, y + hy, 5.5, c); } else s.beam(x + way * 5, y - 32, x + hx, y + hy, 5.5, c);
    }
    if (who !== 1) s.poly([[x - 5, y - 36], [x + 5, y - 36], [x + 11, y - 11], [x - 11, y - 11]], c);
    else { s.rect(x - 7, y - 36, 14, 24, c); }
    for (const way of [-1, 1]) s.rect(x + way * 4 - 3, y - 12, 6, 12, c);
    s.circle(x, y - 44, 9, c);
  }, C, { base: C === N ? 6 : 4, hi: 7, lo: C === N ? 3 : 2, soft: false });
  // The fold in the middle of each, and a face.
  p.rect(x, y - 34, 1, 22, C[C === N ? 4 : 3]);
  const ink = C === N ? A[1] : N[7];
  for (const q of [-4, 2]) p.rect(x + q + look, y - 47, 3, oh ? 4 : 3, ink);
  if (oh) p.rect(x - 1 + look, y - 41, 3, 3, ink); else { p.rect(x - 3 + look, y - 41, 7, 1, ink); p.px(x - 4 + look, y - 42, ink); p.px(x + 4 + look, y - 42, ink); }
}
const AT = [-STEP, 0, STEP];
/** All of them. `wide` is how far they are unfolded. */
const row = (p, wide, how = () => ({})) => { for (const k of [0, 2, 1]) pressed(p, AT[k] * wide, Y, Math.max(0.12, Math.min(1, wide * 1.1)), 1, (s) => doll(s, Math.round(AT[k] * wide), k, how(k))); };
export const sign = {
  area: "story", groups: ["People"], long: { come: 0.6, stay: 2.8, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // One folded piece of paper is pulled apart, and it is three of them.
    halo(g, 0, 0, 36, A, 0.26);
    const wide = key(t, [0.08, 0], [0.22, 0.55, "out"], [0.27, 0.5], [0.42, 1.06, "out"], [0.52, 1]);
    if (wide <= 0.05) return doll(p, 0, 1, { hop: k ? 0 : 8 });
    row(p, wide, (q) => ({ hop: t > 0.42 ? ring(t - 0.42 - Math.abs(q - 1) * 0.04, 2, 30, 0.2) : 0 }));
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 0, 36, A, 0.26);
    const UP = 0.75;
    const SWAP = 1.72;
    const wave = Math.floor(k / 3) % 2 ? 1 : -1;
    row(p, 1, (q) => {
      // First they all hop, one after the other. Then the hands go up.
      const h = t - q * 0.12;
      const hop = h > 0 && h < 0.22 ? Math.sin((h / 0.22) * Math.PI) * 6 : 0;
      const first = key(t, [UP, 0], [UP + 0.14, 1, "out"], [SWAP, 1], [SWAP + 0.14, 0, "in"]);
      const second = key(t, [SWAP, 0], [SWAP + 0.14, 1, "out"], [2.45, 1], [2.6, 0, "in"]);
      const isWrong = q === 1;
      const sees = t > 1.2 && t < SWAP + 0.1;
      return {
        hop, right: isWrong ? second : first, left: isWrong ? first : second, wave: isWrong && sees ? 0 : wave,
        look: isWrong && sees ? (t < 1.42 ? -1 : 1) : isWrong && t > SWAP + 0.3 && t < 2.4 ? (t < 2.1 ? 1 : -1) : 0,
        oh: isWrong && ((t > 1.2 && t < SWAP + 0.1) || (t > SWAP + 0.3 && t < 2.4)),
      };
    });
    if (t > 1.2 && t < 1.3) wink(p, 0, -24, 3, N[7], B[6]);
  },
  go({ p, g, k }) {
    // Folded up again, and the wind has it.
    halo(g, 0, 0, [36, 30, 20, 0, 0, 0, 0][k], A, 0.25);
    if (k < 3) return row(p, [0.72, 0.34, 0.1][k]);
    gone(p, 0, 6, 28, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 4; row(p, 0.94, (q) => ({ hop: 2 + Math.round(Math.sin((k / n + q / 3) * TAU) * 3), look: -1 })); p.tx += 4;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
