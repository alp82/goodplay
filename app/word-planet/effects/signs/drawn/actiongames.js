import { A, at, B, dust, form, gone, halo, hash, key, N, pressed, rays, rush } from "./_lib.js";

// An arcade machine that plays with itself, and is so good at it that it jumps and pays out.
const FLOOR = 28;
/** What is seen on its screen, 22 by 16, from its upper left corner. */
function game(s, x, y, t, mode) {
  if (mode === "dark") { s.rect(x, y, 22, 16, N[0]); s.line(x + 2, y + 5, x + 6, y + 1, N[2]); return; }
  if (mode === "line") { s.rect(x, y, 22, 16, N[0]); s.rect(x, y + 7, 22, 2, N[7]); return; }
  if (mode === "dot") { s.rect(x, y, 22, 16, N[0]); s.rect(x + 9, y + 7, 4, 2, N[7]); return; }
  if (mode === "white") { s.rect(x, y, 22, 16, N[7]); return; }
  s.rect(x, y, 22, 16, N[1]);
  for (let q = 0; q < 5; q += 1) s.px(x + 1 + Math.floor(hash(q, 1) * 20), y + ((Math.floor(hash(q, 2) * 16 + t * 14)) % 16), N[4]);
  const f = Math.floor(t * 20);
  const ship = Math.round(8 + Math.sin(t * 5.2) * 6);
  const foe = Math.round(6 + Math.sin(t * 2.6) * 4);
  const left = mode === "won" ? 0 : mode === "last" ? 1 : 3;
  for (let q = 0; q < left; q += 1) s.sprite(f % 8 < 4 ? ["a.a", "aaa", "a.a"] : ["a.a", "aaa", ".a."], { a: B[5] }, x + foe + q * 4 - (left === 1 ? -4 : 0), y + 2 + (q % 2) * 2);
  s.sprite([".a.", "aaa", "a.a"], { a: A[5] }, x + ship, y + 12);
  if (f % 4 < 2) s.rect(x + ship + 1, y + 11 - (f % 8), 1, 3, N[7]);
  if (mode === "hit") rays(s, x + 11, y + 5, 1, 6, 8, A, { heat: f % 2 ? 7 : 5 });
  if (mode === "won") for (let q = 0; q < 9; q += 1) s.px(x + 2 + ((q * 7 + f) % 19), y + 2 + ((q * 5 + f) % 9), q % 2 ? A[6] : N[7]);
}
function machine(p, { t = 0, mode = "game", stick = 0, press = -1, blink = 0 } = {}) {
  // Its body, a little from the side.
  form(p, (s, c) => s.poly([[-17, -32], [17, -32], [17, FLOOR], [-17, FLOOR]], c), A, { base: 4, hi: 7, lo: 2 });
  p.poly([[17, -30], [22, -26], [22, FLOOR - 3], [17, FLOOR]], A[2]);
  p.rect(18, -20, 2, 30, A[1]);
  // The sign on top.
  p.rect(-15, -30, 30, 8, mode === "dark" ? N[2] : blink ? N[7] : B[5]);
  if (mode !== "dark") for (let q = 0; q < 6; q += 1) p.rect(-13 + q * 5, -28, 2, 4, (q + Math.floor(t * 8)) % 3 === 0 ? N[7] : blink ? B[4] : A[4]);
  p.rect(-14, -20, 28, 22, N[1]);
  p.rect(-14, -20, 28, 1, N[0]);
  game(p, -11, -17, t, mode);
  // The board with a stick and two buttons leans towards us.
  form(p, (s, c) => s.poly([[-17, 3], [17, 3], [20, 11], [-20, 11]], c), B, { base: 4, hi: 6, lo: 2, soft: false });
  p.line(-9, 7, -9 + stick * 3, 0, N[6]);
  p.circle(-9 + stick * 3.6, -1, 3, (d, a) => N[a < -0.5 && a > -2.4 ? 7 : 5]);
  for (const [q, x] of [3, 10].entries()) { p.ellipse(x + 0.5, 7, 2.6, 1.8, A[2]); p.ellipse(x + 0.5, press === q ? 7 : 6, 2.6, 1.8, press === q ? N[7] : A[5]); }
  // Where the coin goes in, and where one comes out.
  p.rect(-11, 14, 22, 12, A[2]);
  p.rect(-10, 15, 20, 10, A[3]);
  p.rect(-7, 16, 5, 6, N[1]); p.rect(2, 16, 5, 6, N[1]);
  p.rect(-5, 17, 1, 4, mode === "dark" ? N[3] : B[6]); p.rect(4, 17, 1, 4, mode === "dark" ? N[3] : B[6]);
  p.rect(-17, FLOOR, 5, 2, N[2]); p.rect(12, FLOOR, 5, 2, N[2]);
}
const coin = (p, x, y, turn) => { const w = Math.max(0.7, Math.abs(Math.cos(turn)) * 3.6); p.ellipse(x, y, w + 1.2, 5, A[0]); p.ellipse(x, y, w, 3.8, (d, a) => (d > 0.6 ? A[a < 0 ? 6 : 3] : A[5])); if (w > 2) p.rect(x - 0.5, y - 2, 1, 4, N[7]); };
export const sign = {
  area: "action", groups: ["Action games"], long: { come: 0.6, stay: 2.6, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It falls on its feet, and its screen goes on as old screens do.
    const s = [[0.7, 0.6, -20], [0.86, 1.1, -3], [1.16, 0.8, 0], [0.95, 1.06, 0], [1.02, 0.98, 0]][k] ?? [1, 1, 0];
    halo(g, 0, 0, k < 5 ? 18 : 34, A, k < 5 ? 0.12 : 0.3);
    pressed(p, 0, FLOOR, s[0], s[1], (q) => machine(q, { mode: k < 5 ? "dark" : k < 6 ? "dot" : k < 7 ? "line" : k < 8 ? "white" : "game", t: 0 }), { dy: s[2] });
    if (k < 2) for (const x of [-12, 0, 12]) p.line(x, -34 + k * 3, x, -28 + k * 3, A[5]);
    dust(p, 0, FLOOR + 1, t - 0.1, { wide: 28, r: 5, long: 0.35 });
  },
  stay({ p, g, t, k }) {
    const WON = 1.5;
    const e = t - WON;
    const mode = t > WON - 0.15 && e < 0 ? "hit" : e >= 0 && e < 0.75 ? "won" : t > 1 && e < 0 ? "last" : "game";
    const y = key(e, [0, 0], [0.1, -7, "out"], [0.22, 0, "in"], [0.28, 0], [0.36, -4, "out"], [0.46, 0, "in"]);
    const flat = (e >= 0.22 && e < 0.27) || (e >= 0.46 && e < 0.5);
    halo(g, 0, 0, mode === "won" ? 38 : 34, A, mode === "won" ? 0.3 + (k % 2) * 0.12 : 0.27);
    const stick = e >= 0 && e < 0.7 ? 0 : [-1, -1, 0, 1, 1, 0][Math.floor(k / 2) % 6];
    pressed(p, 0, FLOOR, flat ? 1.06 : 1, flat ? 0.93 : 1, (s) => machine(s, { t, mode, stick, press: e >= 0 && e < 0.7 ? -1 : k % 6 < 2 ? 0 : k % 6 === 4 ? 1 : -1, blink: mode === "won" && k % 2 }), { dy: y });
    // Three coins, each on its own way.
    for (const [q, [vx, vy, late]] of [[34, -95, 0.1], [-40, -80, 0.2], [52, -60, 0.3]].entries()) {
      const u = e - late;
      if (u < 0 || u > 0.72) continue;
      const falls = FLOOR - 3 - 18;
      let cy = 18 + vy * u + 150 * u * u;
      if (cy > falls + 18) cy = falls + 18 - Math.abs(Math.sin((u - 0.6) * 14)) * 4;
      coin(p, vx * 0.75 * u + (q === 1 ? -3 : 3), cy, u * 16 + q);
    }
    dust(p, 0, FLOOR + 1, e - 0.22, { wide: 24, r: 4, long: 0.3 });
  },
  go({ p, g, k }) {
    // The plug is pulled.
    const mode = ["white", "line", "dot", "dark"][k];
    halo(g, 0, 0, [34, 26, 14][k] ?? 0, A, 0.24);
    if (k < 4) return pressed(p, 0, FLOOR, [1, 1, 1.05, 0.7][k], [1, 1, 0.9, 1.05][k], (s) => machine(s, { mode }), { dy: k === 3 ? -3 : 0 });
    gone(p, 0, 26, 0, -28, k - 4, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.28);
    at(p, -8, 0, 0.1, (s) => pressed(s, 0, 0, 1.06, 0.94, (q) => machine(q, { t: k * 0.1, blink: k % 2 })));
    rush(p, g, k, n, { long: 32, stretch: 1.1, squash: 0.96 });
  },
};
