import { A, at, B, eyes, form, halo, key, N, pressed, rays, ring, rush, shine, wink } from "./_lib.js";

// Somebody small is filmed from the side, from above, from behind. And then so closely that the lens bumps into their nose.
const GROUND = 30;
/** The camera looks to the right. (x, y) is its middle. */
function camera(p, x, y, a, { flip = false, spin = 0 } = {}) {
  at(p, x, y, a, (s) => {
    for (const [cx, cy, r] of [[-7, -13, 8], [6, -12, 6]]) { form(s, (d, c) => d.circle(cx, cy, r, c), N, { base: 4, hi: 6, lo: 2 }); s.circle(cx, cy, 2, N[1]); for (let q = 0; q < 3; q += 1) { const b = spin + (q / 3) * Math.PI * 2; s.rect(cx + Math.cos(b) * r * 0.62 - 1, cy + Math.sin(b) * r * 0.62 - 1, 2, 2, N[1]); } }
    form(s, (d, c) => d.rect(-13, -7, 24, 15, c), B, { base: 4, hi: 6, lo: 2 });
    form(s, (d, c) => { d.poly([[11, -3], [18, -7], [18, 8], [11, 4]], c); }, N, { base: 5, hi: 7, lo: 3 });
    s.rect(17, -6, 2, 13, B[7]);
    s.rect(-10, -4, 3, 3, A[6]); s.rect(-10, 2, 9, 2, B[2]);
  }, flip);
}
/** The one who is filmed: from the front, the side, the back or from above. */
function hero(p, x, y, view, { mood = "calm", beat = 0 } = {}) {
  if (view === "above") { p.ellipse(x, y - 1, 11, 5, A[1]); form(p, (s, c) => s.ellipse(x, y - 4, 11, 6, c), A, { base: 3, hi: 5, lo: 1 }); form(p, (s, c) => s.circle(x, y - 6, 7, c), N, { base: 6, hi: 7, lo: 4 }); form(p, (s, c) => s.ellipse(x, y - 7, 7, 5, c), B, { base: 5, hi: 7, lo: 3, soft: false }); p.circle(x, y - 8, 2.600, N[7]); return; }
  for (const w of [-1, 1]) p.rect(x + w * 4 - 2, y - 7, 4, 7, A[2]);
  form(p, (s, c) => { s.poly([[x - 6, y - 19], [x + 6, y - 19], [x + 8, y - 5], [x - 8, y - 5]], c); }, A, { base: 4, hi: 6, lo: 2 });
  if (view === "back") { form(p, (s, c) => s.poly([[x - 7, y - 19], [x + 7, y - 19], [x + 11 + (beat % 2), y - 3], [x - 9 + (beat % 2), y - 3]], c), B, { base: 4, hi: 6, lo: 2 }); }
  else p.rect(x - 7, y - 10, 14, 2, B[5]);
  form(p, (s, c) => s.circle(x, y - 25, 9, c), N, { base: 7, hi: 7, lo: 4 });
  form(p, (s, c) => { if (view === "back") s.circle(x, y - 26, 9, c); else { s.shade(x - 10, y - 36, x + 10, y - 27, (u, v) => ((u - x) ** 2 + (v - y + 25) ** 2 < 92 ? c : 0)); } }, B, { base: 4, hi: 6, lo: 2 });
  p.rect(x - 9, y - 29, 18, 2, B[6]); form(p, (s, c) => s.circle(x, y - 36, 3.400, c), N, { base: 6, hi: 7, lo: 4 });
  if (view === "back") return;
  if (view === "side") { p.rect(x - 7, y - 26, 2, 3, N[0]); p.rect(x - 10, y - 23, 3, 3, N[7]); p.rect(x - 6, y - 20, 3, 1, N[0]); return; }
  if (mood === "ouch") { for (const w of [-1, 1]) { p.line(x + w * 6, y - 27, x + w * 2, y - 25, N[0]); p.line(x + w * 2, y - 25, x + w * 6, y - 23, N[0]); } p.circle(x, y - 21, 3, B[5]); p.rect(x - 2, y - 17, 5, 2, N[0]); }
  else { eyes(p, x, y - 25, { gap: 4, rx: 2, ry: 3, look: 0, shut: mood === "shut" }); p.rect(x - 1, y - 21, 3, 2, N[5]); p.arc(x, y - 21, 4, 1.200, 0.5, 2.64, N[0]); }
}
const cone = (g, x0, y0, a, long, k = 0.36) => { const [c, s] = [Math.cos(a), Math.sin(a)]; shine(g, [[x0 - s * 5, y0 + c * 5], [x0 + s * 5, y0 - c * 5], [x0 + c * long + s * 15, y0 + s * long - c * 15], [x0 + c * long - s * 15, y0 + s * long + c * 15]], B, k); };
const floor = (p) => form(p, (s, c) => s.ellipse(8, GROUND + 1, 26, 5, c), A, { base: 2, hi: 4, lo: 1 });
const HX = 14;
export const sign = {
  area: "world", groups: ["Seen from"], shift: [-6, 1], long: { come: 0.55, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // Lights, somebody hops onto the spot, and the camera swings in.
    halo(g, 0, 0, 36, A, 0.28);
    floor(p);
    const s = key(t, [0, 0.3], [0.12, 1.15, "out"], [0.2, 0.94], [0.26, 1]);
    pressed(p, HX, GROUND, 2 - s, s, (q) => hero(q, HX, GROUND, t < 0.3 ? "front" : "side", { beat: k }));
    if (t > 0.18) { const x = key(t, [0.18, -30], [0.4, -20, "out"], [0.5, -22]); const y = key(t, [0.18, -18], [0.4, 8, "out"], [0.5, 6]); camera(p, x, y, key(t, [0.18, 0.9], [0.4, -0.12, "out"], [0.5, 0]), { spin: k }); if (t > 0.42) cone(g, x + 19, y, 0, 26); }
  },
  stay({ p, g, t, k }) {
    const e = t - 2.05;
    const HIT = 2.05;
    halo(g, 0, 0, 36, A, 0.28);
    floor(p);
    const x = key(t, [0.55, -22], [0.85, HX - 6, "io"], [1.2, HX - 6], [1.5, 35, "io"], [1.72, 35], [1.92, 38, "out"], [HIT, 33, "in"], [HIT + 0.08, 38, "out"], [2.5, 38], [3, -22, "io"]);
    const y = key(t, [0.55, 6], [0.85, -26, "io"], [1.2, -26], [1.5, 5, "io"], [2.5, 5], [2.75, -28, "io"], [3, 6]);
    const isLeft = t < 0.7 || t > 2.75;
    const isAbove = (t >= 0.7 && t < 1.35) || (t > 2.6 && t <= 2.75);
    const view = t < 0.7 || t > 2.85 ? "side" : t < 1.32 ? "above" : t < 1.42 ? "back" : t < 1.6 ? "back" : "front";
    const spin = Math.floor(k / 2) * 0.7;
    const isNear = e >= 0 && e < 0.4;
    if (isAbove) { hero(p, HX, GROUND, t > 2.6 ? "front" : "above", {}); camera(p, x, y, Math.PI / 2, { spin }); cone(g, x, y + 18, Math.PI / 2, 30); }
    else if (isLeft) { hero(p, HX, GROUND, view, { beat: Math.floor(k / 3) }); camera(p, x, y, y > 0 ? 0 : (6 - y) * 0.03, { spin }); if (y > 0) cone(g, x + 19, y, 0, 26); }
    else {
      pressed(p, HX, GROUND, isNear && e < 0.1 ? 0.86 : 1, 1, (s) => hero(s, HX, GROUND, view, { mood: isNear ? "ouch" : t > 1.62 && t < 1.7 ? "shut" : "calm", beat: Math.floor(k / 2) }), { dx: isNear && e < 0.1 ? -2 : Math.round(ring(e - 0.1, 2, 30, 0.3)) });
      camera(p, x + 5, y - 1, 0, { flip: true, spin }); if (!isNear) cone(g, x - 14, y, Math.PI, 14);
    }
    if (e >= 0 && e < 0.12) rays(p, HX + 9, 5, 4, e < 0.05 ? 12 : 15, 9, N, { turn: 0.2, w: e < 0.05 ? 2 : 1 });
    if (e > 0.12 && e < 0.45) for (const q of [0, 1, 2]) { const a = t * 9 + q * 2.1; wink(p, HX + Math.cos(a) * 12, -10 + Math.sin(a) * 3, 1, N[7], B[6]); }
  },
  go({ p, g, k }) {
    // The picture closes around them, and that is a wrap.
    halo(g, 0, 0, [36, 30, 18, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) {
      floor(p); hero(p, HX, GROUND, "front", { mood: "calm" }); if (k < 2) camera(p, -22 - k * 6, 6 - k * 6, -k * 0.3, {});
      const r = [33, 24, 15, 5][k];
      for (let y = -46; y < 43; y += 1) for (let x = -53; x < 57; x += 1) { const d = Math.hypot(x - HX, y - 6); if (d > r) { const i = (y + p.ty) * p.w + x + p.tx; if (p.C[i] !== undefined) p.C[i] = 0; } }
      return p.ring(HX, 6, r + 1, 2, (_, a) => (a < 0 ? N[7] : B[6]));
    }
    wink(p, HX, 6, [6, 3, 1][k - 4], N[7], B[6]);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    floor(p); hero(p, -20, GROUND, "side", { beat: k }); camera(p, 16, 6, 0, { flip: true, spin: k * 1.2 });
    cone(g, -3, 6, Math.PI, 12, 0.3);
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
