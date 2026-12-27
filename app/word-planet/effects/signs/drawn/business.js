import { A, at, B, bits, dust, form, gone, halo, key, M, N, pressed, rays, ring, seg, wink } from "./_lib.js";

// An octopus sells ice cream, and has an arm for everything. With every coin the stall grows. Then somebody comes with a really large coin, and buys the stall. So it starts again, with a crate.
const FLOOR = 36;
const TOP = 15;
function cone(p, x, y, C = N, large = 1) {
  if (large > 1) {
    p.poly([[x - 7, y - 2], [x + 7, y - 2], [x, y + 12]], N[0]); form(p, (s, c) => s.poly([[x - 6, y - 2], [x + 6, y - 2], [x, y + 10]], c), M, { base: 4, hi: 6, lo: 2, soft: false });
    p.line(x - 3, y - 1, x + 2, y + 4, M[2]); p.line(x + 3, y - 1, x - 2, y + 4, M[2]);
    form(p, (s, c) => { s.ellipse(x, y - 6, 8, 7, c); for (const [q, l] of [[-6, 3], [-1, 5], [4, 2]]) s.rect(x + q, y - 3, 3, l, c); }, C, { base: C === N ? 6 : 5, hi: 7, lo: 3 }); p.circle(x + 1, y - 14, 2, A[5]);
    return;
  }
  p.poly([[x - 4, y - 1], [x + 4, y - 1], [x, y + 7]], N[0]); p.poly([[x - 2, y - 1], [x + 3, y - 1], [x, y + 5]], M[5]); p.circle(x, y - 3, 4, N[0]); p.circle(x, y - 3, 3, C[C === N ? 7 : 5]); p.px(x - 1, y - 5, N[7]);
}
function coin(p, x, y, r = 3, face = 1) {
  p.ellipse(x, y, Math.max(1.5, r * face) + 1, r + 1, N[0]); p.ellipse(x, y, Math.max(1.5, r * face), r, A[r > 4 ? 4 : 5]);
  if (r > 4 && face > 0.4) { p.ring(x, y, r, 1.5, A[6]); p.circle(x, y - r * 0.1, r * 0.35, N[7]); p.poly([[x - r * 0.3, y], [x + r * 0.3, y], [x, y + r * 0.5]], N[7]); } else p.rect(x, y - 2, 1, 3, N[7]);
}
/** One arm, from the body to a hand, with a bend and pale suckers. */
function arm(p, x, y, hx, hy, bend = 5) {
  const at0 = (u) => [x + (hx - x) * u, y + (hy - y) * u + Math.sin(u * Math.PI) * bend];
  for (const [w, c] of [[6.4, N[0]], [4.6, B[4]]]) for (let k = 0; k <= 12; k += 1) p.circle(...at0(k / 12), (w / 2) * (1 - k / 40), c);
  for (const u of [0.3, 0.5, 0.7]) { const [a, b] = at0(u); p.rect(Math.round(a), Math.round(b + 1), 1, 1, B[6]); }
  p.circle(hx, hy, 1.8, B[6]);
}
/** The octopus: `sits` shows all of it, on the floor. */
function octopus(p, x, y, { look = [0, 0], face = "", sits = false, tall = 1, wide = 1, hat = true } = {}) {
  pressed(p, x, y + 14, wide, tall, (s) => {
    if (sits) for (const [a, b] of [[-18, 13], [18, 13], [-11, 15], [11, 15], [-4, 16], [4, 16]]) { s.beam(x + a * 0.4, y + 7, x + a, y + b, 6.6, N[0]); s.beam(x + a * 0.4, y + 7, x + a, y + b, 4.8, B[Math.abs(a) > 12 ? 3 : 4]); s.circle(x + a, y + b, 1.5, B[6]); }
    form(s, (d, c) => { d.ellipse(x, y - 2, 13, 12, c); d.poly([[x - 11, y + 2], [x + 11, y + 2], [x + 9, y + 12], [x - 9, y + 12]], c); }, B, { base: 4, hi: 6, lo: 2 });
    for (const way of [-1, 1]) {
      const ex = x + way * 5;
      if (face === "happy") { s.line(ex - 3, y + 1, ex, y - 2, N[0]); s.line(ex, y - 2, ex + 3, y + 1, N[0]); s.line(ex - 3, y + 2, ex, y - 1, N[0]); s.line(ex, y - 1, ex + 3, y + 2, N[0]); continue; }
      const r = face === "oh" ? 5 : 4;
      s.circle(ex, y, r + 0.8, N[0]); s.circle(ex, y, r, N[7]);
      if (face === "rich") { s.circle(ex, y, 2.6, A[5]); s.rect(ex, y - 1, 1, 2, N[7]); } else if (face === "shut") { s.rect(ex - 4, y - 5, 8, 5, B[4]); s.rect(ex - 4, y, 8, 1, N[0]); } else s.rect(ex - 1 + look[0], y - 1 + look[1], 3, 3, N[0]);
    }
    if (face === "oh" || face === "rich") s.rect(x - 2, y + 6, 4, 4, N[0]); else { s.rect(x - 2, y + 7, 4, 1, N[0]); s.px(x - 3, y + 6, N[0]); s.px(x + 2, y + 6, N[0]); }
    // A paper cap.
    if (hat) { form(s, (d, c) => d.poly([[x - 8, y - 12], [x - 6, y - 18], [x + 6, y - 18], [x + 8, y - 12]], c), N, { base: 7, hi: 7, lo: 5, soft: false }); s.rect(x - 7, y - 14, 14, 2, A[4]); }
  });
}
const WIDTH = [0, 15, 22, 27];
/** The stall behind and in front of the octopus, at each of its three sizes. */
function back(p, size, k) {
  if (size < 2) return;
  const w = WIDTH[size];
  for (const way of [-1, 1]) p.rect(way * (w - 3) - 1, -16, 3, 32, N[5]);
  if (size > 2) { p.rect(-1, -28, 3, 8, N[4]); cone(p, 0, -32, N, 2); for (const q of [-1, 1]) p.circle(q * 14, -28, 2, (Math.floor(k / 4) + (q > 0 ? 1 : 0)) % 2 ? N[7] : A[3]); }
}
function front(p, size) {
  if (!size) return;
  const w = WIDTH[size];
  if (size === 1) { form(p, (s, c) => s.rect(-w, TOP, w * 2, FLOOR - TOP, c), M, { base: 4, hi: 6, lo: 2, soft: false }); for (const y of [21, 28]) p.rect(-w + 1, y, w * 2 - 2, 1, M[1]); for (const x of [-11, 9]) p.rect(x, TOP + 1, 2, 19, M[3]); return; }
  form(p, (s, c) => s.rect(-w, TOP + 3, w * 2, FLOOR - TOP - 3, c), A, { base: 4, hi: 5, lo: 2, soft: false });
  form(p, (s, c) => s.rect(-w - 2, TOP, w * 2 + 4, 4, c), N, { base: 6, hi: 7, lo: 4, soft: false });
  if (size > 2) for (const x of [-18, 0, 18]) cone(p, x, 27, x ? B : N); else cone(p, 0, 27, B);
}
function awning(p, size) {
  if (size < 2) return;
  const w = WIDTH[size] + 3;
  const n = size > 2 ? 10 : 8;
  const low = -13;
  const cell = (w * 2) / n;
  p.poly([[-w + 3, low - 12], [w - 3, low - 12], [w + 1, low + 1], [-w - 1, low + 1]], N[0]);
  for (let q = 0; q < n; q += 1) {
    const [x0, x1] = [-w + q * cell, -w + (q + 1) * cell];
    const c = q % 2 ? N : A;
    p.poly([[x0 * 0.9, low - 11], [x1 * 0.9, low - 11], [x1, low - 1], [x0, low - 1]], c[q % 2 ? 7 : 5]);
    p.circle((x0 + x1) / 2, low - 1, cell / 2, c[q % 2 ? 6 : 4]);
  }
  p.rect(-w * 0.9, low - 12, w * 1.8, 1, N[7]);
}
/** Somebody who wants ice cream, feet at (x, y). */
function guest(p, x, y, C, { happy = false, rich = false, hand = null, tall = 1, way = 1, beat = 0 } = {}) {
  pressed(p, x, y, 1, tall, (s) => {
    const base = C === N ? 6 : 4;
    if (hand) { s.beam(x, y - 8, ...hand, 5, N[0]); s.beam(x, y - 8, ...hand, 3.2, C[base]); }
    for (const q of [-4, 1]) s.rect(x + q, y - 3 - (beat && q > 0 ? 1 : 0), 3, 3, N[2]);
    form(s, (d, c) => { d.circle(x, y - 14, 7.5, c); d.rect(x - 7, y - 14, 15, 11, c); }, C, { base, hi: 7, lo: base - 2, soft: false });
    for (const q of [-3, 2]) if (happy) { s.px(x + q - 1 + way * 2, y - 14, N[0]); s.px(x + q + way * 2, y - 15, N[0]); s.px(x + q + 1 + way * 2, y - 14, N[0]); } else s.rect(x + q + way * 2, y - 16, 2, 4, N[0]);
    s.rect(x - 1 + way * 2, y - 10, 3, happy ? 2 : 1, N[0]);
    if (rich) { form(s, (d, c) => { d.rect(x - 9, y - 23, 19, 3, c); d.rect(x - 6, y - 29, 13, 7, c); }, N, { base: 2, hi: 4, lo: 0, soft: false }); s.rect(x - 6, y - 25, 13, 2, A[5]); s.rect(x - 4, y - 11, 9, 2, N[1]); }
  });
}
const LONG = 4.8;
const [CLONK, LIFT, OFF, CRATE, STALL, SHOP] = [1.4, 2, 2.3, 3, 3.5, 4];
const [LEFT, RIGHT] = [-41, 41];
/** Everybody is served at once: a cone to the left, a coin from the right, and the scoops fly. */
function busy(p, t, k) {
  const beat = Math.floor(k / 4) % 2;
  arm(p, -9, 8, -30, beat ? 6 : 12, 6); cone(p, -31, beat ? 1 : 7, beat ? B : N);
  arm(p, 9, 8, 29, beat ? 12 : 7, 6); coin(p, 30, beat ? 9 : 4);
  arm(p, -10, 3, -17, beat ? -4 : 0, -3); arm(p, 10, 3, 17, beat ? 0 : -4, -3);
  if (beat) { p.circle(-17, -9, 3.4, N[0]); p.circle(-17, -9, 2.4, N[7]); } else { p.circle(17, -9, 3.4, N[0]); p.circle(17, -9, 2.4, A[5]); }
}
const pile = (p, many) => { for (let q = 0; q < many; q += 1) { const [x, y] = [16 - (q >= 4 ? 7 : 0), TOP - 2 - (q % 4) * 3]; p.rect(x - 4, y - 1, 8, 4, N[0]); p.rect(x - 3, y, 6, 2, A[q % 2 ? 5 : 6]); } };
function scene(p, t, k) {
  const beat = Math.floor(k / 4) % 2;
  const size = t < LIFT ? 3 : t < CRATE ? 0 : t < STALL ? 1 : t < SHOP ? 2 : 3;
  const since = t - (size === 1 ? CRATE : size === 2 ? STALL : SHOP);
  const pops = t < LIFT ? 1 : key(since, [0, 0.5], [0.08, 1.07, "out"], [0.16, 0.96], [0.24, 1]);
  const shake = Math.max(0, ring(t - CLONK, 2, 30, 0.25));
  const serves = t < 1 || t > SHOP + 0.25;
  const face = serves ? "" : t < CLONK - 0.02 ? "" : t < CLONK + 0.15 ? "oh" : t < LIFT ? "rich" : t < 2.6 ? "oh" : t < 2.75 ? "shut" : t < CRATE ? "" : "happy";
  const look = serves ? [beat ? -2 : 1, beat ? 0 : 1] : t < CLONK ? [1, -1] : t > 2.75 && t < CRATE ? [0, 1] : [2, 0];
  pressed(p, 0, FLOOR, 2 - pops, pops, (s) => {
    back(s, size, k);
    if (size) { octopus(s, 0, 4, { look, face }); front(s, size); awning(s, size); }
  }, { dy: Math.round(shake) });
  if (serves) { busy(p, t, k); pile(p, t < 1 ? 3 + Math.floor(t / 0.25) : 2); }
  // The usual customers.
  if (t < 1.2 || t > SHOP + 0.05) {
    const w = t < 1.2 ? seg(t, 1, 1.2) : 1 - seg(t, SHOP + 0.05, SHOP + 0.25);
    const hop = Math.sin(w * Math.PI) * 6;
    guest(p, LEFT - w * 4, FLOOR - hop, N, { way: 1, happy: beat === 1 || w > 0, tall: 1 - w * (w > 0.9 ? 1 : 0.5) });
    guest(p, RIGHT + w * 4, FLOOR - hop, A, { way: -1, happy: beat === 0 || w > 0, hand: w ? null : [31, beat ? 24 : 17], tall: 1 - w * (w > 0.9 ? 1 : 0.5) });
  }
  // The one who buys more than ice cream.
  if (t > 1.05 && t < LIFT) {
    const hop = Math.abs(Math.sin(seg(t, 1.05, 1.35) * Math.PI * 2)) * 5;
    guest(p, RIGHT, FLOOR - hop, N, { rich: true, way: -1, tall: key(t, [1.05, 0.3], [1.15, 1.1], [1.2, 1]), hand: t < CLONK ? [36, 12 - hop] : [33, 24], happy: t > CLONK + 0.3 });
    const [x, y] = [key(t, [1.3, 34], [CLONK, 24, "in"]), key(t, [1.05, 8], [1.3, 0], [1.34, -2], [CLONK, 5, "in"])];
    if (t > 1.15) coin(p, x, y + shake, 10);
    if (t >= CLONK && t < CLONK + 0.1) rays(p, 24, 5, 12, t < CLONK + 0.05 ? 18 : 23, 10, N);
    if (t > CLONK + 0.25 && t < CLONK + 0.4) wink(p, 18, -2, [3, 6, 3][Math.floor((t - CLONK - 0.25) / 0.05)] ?? 2, N[7], A[6]);
    arm(p, 9, 8, t < CLONK + 0.1 ? 14 : 20, 10, 5);
  }
  if (t >= LIFT && t < CRATE) {
    // Up with it, and away. What is left is an octopus, and a lot of money.
    const e = t - LIFT;
    const up = key(e, [0, 0], [0.12, -8, "out"], [0.3, -6]);
    octopus(p, -8, 20 - Math.max(0, ring(e, 5, 20, 0.2)), { look, face, sits: true, tall: t > CRATE - 0.12 ? 0.8 : 1, wide: t > CRATE - 0.12 ? 1.15 : 1 });
    coin(p, 19, FLOOR - 10, 10, 1);
    if (t < OFF) {
      const run = key(e, [0, 0], [0.12, 0], [0.3, 5, "in"]);
      guest(p, 32 + run, FLOOR, N, { way: 1, rich: true, happy: true, beat }); for (const w of [-7, 7]) { p.beam(32 + run + w, 26, 32 + run + w * 1.3, 5 + up, 5, N[0]); p.beam(32 + run + w, 26, 32 + run + w * 1.3, 5 + up, 3, N[6]); }
      pressed(p, 32, FLOOR, 0.6, 0.6, (s) => at(s, 32, 0, 0, (q) => { back(q, 3, k); front(q, 3); awning(q, 3); }), { dx: run, dy: up - 23 });
    } else { gone(p, 34, 2, 46, -34, Math.round((t - OFF) / 0.05), A); dust(p, 40, FLOOR, t - OFF, { wide: 10, r: 4, long: 0.35, many: 2 }); }
  }
  // With each coin there is more of it.
  if (size === 1 || size === 2) {
    const [from, to] = size === 1 ? [CRATE, STALL] : [STALL, SHOP];
    const e = t - from;
    const hops = Math.sin(seg(e, 0.05, 0.2) * Math.PI) * 6;
    guest(p, LEFT + 6 * (size === 1 ? 1 : 0), FLOOR - (size === 1 ? hops : 0), N, { way: 1, tall: size === 1 ? key(e, [0.02, 0.2], [0.12, 1.1], [0.2, 1]) : 1, happy: e > 0.25 || size === 2 });
    if (size === 2) guest(p, RIGHT, FLOOR - hops, A, { way: -1, tall: key(e, [0.02, 0.2], [0.12, 1.1], [0.2, 1]), happy: e > 0.25 });
    const u = seg(t, to - 0.28, to);
    const way = size === 1 ? -1 : 1;
    if (e > 0.2) { arm(p, way * 9, 8, way * 20, 8, 5); if (u > 0) coin(p, way * (33 - 27 * u), 12 - Math.sin(u * Math.PI) * 22, 4, Math.abs(Math.cos(u * 7))); }
    if (size === 2) { arm(p, -9, 8, -29, 9, 6); cone(p, -30, 4, B); }
  }
  if (t >= CRATE && since < 0.3) { dust(p, 0, FLOOR, since, { wide: WIDTH[size] + 12, r: 5, long: 0.3 }); if (since < 0.1) rays(p, 0, 6, WIDTH[size] + 10, WIDTH[size] + (since < 0.05 ? 15 : 19), 14, N, { sy: 0.9 }); }
  bits(p, 0, -20, t - SHOP - 0.04, [[-120, -60, 3, 5], [-70, -110, 2, 7], [70, -110, 2, 7], [120, -60, 3, 5]], A, { long: 0.35, g: 300 });
}
export const sign = {
  area: "building", groups: ["Business"], shift: [0, 3], long: { come: 0.65, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    // The stall drops, the octopus comes up behind it, and there is a queue at once.
    halo(g, 0, 2, 28, B, 0.26);
    const s = key(t, [0, 0.2], [0.14, 1.06, "out"], [0.22, 0.96], [0.3, 1]);
    const up = key(t, [0.18, 30], [0.34, 0, "back"]);
    pressed(p, 0, FLOOR, 2 - s, s, (q) => { back(q, 3, k); if (up < 26) octopus(q, 0, 4 + up, { look: [-2, 0] }); front(q, 3); awning(q, 3); });
    dust(p, 0, FLOOR, t - 0.1, { wide: 34, r: 5, long: 0.3 });
    const w = 1 - seg(t, 0.36, 0.56);
    if (w < 1) { guest(p, LEFT - w * 4, FLOOR - Math.sin(w * Math.PI) * 6, N, { way: 1, tall: 1 - w * 0.6 }); guest(p, RIGHT + w * 4, FLOOR - Math.sin(w * Math.PI) * 6, A, { way: -1, tall: 1 - w * 0.6 }); }
    if (t > 0.5) { busy(p, 0, 0); pile(p, 3); }
  },
  stay({ p, g, t, k }) { halo(g, 0, 2, 28, B, 0.26); scene(p, t, k); },
  go({ p, g, k }) {
    halo(g, 0, 2, [28, 26, 18, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) return pressed(p, 0, FLOOR, [1.03, 0.7, 0.3][k], [0.86, 0.5, 0.16][k], (s) => scene(s, 0, 0));
    gone(p, 0, 24, 26, -34, k - 3, A);
  },
};
