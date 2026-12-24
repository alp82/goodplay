import { at, B, eyes, form, gone, key, N, ring, rush, wink } from "./_lib.js";

// A spider comes down on its thread, slowly and full of dread. Then it sees us, and climbs back twice as fast.
// It throws no light of its own: it would rather not be seen.
const TOP = -42;
/** Its web, in the corner up there. */
function web(p, x = 0, shake = 0) {
  const pts = [-1.9, -1.2, -0.45, 0.45, 1.2, 1.9].map((a) => [Math.sin(a) * 40 + x, TOP + Math.cos(a) * 15 * (Math.abs(a) > 1.5 ? 0.2 : 1) + (Math.abs(a) < 1.5 ? 3 : 1)]);
  for (const [q, y] of pts) p.line(x, TOP, q, y + shake, N[5]);
  for (const r of [0.5, 1]) for (let k = 1; k < pts.length; k += 1) { const [a, b] = [pts[k - 1], pts[k]]; const at1 = (q) => [x + (q[0] - x) * r, TOP + (q[1] - TOP) * r]; const [c, d] = [at1(a), at1(b)]; const m = [(c[0] + d[0]) / 2, (c[1] + d[1]) / 2 - 2 * r + shake]; p.line(...c, ...m, N[r === 1 ? 6 : 4]); p.line(...m, ...d, N[r === 1 ? 6 : 4]); }
}
const thread = (p, x, y) => p.line(0, TOP, x, y - 11, N[6]);
/** The spider, its body at (x, y). `pull` draws its legs up, `beat` moves them. */
function spider(p, x, y, { a = 0, pull = 0, beat = 0, mood = "calm", look = 0 } = {}) {
  at(p, x, y, a, (s) => {
    for (const way of [-1, 1]) for (let q = 0; q < 4; q += 1) {
      const swing = Math.sin(beat + q * 1.6 + (way > 0 ? 1 : 0)) * 2.2;
      const [kx, ky] = [way * (15 + (q === 1 || q === 2 ? 5 : 0)), -13 + q * 7 + swing - pull * 5];
      const [fx, fy] = [way * (key(q, [0, 17], [1, 28], [2, 27], [3, 17]) - pull * 9), key(q, [0, -25], [1, -6], [2, 14], [3, 24]) + swing * 1.4 - pull * (q > 1 ? 12 : 9)];
      for (const [C, w] of [[N[1], 3.6]]) { s.beam(way * 7, -3 + q * 3, kx, ky, w, C); s.beam(kx, ky, fx, fy, w - 0.8, C); }
      s.line(way * 7, -4 + q * 3, kx, ky - 1, N[5]); s.line(kx, ky - 1, fx, fy, N[4]);
    }
    form(s, (q, c) => { q.ellipse(0, -1, 12.5, 11.5, c); }, N, { base: 3, hi: 6, lo: 1 });
    // A mark on its back that means well, and the face.
    s.poly([[-3, -11], [3, -11], [0, -7]], B[5]);
    if (mood === "calm") eyes(s, 0, 0, { gap: 5, rx: 3, ry: 3.4, look, up: 1 });
    if (mood === "shut") eyes(s, 0, 0, { gap: 5, shut: true, ink: N[7] });
    if (mood === "wild") eyes(s, 0, -1, { gap: 5, rx: 4, ry: 5, look: 0, up: 0 });
    if (mood === "wild") s.circle(0, 7, 2.2, N[0]); else for (const q of [-2, 1]) s.rect(q, 6, 2, 3, N[7]);
    for (const q of [-2, 2]) s.rect(q - 0.5, -6, 2, 2, N[7]);
  });
}
const REST = 6;
export const sign = {
  area: "good", groups: ["Fears"], long: { come: 0.6, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, t }) {
    // It falls out of its web, and the thread holds just in time.
    web(p, 0, Math.round(ring(t - 0.25, 3, 24, 0.3)));
    const y = key(t, [0, -30], [0.25, 12, "in"], [0.38, 1, "out"], [0.48, 9], [0.56, REST]);
    if (t > 0.02) { thread(p, 0, y); spider(p, 0, y, { pull: key(t, [0, 1], [0.25, 0], [0.32, 0.8], [0.45, 0]), beat: t * 6, mood: t < 0.3 ? "shut" : "calm" }); }
  },
  stay({ p, t, k }) {
    const SEE = 1.05;
    const RUN = 1.35;
    const HID = 1.7;
    const OUT = 2.2;
    const beat = Math.floor(k / 2);
    const y = key(t < SEE ? Math.floor(t * 5 + 0.01) / 5 : t, [0, REST], [0.3, REST + 2], [SEE, REST + 6], [SEE + 0.08, REST, "out"], [RUN, REST + 1], [HID, -62, "in"], [OUT, -62], [2.4, -30, "out"], [2.65, -30], [3.1, REST + 2], [3.2, REST]);
    const x = t < SEE ? Math.round(Math.sin(Math.floor(t * 5 + 0.01) * 1.196) * 3) : 0;
    const isRun = t >= RUN && t < HID;
    web(p, 0, isRun ? (beat % 2 ? 2 : 0) : t > HID ? Math.round(ring(t - HID, 4, 22, 0.4)) : 0);
    if (y > -60) {
      const isWild = t >= SEE && t < HID;
      thread(p, x, y);
      spider(p, x + (isWild && !isRun ? (beat % 2 ? 1 : 0) : 0), y, { a: x * 0, pull: isWild ? (isRun ? 0.3 : 1) : t > OUT && t < 2.7 ? 0.8 : 0.1, beat: isRun ? k * 2.2 : Math.floor(t * 5 + 0.01) * 1.1, mood: isWild ? "wild" : (t > 0.45 && t < 0.53) || (t > 2.5 && t < 2.6) ? "shut" : "calm", look: t < SEE ? (t < 0.5 ? -1 : 1) : t > OUT ? (t < 2.5 ? -1 : 1) : 0 });
      if (t >= SEE && t < RUN) for (const w of [-1, 0, 1]) p.beam(w * 9, y - 17 - (w ? 0 : 3), w * 13, y - 23 - (w ? 0 : 3), 2, B[6]);
      if (isRun) for (const w of [-1, 1]) p.rect(w * 12, Math.min(28, Math.round(y) + 22), 1, 11, N[7]);
    } else {
      // Nobody here. Nobody at all.
      if (t > HID + 0.05) { const l = key(t, [HID, 0], [HID + 0.2, 1], [OUT, 1]); p.line(0, TOP, Math.round(Math.sin(Math.floor(t * 6) * 2.2) * 3), TOP + 28 * l, N[5]); }
    }
    // Only its web is still in the picture: what is above it does not exist.
    for (let v = -47; v < TOP - 1; v += 1) for (let q = -54; q < 58; q += 1) { const i = (v + p.ty) * p.w + q + p.tx; if (i >= 0) p.C[i] = 0; }
  },
  go({ p, k }) {
    // Up, and the web is taken along.
    if (k < 3) { web(p, 0, k); spider(p, 0, [-2, -18, -40][k], { pull: 1, mood: "wild", beat: k * 2 }); }
    if (k === 3) for (const w of [-14, 0, 14]) p.rect(w, -36, 1, 16, N[7]);
    for (let v = -47; v < TOP - 1; v += 1) for (let q = -54; q < 58; q += 1) { const i = (v + p.ty) * p.w + q + p.tx; if (i >= 0) p.C[i] = 0; }
    gone(p, 0, -14, 14, -38, k - 3, B);
    if (k === 6) wink(p, 14, -38, 1, N[7]);
  },
  fast({ p, g, k, n }) {
    p.tx -= 5; p.line(14, TOP, 0, -4, N[6]); web(p, 14); spider(p, 0, 7, { a: 0.35, beat: (k / n) * 6.28, mood: "wild" }); p.tx += 5;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
