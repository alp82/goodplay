import { A, at, B, ball, form, gone, halo, key, N, pressed, rays, ring, rush, whiten, wink } from "./_lib.js";

// Nobody holds it, and it is played: sticks tilt, buttons go down. Then all of them at once, until one jumps off its spring and comes back.
const BUTTONS = [[17, -8], [23, -3], [17, 2], [11, -3]];
function pad(p, { left = [0, 0], right = [0, 0], down = [], cross = -1, off = null, lit = true } = {}) {
  const body = (s, c) => {
    s.ellipse(-17, -2, 13, 11, c);
    s.ellipse(17, -2, 13, 11, c);
    s.rect(-18, -12, 36, 19, c);
    s.beam(-20, 2, -24, 14, 13, c);
    s.beam(20, 2, 24, 14, 13, c);
  };
  // Its shoulders look out behind it.
  form(p, (s, c) => { s.rect(-24, -16, 12, 6, c); s.rect(12, -16, 12, 6, c); }, A, { base: 2, hi: down.includes("r") ? 2 : 4 });
  form(p, body, A, { base: 4, hi: 7, lo: 2 });
  // The light in its middle.
  p.rect(-4, -8, 8, 3, lit ? N[7] : A[1]);
  p.rect(-4, -5, 8, 1, A[2]);
  for (const [k, [x, y]] of [[-20, -3], [-17, -6], [-14, -3], [-17, 0]].entries()) p.rect(x - 1, y - 1, 3, 3, k === cross ? N[7] : N[1]);
  p.rect(-18, -4, 3, 3, N[1]);
  for (const [k, [x, y]] of BUTTONS.entries()) {
    const isDown = down.includes(k);
    p.circle(x + 0.5, y + 1.5, 3.1, A[1]);
    if (k === off) { p.rect(x, y, 1, 3, N[5]); continue; }
    p.circle(x + 0.5, y + (isDown ? 1.5 : 0), 3.1, (d, a) => (isDown ? N[7] : B[a < -0.6 && a > -2.6 && d > 0.3 ? 6 : a > 0.5 && a < 2.6 && d > 0.6 ? 3 : 4]));
  }
  for (const [x, [dx, dy]] of [[-9, left], [9, right]]) {
    p.circle(x, 7, 5.2, N[0]);
    p.arc(x, 7, 5.4, 1, 0.3, 2.9, A[6]);
    p.line(x, 7, x + dx * 0.7, 7 + dy * 0.7, N[2]);
    ball(p, x + dx * 1.7, 6 + dy * 1.7, 4.1, 3.7, N, { base: 4 });
  }
}
const SIDE = (way) => (s) => { for (let i = 0; i < s.C.length; i += 1) { const x = (i % s.w) - s.tx; if (way < 0 ? x >= 0 : x < 0) s.C[i] = 0; } };
export const sign = {
  area: "action", groups: ["Controls"], long: { come: 0.55, stay: 2.6, go: 0.3, fast: 5 },
  come({ p, g, t, k }) {
    // Two halves are thrown at each other, and the blow turns it on.
    const far = [17, 12, 5, 0][k] ?? 0;
    halo(g, 0, 0, key(t, [0.1, 0], [0.2, 40, "out"], [0.5, 32]), A, 0.34);
    if (far > 0) {
      for (const way of [-1, 1]) pressed(p, 0, 0, 1, 1, (s) => { pad(s, { lit: false }); SIDE(way)(s); }, { dx: way * far, dy: far * 0.3 * way });
      for (const way of [-1, 1]) for (const y of [-6, 1, 8]) p.rect(way > 0 ? 34 + far * 0.2 : -34 - far * 0.2 - 8, y + far * 0.3 * way, 8, 1, A[5]);
      return;
    }
    const s = k === 3 ? [0.92, 1.1] : k === 4 ? [1.06, 0.93] : k === 5 ? [0.98, 1.03] : [1, 1];
    pressed(p, 0, 4, ...s, (q) => pad(q, { lit: k > 5 ? k % 2 === 1 || k > 7 : false, left: [0, k === 4 ? 2 : 0], right: [0, k === 4 ? 2 : 0] }));
    if (k === 3) whiten(p);
    if (k === 3 || k === 4) for (const y of [-1, 1]) { p.beam(0, y * 19, 0, y * (k === 3 ? 30 : 32), k === 3 ? 3 : 1, N[7]); for (const x of [-1, 1]) p.line(x * 6, y * 19, x * (k === 3 ? 12 : 14), y * 28, A[6]); }
  },
  stay({ p, g, t, k }) {
    // What the hands that nobody sees do, picture by picture.
    const isWild = t >= 1.15 && t < 1.7;
    const f = Math.floor(k / 2);
    const left = isWild ? [[2, 0], [0, 2], [-2, 0], [0, -2]][f % 4] : t < 0.35 ? [0, 0] : t < 0.75 ? [2, 0] : t < 1.1 ? [-2, 0] : [0, 0];
    const right = isWild ? [[-2, 0], [0, -2], [2, 0], [0, 2]][f % 4] : t > 0.5 && t < 0.9 ? [0, -2] : [0, 0];
    const down = isWild ? [f % 4, (f + 2) % 4, "r"] : t > 0.2 && t < 0.35 ? [2] : t > 0.5 && t < 0.6 ? [2] : t > 0.85 && t < 1 ? [1] : [];
    // The button that had enough.
    const e = t - 1.7;
    const isOff = e >= 0 && e < 0.65;
    const x = isWild ? (f % 2 ? 1 : -1) : 0;
    const lands = ring(t - 2.35, 2, 30, 0.25);
    halo(g, 0, 0, isWild ? 38 + (f % 2) * 3 : 32, A, isWild ? 0.44 : 0.34);
    const lean = isWild ? 0 : key(t, [0.3, 0], [0.42, 0.09, "out"], [0.72, 0.09], [0.85, -0.09, "out"], [1.06, -0.09], [1.15, 0]);
    pressed(p, 0, 8, 1, e >= 0.65 && e < 0.7 ? 0.9 : e >= 0 && e < 0.05 ? 1.07 : 1, (q) => at(q, x, lands, lean, (s) => pad(s, { left, right, down: isOff ? [] : down, off: isOff ? 0 : null, cross: isWild ? f % 4 : t > 2.45 && t < 2.55 ? 1 : -1, lit: isOff ? f % 2 === 0 : true })));
    if (isWild) for (const way of [-1, 1]) for (const [q, y] of [-16, -7, 3].entries()) { const o = (f + q) % 3; p.line(way * (34 + o * 2), y - o * 0.6, way * (38 + o * 2), y - 1 - o, o ? A[6] : N[7]); }
    if (isOff) {
      const u = e / 0.65;
      const [bx, by] = [17 + Math.sin(u * Math.PI) * 9, -8 - 92 * u * (1 - u)];
      const w = Math.abs(Math.cos(u * Math.PI * 3)) * 3.2 + 0.6;
      p.ellipse(bx, by, 3.4, Math.max(1.2, w), (d, a) => B[a < 0 ? 6 : 4]);
      if (u > 0.4 && u < 0.6) wink(p, bx + 5, by - 4, u < 0.5 ? 2 : 3, N[7], A[6]);
      if (e < 0.12) rays(p, 17, -8, 4, 10, 7, N, { turn: 0.3 });
    }
    if (e >= 0.65 && e < 0.8) rays(p, 17, -8, 5, e < 0.7 ? 9 : 12, 8, e < 0.7 ? N : A, { heat: e < 0.7 ? 7 : 5 });
  },
  go({ p, g, k }) {
    // Its light goes out, and it is pulled apart again.
    halo(g, 0, 0, [34, 22, 0, 0, 0, 0][k], A, 0.3);
    if (k < 2) return pressed(p, 0, 4, k ? 0.93 : 1.05, k ? 1.08 : 0.95, (s) => pad(s, { lit: false, left: [0, 2], right: [0, 2] }));
    if (k < 4) {
      const far = k === 2 ? 5 : 13;
      for (const way of [-1, 1]) pressed(p, way * 14, 0, k > 2 ? 1.25 : 1, k > 2 ? 0.7 : 1, (s) => { pad(s, { lit: false }); SIDE(way)(s); }, { dx: way * far, dy: -way * far * 0.35 });
      return wink(p, 0, 0, k === 2 ? 7 : 3, N[7], A[6]);
    }
    for (const way of [-1, 1]) gone(p, way * 16, -way * 4, way * 42, -way * 12, k - 3, way < 0 ? A : B);
  },
  fast({ p, g, k, n }) {
    halo(g, 6, 0, 40, A, 0.3, 0.6);
    at(p, -5, 0, -0.12, (s) => pad(s, { left: [2, 0], right: [2, 0], down: [k % 4] }));
    rush(p, g, k, n, { long: 22, stretch: 1.08 });
  },
};
