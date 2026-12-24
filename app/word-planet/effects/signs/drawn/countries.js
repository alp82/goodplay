import { A, at, B, halo, key, N, pressed, rays, rush, TAU, wink } from "./_lib.js";

// A small earth turns, and wherever it shows a new side somebody plants another flag.
const [X, Y, R] = [0, 7, 19];
const LAND = [[-0.2, 0.42, 0.5], [0.25, 0.15, 0.36], [0.05, -0.38, 0.4], [1.5, 0.5, 0.42], [1.95, 0.12, 0.34], [1.62, -0.42, 0.22], [2.7, 0.35, 0.6], [3.3, 0.5, 0.5], [3.1, -0.05, 0.3], [3.75, -0.5, 0.33], [4.6, 0.3, 0.42], [4.9, -0.2, 0.32], [5.5, 0.62, 0.3]];
function earth(p, turn, r = R, x = X, y = Y) {
  p.circle(x, y, r + 1, B[1]);
  p.circle(x, y, r, (d, a) => {
    const [nx, ny] = [Math.cos(a) * d, Math.sin(a) * d];
    const nz = Math.sqrt(Math.max(0, 1 - d * d));
    const lat = Math.asin(Math.max(-1, Math.min(1, -ny)));
    const lon = Math.atan2(nx, nz) + turn;
    const l = -nx * 0.6 - ny * 0.55 + nz * 0.5;
    const s = l > 0.72 ? 1 : l > 0.12 ? 0 : l > -0.28 ? -1 : -2;
    if (Math.abs(lat) > 1.12) return N[5 + Math.max(-2, Math.min(2, s + 1))];
    const isLand = LAND.some(([lo, la, size]) => { const dl = Math.abs(((lon - lo + Math.PI) % TAU + TAU) % TAU - Math.PI) * Math.cos(lat); return dl * dl + (lat - la) ** 2 < size * size * (0.8 + 0.4 * Math.sin(lon * 5 + lat * 7)); });
    return isLand ? A[4 + s + (s > 0 ? 1 : 0)] : B[Math.max(1, 3 + s + (d < 0.45 && l > 0.9 ? 1 : 0))];
  });
  // The air around it, only where the sun is.
  p.arc(x, y, r + 1, 1, -3.000, -1.100, B[6]);
}
const clouds = (p, turn) => { for (const [lo, la, w] of [[0.4, 0.3, 7], [2.3, -0.3, 9], [4.2, 0.55, 6]]) { const a = lo - turn * 1.35; if (Math.cos(a) > 0.1) { const x = X + Math.sin(a) * R * Math.cos(la); const y = Y - Math.sin(la) * R; const l = w * Math.cos(a); p.rect(Math.round(x - l / 2), Math.round(y), Math.round(l), 2, N[7]); p.rect(Math.round(x - l / 2 + 2), Math.round(y) + 2, Math.max(1, Math.round(l - 3)), 1, N[5]); } } };
// The last flag is larger than the others, because nobody would dare to say something.
const PIRATE = ["..................", "......wwwwww......", ".....wwwwwwww.....", ".....weewweew.....", ".....weewweew.....", ".....wwwwwwww.....", "......wwwwww......", "..ww...w.w.w..ww..", "..www........www..", "....www....www....", "......wwwwww......", "....www....www....", "..www........www..", "..ww..........ww..", ".................."];
const SIZE = (which) => (which === 5 ? [18, 15] : [12, 9]);
// Six flags that no country has.
const FLAGS = [
  (x, y) => (y < 3 ? A[5] : y > 5 ? A[3] : N[7]),
  (x, y) => ((x - 5) ** 2 + (y - 4) ** 2 < 6 ? A[5] : N[7]),
  (x, y) => (x === 4 || y === 4 || x === 5 ? N[7] : B[4]),
  (x) => (x < 4 ? B[5] : x > 8 ? A[5] : N[7]),
  (x, y) => (x < y || x < 8 - y ? A[5] : y < 4 ? N[7] : B[4]),
  // The last one is not a country at all.
  (x, y) => (PIRATE[y]?.[x] === "w" ? N[7] : PIRATE[y]?.[x] === "e" ? B[5] : N[1]),
];
/** A flag that stands on the earth's skin and points away from its middle. */
function flag(p, a, high, which, beat, r = R) {
  if (high <= 0.05) return;
  const long = (which === 5 ? 22 : 19) * high;
  const [wide, tall] = SIZE(which);
  at(p, X, Y, a, (s) => {
    s.rect(0, -r - long, 1, long + 1, N[6]);
    s.rect(-1, -r - long - 1, 3, 2, A[6]);
    if (high > 0.6) for (let q = 0; q < wide; q += 1) { const wave = Math.round(Math.sin(q * 0.75 - beat * 0.9) * (0.3 + q * 0.1)); for (let v = 0; v < tall; v += 1) { const c = FLAGS[which](q, v); s.rect(1 + q, -r - long + 1 + v + wave, 1, 1, c); } }
  });
}
// When each is planted, in rounds of the loop, and where it stands on the round.
const LIST = [[0, 0.02], [1, 0.19], [2, 0.36], [3, 0.52], [4, 0.69], [5, 0.85]];
export const sign = {
  area: "world", groups: ["Countries"], long: { come: 0.6, stay: 2.6, go: 0.35, fast: 6 },
  come({ p, g, t, k }) {
    // It rises like a planet does, only quicker, and gets its first flag.
    halo(g, 0, 0, 34, B, 0.28);
    const r = key(t, [0, 0.3], [0.18, 1.12, "out"], [0.26, 1]);
    // It ends as the round begins: with the same two flags in the same place.
    const turn = (t - 0.6) * (TAU / 2.6);
    earth(p, turn, R * r);
    if (k > 4) clouds(p, turn);
    const flags = LIST.map(([which, born]) => ({ which, a: -1.75 + ((1.18 - born) % 1) * 7.200 })).filter(({ a }) => a < 1.4);
    for (const [q, { which, a }] of flags.entries()) {
      const at0 = 0.32 + q * 0.1;
      const e = t - at0;
      if (e < -0.11) continue;
      flag(p, a, 1, which, k, R + Math.max(0, -e) * 90);
      if (e >= -0.001 && e < 0.1) at(p, X, Y, a, (s) => rays(s, 0, -R, 3, e < 0.05 ? 9 : 12, 8, e < 0.05 ? N : A, { sy: 0.5 }));
    }
  },
  stay({ p, g, u, k }) {
    halo(g, 0, 0, 34, B, 0.28);
    const turn = u * TAU;
    const beat = Math.floor(k / 2);
    // Each comes up over the edge on the left, is planted, and goes down on the right.
    const seen = LIST.map(([which, born]) => { const v = (u - born + 1.18) % 1; return { which, a: -1.75 + v * 7.200, v }; }).filter(({ a }) => a < 1.8);
    const draw = ({ which, a, v }) => {
      const e = v * 2.6;
      const high = key(e, [0.12, 0], [0.2, 1.2, "out"], [0.3, 1]) * key(a, [1.35, 1], [1.75, 0, "in"]);
      flag(p, a, high, which, beat);
      if (e > 0.2 && e < 0.3) at(p, X, Y, a, (s) => rays(s, 0, -R, 3, e < 0.25 ? 8 : 10, 7, N, { sy: 0.5 }));
    };
    earth(p, turn);
    clouds(p, turn);
    for (const one of seen) draw(one);
  },
  go({ p, g, k }) {
    // It winds up, turns too quickly, and is a star among others.
    halo(g, 0, 0, 34, B, [0.28, 0.32, 0.36, 0.2, 0, 0, 0][k]);
    if (k < 4) {
      const r = [1.06, 0.9, 0.55, 0.24][k];
      earth(p, k * 1.5, R * r, 0, Y - k * 3);
      if (k < 3) for (const [q, y] of [-9, 0, 9].entries()) { const l = [6, 14, 18][k]; p.rect(X - R - 6 + q * 2, Y - k * 3 + y * r, l, 1, B[6]); p.rect(X + R + 4 - l - q * 2, Y - k * 3 + y * r + 3, l, 1, N[7]); }
      return;
    }
    wink(p, 0, Y - 14, [11, 6, 2][k - 4], N[7], B[6]);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 36, B, 0.34);
    pressed(p, -6, 6, 1.06, 0.94, (s) => { s.tx -= 6; earth(s, (k / n) * TAU); clouds(s, (k / n) * TAU); for (const [q, a] of [-0.75, 0.05, 0.85].entries()) flag(s, a, 1, [3, 0, 2][q], k); s.tx += 6; });
    rush(p, g, k, n, { long: 30, stretch: 1.04 });
  },
};
