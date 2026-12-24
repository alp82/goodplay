import { A, at, B, dust, gone, halo, key, M, N, pressed, rays, rush, shine, TAU, whiten } from "./_lib.js";

// One ball, and with each bounce it is another one. The last has the wrong shape for that.
const FLOOR = 25;
const lit = (nx, ny) => { const l = -nx * 0.55 - ny * 0.7 + Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * 0.42; return l > 0.86 ? 2 : l > 0.42 ? 1 : l > -0.12 ? 0 : l > -0.5 ? -1 : -2; };
const step = (C, k) => C[Math.min(7, Math.max(0, k))];
/** A point of the ball's face, turned as the ball is: x, y, z. */
const spun = (nx, ny, a) => { const z = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)); return [nx * Math.cos(a) + ny * Math.sin(a), -nx * Math.sin(a) + ny * Math.cos(a), z]; };
const SPOTS = [[0, 0, 1], [0.86, 0.2, 0.45], [-0.62, 0.66, 0.42], [-0.7, -0.58, 0.42], [0.35, -0.87, 0.36], [0.4, 0.9, 0.2], [-0.98, 0.1, 0.1]];
const LOOKS = {
  football(nx, ny, a) { const [x, y, z] = spun(nx, ny, a); const isDark = SPOTS.some(([sx, sy, sz]) => (x - sx) ** 2 + (y - sy) ** 2 + (z - sz) ** 2 < 0.105); return isDark ? step(N, 1 + (lit(nx, ny) > 0 ? 1 : 0)) : step(N, 5 + lit(nx, ny)); },
  basketball(nx, ny, a) { const [x, y] = spun(nx, ny, a); const isLine = Math.abs(x) < 0.07 || Math.abs(y) < 0.07 || Math.abs(Math.hypot(x - 1.25, y) - 0.95) < 0.07 || Math.abs(Math.hypot(x + 1.25, y) - 0.95) < 0.07; return isLine ? B[0] : step(B, 4 + lit(nx, ny)); },
  tennis(nx, ny, a) { const [x, y] = spun(nx, ny, a); const isLine = Math.abs(Math.hypot(x - 1.2, y) - 0.86) < 0.09 || Math.abs(Math.hypot(x + 1.2, y) - 0.86) < 0.09; return isLine ? N[7] : step(A, 4 + lit(nx, ny)); },
  egg(nx, ny) { return step(M, (Math.abs(nx) > 0.7 && Math.abs(nx) < 0.8 ? 7 : 3) + (Math.abs(nx) > 0.7 && Math.abs(nx) < 0.8 ? 0 : lit(nx, ny))); },
};
function balls(p, what, x, y, a, sx = 1, sy = 1) {
  const r = what === "tennis" ? 10 : what === "football" ? 13 : 14;
  if (what === "egg") return at(p, x, y, a, (s) => {
    s.shade(-17, -10, 17, 10, (px, py, o) => { const [nx, ny] = [px / 17, py / 10]; if (Math.abs(ny) <= 1 - nx * nx) o.c = LOOKS.egg(nx, ny * (1 + nx * nx * 0.4)); });
    s.rect(-6, -4, 12, 1, N[7]); for (let q = -5; q < 6; q += 3) s.rect(q, -6, 1, 4, N[7]);
  });
  p.shade(x - r * sx, y - r * sy, x + r * sx, y + r * sy, (px, py, o) => { const [nx, ny] = [(px - x) / (r * sx), (py - y) / (r * sy)]; if (nx * nx + ny * ny <= 1) o.c = LOOKS[what](nx, ny, a); });
}
const RADIUS = { football: 13, basketball: 14, tennis: 10, egg: 10 };
/** The light that it throws on the ground, narrower the higher it is. */
const shadow = (g, x, high) => { const w = Math.round(17 - high * 0.22); if (w > 2) shine(g, Array.from({ length: 16 }, (_, k) => [x + Math.cos((k / 16) * TAU) * w, FLOOR + 1.500 + Math.sin((k / 16) * TAU) * 2.500]), A, 0.34); };
const LONG = 0.65;
/** The loop starts with the football up in the air, which is the picture that says it. */
const START = LONG * 3 + 0.35;
export const sign = {
  area: "action", groups: ["Sports"], long: { come: 0.55, stay: LONG * 4, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // It comes from far away, straight at us, drops, and is up in the air again.
    halo(g, 0, 0, 34, A, 0.26);
    const s = key(t, [0, 0.12], [0.2, 1.25, "in"], [0.3, 1]);
    const x = key(t, [0, 30], [0.2, 0, "out"]);
    const y = key(t, [0, -28], [0.18, -12, "out"], [0.32, FLOOR - 13, "in"], [0.55, -28, "out"]);
    if (t < 0.15) for (let q = 1; q < 6; q += 1) { const v = Math.max(0, t - q * 0.025); p.circle(key(v, [0, 30], [0.2, 0, "out"]), key(v, [0, -28], [0.2, -12, "out"]), Math.max(0.7, key(v, [0, 0.12], [0.2, 1.25, "in"]) * 13 - q), A[Math.max(2, 6 - q)]); }
    shadow(g, 0, FLOOR - y - 13);
    // It turns towards the angle at which the loop takes it over.
    balls(p, "football", x, y, START * 5 - (0.55 - t) * 9, s, s);
    if (k === 6 || k === 7) rays(p, 0, FLOOR, k * 6 - 20, k * 9 - 31, 14, k === 6 ? N : A, { sy: 0.34, turn: 0.2 });
    if (t >= 0.3) dust(p, 0, FLOOR, t - 0.3, { wide: 22, r: 4, long: 0.35 });
  },
  stay({ p, g, t: since }) {
    const t = (since + START) % (LONG * 4);
    const n = Math.floor(t / LONG + 1e-6) % 4;
    const e = t - n * LONG;
    // It is what it is from one blow to the next.
    const what = ["basketball", "tennis", "egg", "football"][n];
    halo(g, 0, 0, 34, e < 0.1 ? A : A, e < 0.05 ? 0.5 : 0.26);
    const r = RADIUS[what];
    const high = { basketball: 34, tennis: 46, egg: 26, football: 40 }[what];
    const u = e / LONG;
    const base = FLOOR - r;
    if (what === "egg") {
      // Up to one side, down on its tip, off to the other, and it has to turn around for the last one.
      const x = key(e, [0, 0], [0.24, 17], [0.4, -16, "io"], [0.65, 0]);
      const y = key(e, [0, base], [0.14, -8, "out"], [0.26, base + 1, "in"], [0.34, base - 16, "out"], [0.44, base, "in"], [0.55, base - 9, "out"], [0.65, base, "in"]);
      shadow(g, x, FLOOR - y);
      balls(p, what, x, y, key(e, [0, 0.2], [0.26, 7.6, "line"], [0.45, 2.7, "line"], [0.65, 0, "line"]));
      for (const [at0, dx] of [[0.26, 17], [0.44, -16]]) if (e >= at0 && e < at0 + 0.12) rays(p, dx, FLOOR, 5, e < at0 + 0.05 ? 10 : 13, 8, N, { sy: 0.5 });
    } else {
      const y = base - 4 * high * u * (1 - u);
      const isFlat = e < 0.05 || e > LONG - 0.051;
      shadow(g, 0, FLOOR - y - r);
      if (isFlat) balls(p, what, 0, FLOOR - r * 0.74, n + t * 5, 1.2, 0.74);
      else balls(p, what, 0, y, t * 5, u < 0.2 || u > 0.8 ? 0.94 : 1, u < 0.2 || u > 0.8 ? 1.08 : 1);
      if (u > 0.05 && u < 0.3) for (const x of [-r + 2, 0, r - 2]) p.line(x, y + r + 2, x, y + r + 9 - u * 10, A[5]);
    }
    if (e < 0.05) whiten(p);
    if (e < 0.15) rays(p, 0, FLOOR, 16 + e * 40, 23 + e * 60, 14, e < 0.05 ? N : A, { sy: 0.34, turn: 0.2 });
    dust(p, 0, FLOOR, e, { wide: 22, r: 4, long: 0.35 });
  },
  go({ p, g, k }) {
    // A kick, and it is in the net of the sky.
    halo(g, 0, 0, 34, A, [0.26, 0.45, 0.3, 0, 0, 0, 0][k]);
    if (k === 0) return balls(p, "football", 0, -4, 0, 0.94, 1.08);
    if (k === 1) { balls(p, "football", 4, 8, 1, 0.95, 1.05); whiten(p); return rays(p, -8, 18, 8, 18, 10, N, { w: 2 }); }
    if (k === 2) { for (let q = 4; q > 0; q -= 1) p.circle(12 - q * 3, -6 + q * 4, 8 - q, A[6 - q]); return balls(p, "football", 13, -8, 2, 0.6, 0.6); }
    gone(p, 12, -6, 34, -28, k - 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    const a = -(k / n) * TAU;
    pressed(p, -6, 0, 1.14, 0.9, (s) => balls(s, "football", -6, 0, a, 1.35, 1.35));
    rush(p, g, k, n, { long: 36, stretch: 1.02, squash: 1 });
  },
};
