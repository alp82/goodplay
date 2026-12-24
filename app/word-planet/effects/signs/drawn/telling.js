import { A, at, B, bits, form, gone, halo, key, M, N, pressed, rays, rush, seg } from "./_lib.js";

// A pop-up book. A castle unfolds and a dragon looks over it, and on the next page there is a ship and what lives below it.
const Y0 = 20;
/** The open book, lying in front of us. `lift` is how far the page that is being turned has come, from 0 (right) to 1 (left). */
function book(p, lift = -1) {
  const page = (way, w = 32, drop = 5, tone = 7) => {
    for (let q = 0; q <= w; q += 1) {
      const u = q / w;
      const y = Y0 - Math.round(Math.sin(u * Math.PI * 0.8) * 3.200) + Math.round(u * drop * 0.4);
      const x = way * q;
      for (let h = 0; h < 9; h += 1) p.px(x, y + h, h === 0 ? N[tone] : way < 0 ? N[h > 6 ? 5 : 6] : N[h > 5 ? 4 : 5]);
      for (const h of [9, 10]) p.px(x, y + h, N[h === 9 ? 3 : 2]);
    }
  };
  form(p, (s, c) => s.poly([[-35, Y0 + 2], [35, Y0 + 2], [35, Y0 + 12], [-35, Y0 + 12]], c), B, { base: 3, hi: 5, lo: 1 });
  page(-1); page(1);
  // Lines of ink that nobody can read.
  for (const [x, y, l] of [[-28, 4, 9], [-27, 6, 12], [-13, 5, 7], [19, 4, 9], [8, 6, 9], [20, 6, 7]]) p.rect(x, Y0 + y - 2, l, 1, A[4]);
  p.rect(0, Y0 - 1, 1, 12, A[2]);
  p.poly([[20, Y0 + 10], [24, Y0 + 10], [24, Y0 + 17], [22, Y0 + 15], [20, Y0 + 17]], B[5]);
  if (lift >= 0 && lift <= 1) {
    const a = lift * Math.PI;
    const [tx, ty] = [Math.cos(a) * 32, -Math.sin(a) * 25];
    const n = 32;
    for (let q = 0; q <= n; q += 1) { const u = q / n; const bend = Math.sin(u * Math.PI) * 5 * Math.cos(a); const [x, y] = [tx * u, Y0 + ty * u - bend * 0.6]; for (let h = 0; h < 9; h += 1) p.px(Math.round(x), Math.round(y + h), h === 0 ? N[7] : N[a < 1.57 ? 6 : 5]); }
  }
}
/** Paper that stands: a flat shape with a white cut edge. `up` is how far it has unfolded. */
function paper(p, up, x, y, draw) {
  if (up <= 0.04) return;
  pressed(p, x, y, 1, up, draw);
}
const sheet = (p, pts, C, base) => { form(p, (s, c) => s.poly(pts, c), C, { base, hi: 7, lo: base - 2, soft: false }); };
function castle(p, up, beat) {
  paper(p, up * 0.96, 0, Y0, (s) => { sheet(s, [[-24, Y0], [-20, 2], [-14, 7], [-8, -2], [-2, 8], [6, 0], [14, 7], [20, 1], [25, Y0]], A, 2); });
  paper(p, up, 0, Y0, (s) => {
    for (const [x, w, h] of [[-13, 9, 31], [13, 9, 29], [0, 13, 38]]) {
      sheet(s, [[x - w / 2, Y0], [x - w / 2, Y0 - h + 8], [x + w / 2, Y0 - h + 8], [x + w / 2, Y0]], N, 5);
      sheet(s, [[x - w / 2 - 2, Y0 - h + 9], [x, Y0 - h - 3], [x + w / 2 + 2, Y0 - h + 9]], B, 4);
      s.rect(x - 1, Y0 - h + 13, 3, 5, A[2]);
      s.rect(x, Y0 - h - 8, 1, 6, A[3]); s.rect(x + 1, Y0 - h - 8 + (beat % 2), 4, 3, A[5]);
    }
    sheet(s, [[-20, Y0 + 1], [-20, 10], [20, 10], [20, Y0 + 1]], N, 6);
    for (let x = -19; x < 20; x += 7) s.rect(x, 7, 4, 3, N[6]);
    s.poly([[-4, Y0], [-4, 15], [0, 12], [4, 15], [4, Y0]], A[1]);
  });
}
function dragon(p, x, y, mouth, blink) {
  // A paper head on a paper neck, moved with a strip from below.
  sheet(p, [[x - 4, Y0 + 2], [x - 5, y + 4], [x + 4, y + 3], [x + 5, Y0 + 2]], A, 4);
  for (let q = y + 8; q < Y0; q += 5) p.rect(x - 4, q, 7, 1, A[2]);
  sheet(p, [[x - 7, y - 6], [x + 2, y - 8], [x + 13, y - 3], [x + 14, y + 1], [x + 1, y + 3], [x - 7, y + 5]], A, 5);
  if (mouth) { sheet(p, [[x + 1, y + 4], [x + 12, y + 6], [x + 10, y + 8], [x - 3, y + 7]], A, 4); p.rect(x + 3, y + 2, 9, 2, B[3]); }
  for (const q of [0, 1, 2]) p.poly([[x - 7 + q * 3, y - 6], [x - 8 + q * 3, y - 11], [x - 4 + q * 3, y - 7]], B[5]);
  p.rect(x + 2, y - 5, 3, blink ? 1 : 3, blink ? A[1] : N[7]); if (!blink) p.rect(x + 4, y - 4, 1, 2, N[0]);
  p.px(x + 12, y - 2, A[1]);
}
const flames = (p, x, y, e) => { if (e < 0 || e > 0.4) return; const l = key(e, [0, 4], [0.1, 20, "out"], [0.4, 22]); sheet(p, [[x, y], [x + l * 0.6, y - 5], [x + l * 0.55, y - 2], [x + l, y - 1], [x + l * 0.6, y + 2], [x + l * 0.7, y + 6], [x, y + 3]], B, 5); if (l > 10) sheet(p, [[x, y], [x + l * 0.5, y - 1], [x + l * 0.35, y + 3], [x, y + 2]], N, 7); };
function sea(p, up, x, tail, beat) {
  const waves = (dy, tone, off) => paper(p, up, 0, Y0, (s) => sheet(s, [[-30, Y0 + 2], [-30, Y0 - 4 - dy], ...Array.from({ length: 21 }, (_, k) => [-30 + k * 3, Y0 - 5 - dy + ((k + off) % 4 < 2 ? -2 : 1)]), [30, Y0 + 2]], A, tone));
  waves(7, 2, beat);
  if (tail > 0) paper(p, 1, 0, Y0, (s) => { const y = Y0 + 4 - tail * 22; sheet(s, [[-24, Y0], [-23, y + 8], [-31, y], [-26, y - 1], [-20, y + 4], [-14, y - 1], [-9, y], [-16, y + 8], [-15, Y0]], B, 4); });
  paper(p, up, x, Y0, (s) => at(s, x, Y0 - 6, Math.sin(beat * 0.8) * 0.07, (q) => {
    q.rect(0, -33, 2, 28, M[3]);
    sheet(q, [[3, -30], [15, -14], [3, -10]], N, 6); sheet(q, [[-2, -31], [-13, -12], [-2, -9]], N, 6);
    q.poly([[2, -33], [9, -31], [2, -29]], B[5]);
    sheet(q, [[-16, -7], [17, -7], [12, 4], [-11, 4]], M, 4);
    for (const w of [-8, 0, 8]) q.rect(w, -4, 3, 2, M[1]);
  }));
  waves(0, 4, beat + 2);
}
export const sign = {
  area: "story", groups: ["Telling"], long: { come: 0.65, stay: 3, go: 0.4, fast: 5 },
  come({ p, g, t, k }) {
    // It drops shut, opens, and out of it stands the castle.
    halo(g, 0, 0, 34, A, 0.3);
    if (t < 0.2) {
      const y = [-12, -3, 0, 0][k];
      form(p, (s, c) => s.rect(-2, Y0 + 1 + y, 36, 11, c), N, { base: 5, hi: 7, lo: 3 });
      form(p, (s, c) => { s.rect(-3, Y0 - 2 + y, 38, 4, c); s.rect(-4, Y0 - 1 + y, 4, 14, c); s.rect(-3, Y0 + 10 + y, 38, 3, c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
      return;
    }
    const lift = key(t, [0.15, 0], [0.35, 1, "io"]);
    book(p, lift < 1 ? lift : -1);
    const up = key(t, [0.3, 0], [0.45, 1.12, "out"], [0.55, 1]);
    castle(p, up, k);
    if (k === 8) rays(p, 0, 4, 26, 33, 11, N, { turn: Math.PI, sy: 0.95 });
  },
  stay({ p, g, t, k }) {
    const TURN = 1.35;
    const BACK = 2.65;
    const beat = Math.floor(k / 3);
    halo(g, 0, 0, 34, A, 0.3);
    const land = Math.max(key(t, [TURN - 0.12, 1], [TURN, 0, "in"]), key(t, [BACK + 0.12, 0], [BACK + 0.24, 1.1, "out"], [BACK + 0.32, 1]));
    const water = key(t, [TURN + 0.16, 0], [TURN + 0.28, 1.12, "out"], [TURN + 0.36, 1], [BACK - 0.12, 1], [BACK, 0, "in"]);
    const lift = t < 2 ? seg(t, TURN - 0.06, TURN + 0.2) : 1 - seg(t, BACK - 0.06, BACK + 0.16);
    book(p, lift > 0 && lift < 1 ? lift : -1);
    // The dragon comes up behind the wall, looks around, and warms the flags.
    const e = t - 0.8;
    const high = key(t, [0.15, 34], [0.4, -13, "back"], [1.12, -13], [1.24, 34, "in"]);
    if (land > 0.9 && t < TURN && t > 0.15) dragon(p, -23, high, e > 0 && e < 0.32, t > 0.55 && t < 0.63);
    castle(p, land, beat);
    if (e < 0.32) flames(p, -9, high + 3, e);
    if (water > 0) sea(p, water, 6 + Math.round(Math.sin(t * 5) * 1.500) + (t > 2.3 && t < 2.6 ? key(t, [2.3, 0], [2.4, 6, "out"], [2.6, 3]) : 0), key(t, [1.8, 0], [2, 1, "back"], [2.22, 1], [2.32, 0, "in"]), beat);
    // Its tail hits the water.
    const s = t - 2.32;
    if (s >= 0 && s < 0.4) { bits(p, -19, 10, s, [[-50, -120, 3, 6], [-20, -150, 2, 7], [14, -140, 3, 6], [46, -110, 2, 7], [70, -80, 2, 5]], A, { long: 0.4, g: 420 }); }
  },
  go({ p, g, k }) {
    // Folded down, shut, and back on its shelf.
    halo(g, 0, 0, 34, A, 0.3 * Math.max(0, 1 - k / 7));
    if (k < 3) { book(p, k ? 1 - k * 0.3 : -1); return castle(p, [0.7, 0.3, 0][k], 0); }
    if (k === 3) return form(p, (s, c) => s.rect(-19, Y0, 38, 13, c), B, { base: 4, hi: 6, lo: 2 });
    gone(p, 0, Y0 + 6, 34, -8, k - 4, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.34);
    at(p, -5, 0, -0.06, (s) => { book(s); castle(s, 1, k); });
    rush(p, g, k, n, { long: 30, stretch: 1.04 });
  },
};
