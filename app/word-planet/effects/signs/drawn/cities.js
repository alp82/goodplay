import { A, at, B, ball, bits, clamp, dust, form, gone, halo, key, M, N, pressed, rays, ring, seg, wink } from "./_lib.js";

// Somebody small with a large crown rules a planet that is hardly larger. One thump, and there are huts, then castles, then towers, until there is no room left for the crown. There is always another planet.
const [CY, R] = [10, 16];
const TURN = (Math.PI * 2) / 9;
/** What stands at each ninth of the planet at each of its three ages. The free place is where its ruler lands. */
const AGES = [
  ["hut", null, "hut", "tree", null, "hut", null, "tree", "hut"],
  ["castle", "house", null, "castle", "house", "house", "hut", "tree", "house"],
  ["spire", "tower", "dome", "tower", "spire", "tower", "castle", "dome", "house"],
];
const pane = (p, x, y, w = 1, h = 2) => p.rect(x, y, w, h, N[7]);
const HOUSES = {
  tree(p) { p.rect(-1, -4, 2, 5, M[2]); ball(p, 0, -6, 4, 4, B, { base: 5 }); },
  hut(p) { form(p, (s, c) => s.rect(-3, -5, 7, 6, c), N, { base: 6, hi: 7, lo: 4, soft: false }); form(p, (s, c) => s.poly([[-6, -4], [0.5, -10], [7, -4]], c), A, { base: 4, hi: 6, lo: 2, soft: false }); p.rect(0, -3, 2, 3, A[1]); },
  house(p) { form(p, (s, c) => s.rect(-4, -9, 8, 10, c), A, { base: 5, hi: 7, lo: 3, soft: false }); form(p, (s, c) => s.poly([[-6, -8], [0, -14], [6, -8]], c), B, { base: 3, hi: 5, lo: 1, soft: false }); pane(p, -2, -7); pane(p, 1, -7); p.rect(-1, -3, 2, 3, A[1]); },
  castle(p) {
    form(p, (s, c) => { s.rect(-6, -9, 12, 10, c); for (const x of [-7, 3]) { s.rect(x, -13, 4, 14, c); } }, N, { base: 5, hi: 7, lo: 3, soft: false });
    for (const x of [-5, 5]) p.poly([[x - 3, -12], [x, -18], [x + 3, -12]], A[5]);
    p.rect(-1, -5, 3, 5, A[1]); p.rect(-2, -11, 1, 2, N[6]); p.rect(1, -11, 1, 2, N[6]);
  },
  tower(p) { form(p, (s, c) => s.rect(-4, -17, 8, 18, c), B, { base: 3, hi: 6, lo: 1, soft: false }); for (const y of [-14, -10, -6]) { pane(p, -2, y); pane(p, 1, y); } p.rect(-1, -20, 1, 3, N[6]); },
  spire(p) { form(p, (s, c) => { s.rect(-4, -14, 8, 15, c); s.rect(-2, -18, 4, 5, c); }, A, { base: 4, hi: 7, lo: 2, soft: false }); for (const y of [-12, -8, -4]) { pane(p, -2, y); pane(p, 1, y); } p.rect(0, -22, 1, 4, N[7]); },
  dome(p) { form(p, (s, c) => { s.circle(0, -8, 6, c); s.rect(-6, -7, 12, 8, c); }, N, { base: 6, hi: 7, lo: 4 }); p.rect(-1, -16, 1, 3, A[5]); pane(p, -4, -5, 1, 3); p.rect(-3, -5, 2, 3, B[3]); p.rect(2, -5, 2, 3, B[3]); },
};
/** The planet with all that stands on it. `grows(place)` gives its age, and how far up what stands there has come. */
function planet(p, turn, grows, { squash = 0 } = {}) {
  pressed(p, 0, CY + R, 1 + squash * 0.09, 1 - squash * 0.09, (s) => {
    for (const k of [4, 5, 3, 6, 2, 7, 1, 8, 0]) {
      const [age, up] = grows(k);
      const what = AGES[age]?.[k];
      if (!what || up < 0.1) continue;
      // It comes out of the ground, which lies in front of it.
      const from = R - 2 - (1 - up) * 20;
      const a = k * TURN + turn;
      at(s, Math.sin(a) * from, CY - Math.cos(a) * from, a, HOUSES[what]);
    }
    ball(s, 0, CY, R, R, B, { base: 4 });
    // Land, which shows that it turns.
    for (const [a, d, w, h] of [[0.4, 8, 6, 4], [2.5, 7, 5, 5], [4.4, 9, 5, 3.5]]) at(s, 0, CY, a + turn, (q) => q.ellipse(0, -d, w, h, (u, v) => A[v < 0 && u > 0.6 ? 5 : 4]));
  });
}
/** The ruler, feet at (x, y). `slip` is how far the crown has come down over the eyes, and `staff` how high the hand with the scepter is. */
function ruler(p, x, y, { slip = 0, staff = 0, look = 0, happy = false, oh = false, wide = 1, tall = 1, air = false } = {}) {
  pressed(p, x, y, wide, tall, (q) => at(q, x, y, 0, (s) => {
    for (const w of [-3, 2]) s.rect(w, air ? -1 : -2, 2, air ? 3 : 2, N[2]);
    // The robe.
    form(s, (d, c) => d.poly([[-4, -10], [4, -10], [7, -1], [-7, -1]], c), B, { base: 3, hi: 5, lo: 1 });
    s.rect(-7, -2, 14, 2, N[7]); s.rect(-1, -9, 2, 7, N[7]); s.px(0, -7, N[1]); s.px(0, -4, N[1]);
    // The scepter.
    const h = -6 - staff;
    s.rect(8, h - 8, 1, 15, N[6]); s.circle(8.5, h - 9, 2.6, N[0]); s.circle(8.5, h - 9, 1.8, B[7]);
    s.beam(4, -8, 8, h, 3, B[2]); s.rect(7, h - 1, 3, 3, N[7]);
    s.beam(-4, -8, -7, -4, 3, B[2]);
    // The face.
    form(s, (d, c) => d.ellipse(0, -13, 6, 5.4, c), N, { base: 6, hi: 7, lo: 5, soft: false });
    if (happy) for (const w of [-3, 3]) { s.px(w - 1, -13, N[0]); s.px(w, -14, N[0]); s.px(w + 1, -13, N[0]); }
    else for (const w of [-3, 2]) s.rect(w + look, -14, 2, oh ? 3 : 2, N[0]);
    if (oh) s.rect(-1 + look, -10, 2, 2, N[0]); else s.rect(-2 + look, -10, 4, 1, N[0]);
    // A crown that was made for somebody else.
    const c = Math.round(-17 + slip);
    form(s, (d, q2) => d.poly([[-8, c + 2], [-10, c - 8], [-5, c - 3], [0, c - 11], [5, c - 3], [10, c - 8], [8, c + 2]], q2), A, { base: 5, hi: 7, lo: 3, soft: false });
    s.rect(-8, c, 16, 2, B[4]); s.rect(-1, c - 4, 2, 3, B[5]);
    for (const [u, v] of [[-10, -9], [0, -12], [9, -9]]) s.rect(u - 0.5, c + v, 2, 2, N[7]);
  }));
}
/** How far up a thing is that shoots out of the ground at `t = 0`. */
const pops = (t) => key(t, [0, 0], [0.1, 1.08, "out"], [0.17, 0.95], [0.24, 1]);
const LONG = 4;
/** They look round, see the next one, leap over, and thump three times. */
const [CROUCH, LEAP, LANDS] = [0.65, 0.85, 1.35];
const THUMPS = [LANDS, 2.1, 2.8];
export const sign = {
  area: "building", groups: ["City and empire"], shift: [0, 3], long: { come: 0.7, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    halo(g, 0, CY - 4, 34, B, 0.26);
    const s = key(t, [0, 0.15], [0.18, 1.12, "out"], [0.26, 1]);
    const grown = (at0) => [2, pops(t - 0.34 - at0 * 0.02)];
    pressed(p, 0, CY, s, s, (q) => planet(q, -TURN * 3, grown, { squash: ring(t - 0.32, 1, 30, 0.3) }));
    if (t > 0.12) ruler(p, 0, key(t, [0.12, -24], [0.32, CY - R + 1, "in"], [0.4, CY - R + 1], [0.52, CY - R - 13, "out"], [0.62, CY - R - 11]), { slip: key(t, [0.3, 0], [0.36, 5, "out"], [0.6, 0]), staff: t < 0.3 ? 5 : 0, air: t < 0.32 });
    if (t >= 0.3 && t < 0.4) rays(p, 0, CY - R, 12, 24, 10, N, { turn: Math.PI, sy: 0.5 });
  },
  stay({ p, g, t }) {
    halo(g, 0, CY - 4, 34, B, 0.26);
    // The old planet stays behind and gets small, the new one comes from far away.
    const old = 1 - seg(t, LEAP, LANDS + 0.35);
    const near = key(t, [0.25, 0], [0.6, 0.2, "out"], [LEAP, 0.26], [LANDS - 0.02, 1, "in"]);
    const full = () => [2, 1];
    if (old > 0 && t < LANDS + 0.35) {
      const u = 1 - old;
      const s = 1 - 0.86 * Math.min(1, u * 1.25);
      const [x, y] = [key(u, [0, 0], [0.55, -34, "out"], [1, -12, "in"]), key(u, [0, 0], [0.6, 0], [1, 4])];
      pressed(p, 0, CY, s, s, (q) => planet(q, -TURN * 3, full, { squash: ring(t - LEAP, -1, 26, 0.3) }), { dx: x, dy: y });
    }
    const crown = CY - R + 1;
    if (near > 0) {
      const [x, y] = [key(t, [0.25, 42], [LEAP, 36], [LANDS, 0, "io"]), key(t, [0.25, -30], [LEAP, -26], [LANDS, 0, "io"])];
      const turn = -TURN * (seg(t, THUMPS[1] - 0.22, THUMPS[1]) + seg(t, THUMPS[2] - 0.22, THUMPS[2]) + seg(t, LANDS - 0.4, LANDS));
      const grows = (k) => {
        const age = THUMPS.findLastIndex((at0) => t >= at0 + 0.02 + ((k * 4) % 9) * 0.012);
        return age < 0 ? [0, 0] : [age, pops(t - THUMPS[age] - 0.02 - ((k * 4) % 9) * 0.012)];
      };
      const hit = THUMPS.reduce((sum, at0) => sum + ring(t - at0, 1.4, 28, 0.35), 0);
      pressed(p, 0, CY, near, near, (q) => planet(q, turn, grows, { squash: near < 1 ? 0 : hit }), { dx: Math.round(x), dy: Math.round(y) });
      if (t < 0.55 && t > 0.3) wink(p, 41, -26, [2, 5, 3, 2, 1][Math.floor((t - 0.3) / 0.05)] ?? 1, N[7], A[6]);
    }
    const high = crown - 12;
    if (t < LEAP) {
      // On top of the highest tower, and it is getting tight.
      const sees = t > 0.3;
      const deep = seg(t, CROUCH, CROUCH + 0.1);
      return ruler(p, 0, high, { look: sees ? 1 : t < 0.2 ? -1 : 0, oh: sees && t < 0.6, slip: 0, staff: sees && t < CROUCH ? 4 : 0, wide: 1 + deep * 0.16, tall: 1 - deep * 0.24 });
    }
    if (t < LANDS) {
      const u = seg(t, LEAP, LANDS);
      return ruler(p, Math.sin(u * Math.PI) * 9, high + (crown - high) * u - Math.sin(u * Math.PI) * (1 + 3 * u), { slip: -3 * Math.sin(u * Math.PI) - 1, staff: 7, happy: true, air: true, tall: 1.06, wide: 0.95 });
    }
    const last = THUMPS.findLastIndex((at0) => t >= at0);
    const e = t - THUMPS[last];
    const next = THUMPS[last + 1];
    const hop = next && t > next - 0.24 ? seg(t, next - 0.24, next) : -1;
    const lift = last === 2 ? key(e, [0.36, 0], [0.5, -14, "out"], [0.58, -11], [0.66, -12]) : 0;
    const wind = next ? seg(t, next - 0.36, next - 0.26) * (hop < 0 ? 1 : 0) : 0;
    ruler(p, 0, crown + lift - (hop >= 0 ? Math.sin(hop * Math.PI) * 11 : 0), {
      slip: hop >= 0 ? -2 : key(e, [0, 2], [0.06, 6, "out"], [0.22, 6], [0.3, -1, "out"], [0.36, 0]), staff: hop >= 0 ? 7 : e < 0.1 ? -1 : wind * 4,
      happy: last < 2 && e > 0.24 && hop < 0, oh: last === 2 && e > 0.34 && e < 0.7, look: last === 2 && e > 0.7 && e < 0.95 ? 1 : last === 2 && e >= 0.95 ? -1 : 0, air: hop >= 0,
      wide: 1 + wind * 0.12 + ring(e, 0.16, 26, 0.25), tall: 1 - wind * 0.18 - ring(e, 0.18, 26, 0.25),
    });
    if (e < 0.1) rays(p, 0, crown, 11, e < 0.05 ? 19 : 25, 10, N, { turn: Math.PI, sy: 0.5 });
    dust(p, 0, crown + 1, e, { wide: 17, r: 3, long: 0.3, many: 2 });
    if (last === 2) bits(p, 0, crown - 4, e - 0.36, [[-50, -60, 2, 6], [44, -70, 2, 5], [66, -30, 1, 7], [-70, -20, 1, 7]], N, { long: 0.35 });
  },
  go({ p, g, k }) {
    // The whole empire moves on.
    halo(g, 0, CY - 4, [34, 32, 22, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) { const s = [1.08, 0.8, 0.4][k]; return pressed(p, 0, CY, s, s * [0.86, 1.1, 1][k], (q) => { planet(q, -TURN * (3 + k * 0.4), () => [2, clamp(1 - k * 0.3)]); if (k < 2) ruler(q, 0, CY - R - 11 + k * 5, { slip: 3 }); }); }
    gone(p, 0, CY, 34, -30, k - 3, A);
  },
};
