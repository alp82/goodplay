import { A, at, B, bits, form, halo, key, N, pressed, rays, ring, rush, TAU, wink } from "./_lib.js";

// A door stands in the night, and it isn't quite shut. Who is in there looks out, sees us, and is more afraid than we are.
const [L, T, R, F] = [-17, -29, 17, 27];
/** `open` runs from 0 to 1. The door turns on its left side, and we look past it into the dark. */
function door(p, open, { eyes = null, hand = 0, shake = 0 } = {}) {
  const x = shake;
  // The frame, and a threshold that has been stepped on.
  form(p, (s, c) => { s.rect(L - 5 + x, T - 5, R - L + 10, F - T + 5, c); }, A, { base: 2, hi: 5, lo: 1 });
  form(p, (s, c) => s.rect(L - 8 + x, F - 1, R - L + 16, 4, c), A, { base: 3, hi: 5, lo: 1, soft: false });
  p.rect(L - 1 + x, T - 1, R - L + 2, F - T, A[0]);
  p.rect(L + x, T, R - L, F - T - 1, N[0]);
  if (eyes) {
    // They look out of the middle of what is open.
    const edge = L + (R - L) * Math.cos(open * 1.15) + open * 3 + x;
    const { ex = (Math.max(edge + 3, L) + R + x) / 2, y = -8, look = 0, lid = 0, wide = 0, small = 0 } = eyes;
    for (const way of [-1, 1]) {
      const cx = ex + way * (3.700 + wide * 0.4);
      const [rx, ry] = [2.700 + wide * 0.6 - small, (4 + wide * 1.300 - small) * (1 - lid)];
      if (ry < 1) { p.rect(cx - 2, y, 5, 1, B[4]); continue; }
      p.ellipse(cx, y, rx + 1, ry + 1, B[1]);
      p.ellipse(cx, y, rx, ry, (d, a) => (a > 0.3 && a < 2.8 && d > 0.6 ? B[6] : N[7]));
      const q = wide > 0.5 ? 1 : 2;
      p.rect(Math.round(cx + look - q / 2), Math.round(y - 1), q, q === 1 ? 2 : 3, N[0]);
    }
  }
  // The door itself: the further it is open, the narrower it is, and its edge comes towards us.
  const w = Math.round((R - L) * Math.cos(open * 1.15));
  const near = Math.round(open * 5);
  const xr = L + w + x;
  const line = (u, v) => [L + x + w * u, T - near * u * 0.8 + (F - 1 - T + near * u * 1.500) * v];
  form(p, (s, c) => s.poly([line(0, 0), line(1, 0), line(1, 1), line(0, 1)], c), A, { base: 4, hi: 6, lo: 2 });
  for (const [v0, v1] of [[0.08, 0.44], [0.54, 0.92]]) {
    p.poly([line(0.18, v0), line(0.82, v0), line(0.82, v1), line(0.18, v1)], A[2]);
    p.poly([line(0.26, v0 + 0.05), line(0.82, v0 + 0.05), line(0.82, v1), line(0.26, v1)], A[3]);
  }
  p.rect(xr, line(1, 0)[1] + 1, Math.max(1, near / 2), F - T + near * 0.7 - 2, A[1]);
  const [kx, ky] = line(0.86, 0.53);
  p.circle(kx, ky, 2, (d, a) => B[a < 0 ? 7 : 4]);
  // Three fingers hold on to its edge.
  if (hand > 0) for (let q = 0; q < 3; q += 1) { const fy = line(1, 0.3)[1] + q * 4; const l = Math.round(5 * hand); p.rect(xr - l + 2, fy, l, 3, B[4]); p.rect(xr - l + 2, fy, l, 1, B[6]); p.px(xr - l + 1, fy + 1, N[7]); }
}
export const sign = {
  area: "mood", groups: ["Fear"], long: { come: 0.65, stay: 3, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // A slit of light, and around it the dark gets a door.
    halo(g, 0, 0, 34, A, key(t, [0, 0.16], [0.4, 0.34]));
    if (k < 2) { p.rect(k ? 5 : 6, k ? -22 : -8, k ? 5 : 3, k ? 46 : 20, B[6]); p.rect(k ? 6 : 7, k ? -20 : -6, k ? 3 : 1, k ? 42 : 16, N[7]); return; }
    const w = key(t, [0.1, 0.35], [0.22, 1.08, "out"], [0.3, 1]);
    pressed(p, 6, 28, w, key(t, [0.1, 0.9], [0.22, 1.03], [0.3, 1]), (s) => door(s, key(t, [0.2, 0], [0.45, 0.62, "out"], [0.65, 0.64]), { eyes: t > 0.5 ? { lid: t > 0.55 ? 0 : 0.8 } : null }));
  },
  stay({ p, g, t, k }) {
    const SLAM = 1.72;
    const e = t - SLAM;
    const open = key(t, [0, 0.64], [0.3, 0.68], [0.85, 1.02, "io"], [1.45, 1.06], [SLAM - 0.1, 1.1], [SLAM, 0, "in"], [2.35, 0], [2.42, 0.12, "out"], [2.55, 0.12], [2.7, 0.64, "io"], [3, 0.64]);
    halo(g, 0, 0, 34, A, 0.32 + Math.sin(t * TAU / 1.5) * 0.04);
    let eyes = null;
    if (t < SLAM - 0.05) eyes = {
      y: -8 + key(t, [0.3, 0], [0.85, 2]),
      look: key(t, [0.5, 0], [0.55, -1.500, "snap"], [0.95, 1.500, "snap"], [1.25, 0, "snap"]),
      lid: (t > 0.42 && t < 0.52) || (t > 1.18 && t < 1.27) ? 0.9 : 0, wide: key(t, [1.36, 0], [1.44, 1, "out"]),
    };
    else if (t > 2.6) eyes = { y: -8 + key(t, [2.6, 9], [2.85, 0, "out"]), lid: t < 2.68 ? 0.8 : 0, small: key(t, [2.7, 0.8], [2.95, 0]) };
    const x = e >= 0 && e < 0.35 ? Math.round(ring(e, 2.400, 46, 0.35)) : t > 1.44 && t < SLAM - 0.05 ? (k % 2 ? 1 : 0) : 0;
    door(p, Math.max(0, open), { eyes, hand: key(t, [0.6, 0], [0.75, 1, "back"], [1.5, 1], [1.56, 0]), shake: x });
    if (t > 1.42 && t < 1.62) { for (const [q, a] of [-2.200, -1.570, -0.940].entries()) p.line(9 + Math.cos(a) * 9, -12 + Math.sin(a) * 8, 9 + Math.cos(a) * 13, -12 + Math.sin(a) * 13, q === 1 ? N[7] : B[6]); }
    // Bang: dust falls from the frame.
    if (e >= 0 && e < 0.12) rays(p, 0, -1, 30, e < 0.05 ? 37 : 40, 10, e < 0.05 ? N : B, { sy: 0.95, turn: 0.16 });
    bits(p, 0, -30, e, [[-90, 10, 2, 5], [80, 5, 2, 5], [-60, -20, 2, 4], [64, -26, 1, 6], [104, 30, 1, 4], [-110, 32, 1, 4]], A, { long: 0.55 });
    // One key turns twice in the lock.
    if (e > 0.36 && e < 0.58) wink(p, 12, 0, k % 4 < 2 ? 4 : 2, N[7], B[6]);
  },
  go({ p, g, k }) {
    // It shuts, and the night has never had a door.
    halo(g, 0, 0, 30, A, [0.34, 0.3, 0.26, 0.24, 0.2, 0.14, 0.1][k]);
    if (k < 3) return pressed(p, 0, 0, [1, 0.94, 0.5][k], [1, 1.02, 1][k], (s) => door(s, [0.3, 0, 0][k]));
    const h = [54, 34, 12, 3][k - 3];
    p.rect(-1, -h / 2, k < 5 ? 3 : 2, h, k < 5 ? B[6] : B[4]);
    p.rect(0, -h / 2 + 1, 1, Math.max(1, h - 2), N[7]);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.34);
    at(p, -5, 0, -0.05, (s) => door(s, 1.02, { eyes: { wide: 1, look: -1 } }));
    rush(p, g, k, n, { long: 30, stretch: 1.1, squash: 0.96 });
  },
};
