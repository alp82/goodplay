import { A, at, B, form, gone, halo, key, M, N, pressed, rays, ring, rush, shine, smoke, wink } from "./_lib.js";

// Somebody opens a treasure chest. A boot. A fish. A duck. The chest is a little embarrassed, and finds a gem after all.
const [X, Y] = [0, 32];
function chest(p, lid) {
  // Behind: the lid, seen from inside once it stands open.
  const back = Y - 20;
  if (lid > 0.5) {
    form(p, (s, c) => { s.poly([[X - 27, back + 1], [X - 25, back - 12 * lid], [X - 18, back - 17 * lid], [X + 18, back - 17 * lid], [X + 25, back - 12 * lid], [X + 27, back + 1]], c); }, M, { base: 2, hi: 5, lo: 1 });
    p.rect(X - 21, back - 12 * lid, 42, 12 * lid, M[1]);
  }
  p.poly([[X - 26, back], [X + 26, back], [X + 23, back + 5], [X - 23, back + 5]], N[0]);
  if (lid > 0.5) p.poly([[X - 20, back + 1], [X + 20, back + 1], [X + 18, back + 5], [X - 18, back + 5]], A[6]);
}
function front(p, lid, face) {
  const top = Y - 17;
  form(p, (s, c) => s.rect(X - 27, top, 54, 18, c), M, { base: 4, hi: 6, lo: 2 });
  for (const y of [5, 11]) p.rect(X - 26, top + y, 52, 1, M[2]);
  for (const x of [-27, -11, 9, 25]) form(p, (s, c) => s.rect(X + x - (x > 20 ? 2 : 0), top - 1, 4, 20, c), N, { base: 5, hi: 7, lo: 3, soft: false });
  if (lid <= 0.5) {
    form(p, (s, c) => { s.poly([[X - 27, top], [X - 26, top - 9], [X - 19, top - 15], [X + 19, top - 15], [X + 26, top - 9], [X + 27, top]], c); }, M, { base: 4, hi: 7, lo: 2 });
    for (const x of [-27, -11, 9, 25]) p.poly([[X + x - (x > 20 ? 2 : 0), top], [X + x - (x > 20 ? 2 : 0) + (x < -20 ? 2 : 0), top - 13], [X + x + 3, top - 13], [X + x + 3, top]], N[5]);
  }
  form(p, (s, c) => s.rect(X - 6, top - 3, 12, 12, c), N, { base: 6, hi: 7, lo: 3 });
  // The lock looks where the others look.
  if (face === "shy") { p.rect(X - 4, top + 1, 3, 1, N[0]); p.rect(X + 1, top + 1, 3, 1, N[0]); p.rect(X - 1, top + 5, 2, 1, N[0]); }
  else { p.rect(X - 3, top, 2, 3, N[0]); p.rect(X + 1, top, 2, 3, N[0]); if (face === "glad") p.arc(X, top + 2, 4, 1.4, 0.4, 2.74, N[0]); else p.rect(X - 1, top + 5, 2, 2, N[0]); }
}
const THINGS = [
  (p) => { form(p, (s, c) => { s.rect(-6, -11, 9, 15, c); s.poly([[-6, 2], [4, 1], [12, 5], [12, 10], [-6, 10]], c); }, B, { base: 4, hi: 6, lo: 2 }); p.rect(-6, 9, 19, 2, N[1]); p.rect(-6, -9, 9, 2, B[6]); for (const y of [-5, -2, 1]) p.rect(0, y, 4, 1, N[7]); p.poly([[8, 4], [11, 4], [10, 7]], N[0]); },
  (p) => { form(p, (s, c) => { s.ellipse(-1, 0, 11, 6.500, c); s.poly([[8, 0], [16, -7], [14, 0], [16, 7]], c); s.poly([[-3, -5], [4, -10], [5, -4]], c); }, A, { base: 4, hi: 7, lo: 2 }); p.circle(-6, -1, 2.6, N[7]); p.rect(-7, -1, 2, 2, N[0]); p.arc(0, 0, 5, 1, -0.9, 0.9, A[2]); p.arc(4, 0, 5, 1, -0.9, 0.9, A[2]); },
  (p) => { form(p, (s, c) => { s.ellipse(1, 4, 11, 7, c); s.circle(-6, -5, 6.500, c); s.poly([[8, 2], [15, -5], [13, 5]], c); }, N, { base: 6, hi: 7, lo: 4 }); form(p, (s, c) => s.ellipse(-13, -4, 4, 2, c), M, { base: 4, hi: 6, lo: 2, soft: false }); p.rect(-9, -8, 2, 3, N[0]); p.arc(3, 3, 6, 1.4, 0.3, 2.6, N[4]); },
  (p) => { form(p, (s, c) => s.poly([[-11, -4], [-6, -11], [6, -11], [11, -4], [0, 11]], c), B, { base: 5, hi: 7, lo: 3 }); p.poly([[-10, -4], [-5, -4], [0, 10]], B[6]); p.poly([[-4, -4], [4, -4], [0, 10]], B[7]); p.poly([[5, -4], [10, -4], [0, 10]], B[3]); p.line(-10, -4, 10, -4, N[7]); p.poly([[-5, -10], [0, -5], [5, -10]], B[7]); },
];
const thing = (p, k, x, y, a, s = 1) => at(p, x, y, a, (q) => (s === 1 ? THINGS[k](q) : pressed(q, 0, 0, s, s, THINGS[k])));
const light = (g, k = 0.34) => { shine(g, [[X - 20, Y - 19], [X + 20, Y - 19], [X + 30, Y - 56], [X + 16, Y - 60], [X, Y - 61], [X - 16, Y - 60], [X - 30, Y - 56]], A, k * 0.5); shine(g, [[X - 17, Y - 19], [X + 17, Y - 19], [X + 21, Y - 45], [X, Y - 49], [X - 21, Y - 45]], A, k * 0.6); };
export const sign = {
  area: "world", groups: ["Things"], long: { come: 0.6, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It falls, rattles, and cannot wait to be opened.
    halo(g, 0, 0, 36, A, 0.28);
    const y = key(t, [0, -26], [0.14, 0, "in"], [0.22, -5, "out"], [0.3, 0, "in"]);
    const lid = key(t, [0.36, 0], [0.46, 1.25, "out"], [0.54, 1]);
    const s = t >= 0.14 && t < 0.19 ? 0.82 : 1;
    if (lid > 0.5) light(g);
    pressed(p, X, Y, 2 - s, s, (q) => { chest(q, lid); if (lid > 0.5) thing(q, 0, -3, key(t, [0.4, 10], [0.55, -17, "out"]), -0.3); front(q, lid, "calm"); }, { dx: t > 0.28 && t < 0.38 ? (k % 2 ? 2 : -2) : 0, dy: y });
    smoke(p, X, Y, (t - 0.14) / 0.25, { many: 6, wide: 58, rise: 5, r: 4 });
  },
  stay({ p, g, t, k }) {
    // Each jumps up, shows itself, and goes over the side.
    const START = [-0.15, 0.6, 1.2, 1.95];
    const isGem = t >= START[3] && t < 2.78;
    halo(g, 0, 0, 36, isGem ? B : A, isGem ? 0.42 : 0.28);
    light(g, isGem ? 0.5 : 0.3);
    const jolt = START.some((s) => t >= s && t < s + 0.05) ? 1 : 0;
    chest(p, 1 + jolt * 0.12);
    const shown = START.map((s, q) => {
      const e = t - s;
      const last = q === 3;
      const goes = last ? 0.85 : q === 0 ? 0.6 : 0.48;
      if (e < 0) return null;
      if (e < goes) return [q, [-3, 2, 3, 0][q], key(e, [0, 12], [0.16, -22, "out"], [0.28, -17]), [-0.3, 0.25, 0, 0][q] + ring(e - 0.16, 0.3, 24, 0.3)];
      const v = e - goes;
      if (last) return v < 0.12 ? [q, 0, key(v, [0, -17], [0.12, 16, "in"]), 0] : null;
      const way = q === 1 ? 1 : -1;
      return v < 0.4 ? [q, way * (4 + v * 88), -17 - 60 * v + 330 * v * v, way * v * 9] : null;
    });
    // Before the round begins again, the boot is already there.
    if (t > 2.85) shown.push([0, -3, key(t, [2.85, 12], [2.98, -22, "out"]), -0.3]);
    for (const one of shown) if (one && Math.abs(one[1]) < 24) thing(p, ...one);
    front(p, 1, isGem ? "glad" : t > 1.62 && t < 1.95 ? "shy" : "calm");
    for (const one of shown) if (one && Math.abs(one[1]) >= 24 && one[2] < 32) thing(p, ...one, 0.8);
    if (t > 1.62 && t < 1.95) p.rect(X + 24, Y - 24 + Math.floor((t - 1.62) * 16), 2, 3, N[7]);
    const e = t - START[3] - 0.15;
    if (e >= 0 && e < 0.12) rays(p, 0, -20, 15, e < 0.05 ? 22 : 25, 12, N, { turn: 0.13 });
    if (e > 0.12 && e < 0.6 && k % 4 < 2) wink(p, [-9, 9][Math.floor(e * 5) % 2], -28, 4, N[7], B[6]);
  },
  go({ p, g, k }) {
    // Shut, locked, buried again.
    halo(g, 0, 0, [36, 34, 22, 0, 0, 0, 0][k], A, 0.26);
    if (k < 4) pressed(p, X, Y, [1.05, 1, 0.94, 0.8][k], [0.86, 1.04, 0.6, 0.2][k], (s) => { chest(s, 0); front(s, 0, "shy"); });
    smoke(p, X, Y, (k - 0.5) / 5.5, { many: 7, wide: 62, rise: 10, r: 6 });
    if (k > 2) gone(p, X, Y - 20, X + 6, -26, k - 3, B);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; chest(p, 1); thing(p, 0, -15, -18 + (k % 2) * 2, -0.4); thing(p, 3, 12, -20 - (k % 2) * 2, 0.2); front(p, 1, "glad"); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.04 });
  },
};
