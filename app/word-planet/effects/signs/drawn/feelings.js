import { A, at, B, form, gone, halo, key, N, pressed, ring, rush, turned, wink } from "./_lib.js";

// Two masks, as in the theater. One laughs, turns around and cries. Then the other one looks out from behind it, and finds that funny.
const FACE = [[-15, -15], [-9, -18], [0, -16], [9, -18], [15, -15], [15, 2], [11, 12], [5, 18], [0, 20], [-5, 18], [-11, 12], [-15, 2]];
function mask(p, x, y, a, C, mood, { turn = 0, open = 1, tear = -1, look = 0 } = {}) {
  const sx = turned(turn);
  pressed(p, x, y, Math.abs(sx), 1, (q) => at(q, x, y, a, (s) => {
    form(s, (d, c) => d.poly(FACE, c), C, { base: 4, hi: 7, lo: 2 });
    if (sx < 0) { s.poly(FACE.map(([u, v]) => [u * 0.8, v * 0.84]), C[2]); s.line(-10, -4, 10, -4, C[3]); return; }
    s.rect(-10, -14, 7, 2, C[6]);
    if (mood > 0) {
      for (const way of [-1, 1]) { s.arc(way * 7, -2, 5, 3, Math.PI + 0.15, Math.PI * 2 - 0.15, N[0]); s.circle(way * 11, 5, 1.6, C[6]); }
      s.poly([[-10, 5], [10, 5], [7, 11 + open * 2], [0, 13 + open * 3], [-7, 11 + open * 2]], N[0]);
      s.rect(-7, 5, 14, 2, N[7]);
      s.ellipse(0, 12 + open * 2, 4, 1.6, C[2]);
    } else {
      for (const way of [-1, 1]) { s.poly([[way * 3, -7], [way * 12, -2], [way * 10, 1], [way * 4, 0]], N[0]); s.line(way * 2, -11, way * 11, -7, C[2]); if (look) s.rect(way * 7 + look, -3, 2, 2, N[7]); }
      s.arc(0, 15, 9, 4, Math.PI + 0.2, Math.PI * 2 - 0.2, N[0]);
      if (tear >= 0) for (const way of [-1, 1]) { const v = (tear + (way > 0 ? 0.5 : 0)) % 1; s.rect(way * 8 - 1, 1 + v * 17, 3, 4, N[7]); s.rect(way * 8, -1 + v * 17, 1, 2, N[6]); }
    }
  }));
}
const FRONT = [-9, 3, -0.1];
const BACK = [14, -5, 0.16];
export const sign = {
  area: "mood", groups: ["Feelings"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // The two spin in from both sides and stand face to face.
    halo(g, 0, 0, 36, A, 0.3);
    const v = key(t, [0, 1], [0.32, 0, "out"], [0.42, -0.08], [0.5, 0]);
    const turn = key(t, [0, 2.5], [0.36, 0, "out"]);
    mask(p, BACK[0] + v * 16, BACK[1] + v * 14, BACK[2] + v, A, -1, { turn });
    mask(p, FRONT[0] - v * 16, FRONT[1] - v * 12, FRONT[2] - v, B, 1, { turn, open: t > 0.45 ? 1 : 0 });
    if (k > 7 && k < 11) wink(p, -18, -14, [7, 5, 2][k - 8], N[7], B[6]);
  },
  stay({ p, g, t, k }) {
    const CRY = 0.95;
    const PEEK = 1.6;
    const BACKS = 2.5;
    halo(g, 0, 0, 36, A, 0.3);
    const laughs = t < 0.7;
    const isSad = t >= CRY && t < BACKS;
    const turn = key(t, [0.75, 0], [CRY - 0.05, -0.12, "out"], [CRY + 0.15, 1, "io"], [CRY + 0.151, -1, "snap"], [CRY + 0.3, 0, "out"], [BACKS - 0.1, 0], [BACKS + 0.05, 1, "in"], [BACKS + 0.051, -1, "snap"], [BACKS + 0.25, 0, "out"]);
    const shake = laughs ? [0, -2, 0, -2][Math.floor(k / 2) % 4] : 0;
    // The one behind takes the other mood, comes out a little, and cannot keep it in.
    const out = key(t, [PEEK, 0], [PEEK + 0.2, 1, "back"], [2.3, 1], [2.45, 0, "in"]);
    const giggle = t > PEEK + 0.3 && t < 2.3 ? [0, -2][Math.floor(k / 2) % 2] : 0;
    const hide = key(t, [CRY, 0], [CRY + 0.2, 1], [PEEK, 1], [PEEK + 0.15, 0], [BACKS, 0]);
    mask(p, BACK[0] + out * 5 - hide * 9, BACK[1] - out * 5 + giggle + hide * 5, BACK[2] + out * 0.14, A, isSad && t > CRY + 0.1 ? 1 : -1, { open: giggle ? 1 : 0.4 });
    const dip = isSad ? key(t, [CRY + 0.2, 0], [CRY + 0.4, 3, "out"], [BACKS, 3], [BACKS + 0.1, 0]) : 0;
    const sees = t > PEEK + 0.35 && t < BACKS - 0.1;
    mask(p, FRONT[0], FRONT[1] + shake + dip, FRONT[2] - (dip ? 0.08 : 0) + ring(t - CRY - 0.3, 0.1, 30, 0.25), B, t < CRY + 0.15 || t > BACKS + 0.05 ? 1 : -1, { turn, open: laughs && shake ? 1.6 : 0.8, tear: isSad ? (t * 1.6) % 1 : -1, look: sees ? 2 : 0 });
    if (laughs && k % 4 < 2) for (const [x, y] of [[-29, -12], [-32, -4], [-28, 4]]) p.line(x, y, x - 4, y - 1, B[6]);
    if (giggle) for (const [x, y] of [[34, -18], [37, -11]]) p.line(x, y, x + 3, y - 2, A[6]);
  },
  go({ p, g, k }) {
    // A bow, and both are off to their own side.
    halo(g, 0, 0, [36, 34, 28, 0, 0, 0, 0][k], A, 0.28);
    if (k < 3) { mask(p, BACK[0] + [0, 4, 11][k], BACK[1] + [2, 1, -4][k], BACK[2] + k * 0.3, A, -1, { turn: k * 0.17 }); mask(p, FRONT[0] - [0, 4, 11][k], FRONT[1] + [3, 2, -2][k], FRONT[2] - k * 0.3, B, 1, { turn: k * 0.17 }); return; }
    gone(p, -24, 2, -40, -20, k - 3, B); gone(p, 26, -6, 40, -26, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.32);
    mask(p, 11, -4 + (k % 2), 0.1, A, -1); mask(p, -13, 2 - (k % 2), -0.14, B, 1);
    rush(p, g, k, n, { long: 28, stretch: 1.08 });
  },
};
