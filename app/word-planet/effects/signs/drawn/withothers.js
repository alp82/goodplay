import { A, at, B, dust, form, gone, halo, key, N, pressed, rays, ring, seg, wink } from "./_lib.js";

// Three stand on each other's shoulders, and the star hangs just above the highest hand. The smallest one has been waving all the time. In the end somebody lets it help, and it lifts all of them.
const GROUND = 38;
const STAR = -35;
/** Who they are: half as wide, how tall, their color, and what they wear. No two are alike, and that is the point. */
const WHO = {
  strong: { w: 12, h: 19, C: B, wears: "band" }, calm: { w: 9, h: 17, C: N, wears: "phones" }, eager: { w: 7, h: 15, C: B, wears: "cap" }, small: { w: 7, h: 12, C: A, wears: "propeller" },
};
const TOWER = ["strong", "calm", "eager"];
/** How high the feet of each of them are, one on top of the other. */
const FEET = [0, 20, 38];
/** One of them, feet at (x, y). `arms` says where the hands are, `spin` how the propeller stands. */
function player(p, x, y, who, { lean = 0, arms, look = [0, 0], face = "", kick = 0, wide = 1, tall = 1, turn = 0, spin = 0 } = {}) {
  const { w, h, C, wears } = WHO[who];
  const isSmall = who === "small";
  const base = C === N ? 6 : 4;
  pressed(p, x, y, wide, tall, (q) => at(q, x, y, lean, (s) => at(s, 0, turn ? -h / 2 : 0, turn, (r) => at(r, 0, turn ? h / 2 : 0, 0, (d) => {
    for (const way of [-1, 1]) d.rect(way * w * 0.5 - 1.5 - way * kick, -3, 3, 3, C === N ? N[3] : C[1]);
    for (const [k, [hx, hy]] of (arms ?? [[-w - 2, -3], [w + 2, -3]]).entries()) {
      const way = k ? 1 : -1;
      const fat = who === "strong" ? 4.6 : isSmall ? 2.6 : 3.4;
      d.beam(way * (w - 2), -h * 0.5, hx, hy, fat + 2, N[0]); d.beam(way * (w - 2), -h * 0.5, hx, hy, fat, C[base]); d.circle(hx, hy, fat * 0.62, C[Math.min(7, base + 2)]);
    }
    form(d, (o, c) => { o.ellipse(0, -h + 7, w, 7, c); o.rect(-w, -h + 7, w * 2, h - 9, c); }, C, { base, hi: C === N ? 7 : 6, lo: base - 2, soft: false });
    if (wears === "band") { d.rect(-w, -h + 3, w * 2, 3, N[7]); d.rect(-w, -h + 5, w * 2, 1, N[4]); }
    if (wears === "phones") { d.arc(0, -h + 6, w + 2, 2, Math.PI, Math.PI * 2, N[2]); for (const way of [-1, 1]) form(d, (o, c) => o.rect(way > 0 ? w - 1 : -w - 3, -h + 5, 4, 7, c), N, { base: 3, hi: 5, lo: 1, soft: false }); }
    if (wears === "cap") { form(d, (o, c) => { o.arc(0, -h + 5, w + 0.5, w, Math.PI, Math.PI * 2, c); o.rect(1, -h + 4, w + 5, 2, c); }, A, { base: 5, hi: 7, lo: 3, soft: false }); }
    if (wears === "propeller") { form(d, (o, c) => o.arc(0, -h + 4, w, w, Math.PI, Math.PI * 2, c), B, { base: 4, hi: 6, lo: 2, soft: false }); d.rect(0, -h - 3, 1, 2, N[6]); const l = [6, 3][spin % 2]; d.rect(-l, -h - 4, l * 2 + 1, 1, A[6]); }
    // Eyes and mouth are large, because the sign is small.
    const g = Math.round(w * 0.42);
    const [ex, ey] = [look[0], -h + (isSmall ? 7 : 9)];
    for (const way of [-1, 1]) {
      const c = way * g + ex;
      if (face === "strain") { d.line(c - way * 2, ey - 1, c + way, ey + 1, N[0]); d.line(c - way * 2, ey + 3, c + way, ey + 1, N[0]); }
      else if (face === "happy") { d.line(c - 2, ey + 2, c, ey, N[0]); d.line(c, ey, c + 2, ey + 2, N[0]); }
      else if (C === N || isSmall) d.rect(c - 1 + Math.sign(look[0]), ey - 1 + look[1], isSmall ? 2 : 3, 4, N[0]);
      else { d.circle(c, ey + 1, 3.2, N[0]); d.circle(c, ey + 1, 2.6, N[7]); d.rect(c - 1 + Math.sign(look[0]), ey + look[1], 2, 2, N[0]); }
    }
    if (face === "strain") { d.rect(ex - 2, ey + 4, 5, 1, N[0]); d.px(ex - 3, ey + 5, N[0]); d.px(ex + 3, ey + 5, N[0]); }
    else if (face) d.rect(ex - 1, ey + 4, 3, isSmall ? 2 : 3, N[0]); else d.rect(ex - 1, ey + 5, 3, 1, N[0]);
  }))));
}
function star(p, x, y, r, turn = 0, heat = 0) {
  if (r < 1.5) return;
  const own = (k) => Array.from({ length: 10 }, (_, j) => { const a = turn - Math.PI / 2 + (j * Math.PI) / 5; return [x + Math.cos(a) * r * k * (j % 2 ? 0.5 : 1), y + Math.sin(a) * r * k * (j % 2 ? 0.5 : 1)]; });
  form(p, (s, c) => s.poly(own(1), c), A, { base: 5 + heat, hi: 7, lo: 3, soft: false });
}
const LONG = 4.2;
const [DIVE, HEAVE, FALL, UP] = [1.15, 1.7, 2.45, 3.25];
/** Hands that hold the feet of the next one. */
const holds = (level, x = 0) => { const { w, h } = WHO[TOWER[level]]; return [[x - w * 0.6, -h - 1], [x + w * 0.6, -h - 1]]; };
const REACH = [[-9, -4], [5, -25]];
/** The three as a tower: `sway` in pixels at its top, `lift` from below. */
function tower(p, sway, lift, { grab = 0, strain = false, cheer = false, bend = 0 } = {}) {
  const at0 = (level) => [Math.round(sway * (level / 2.5) ** 1.6), GROUND - lift - (FEET[level] ?? 54) + level * bend];
  for (const level of [0, 1, 2]) {
    const [x, y] = at0(level);
    const next = at0(level + 1)[0] - x;
    const isTop = level === 2;
    player(p, x, y, TOWER[level], {
      lean: next * 0.03, tall: 1 - bend / 20, arms: isTop ? (cheer ? [[-7, -21], [7, -21]] : [REACH[0], [5 + grab, -25 - grab]]) : holds(level, next),
      look: isTop ? [1, -1] : [0, level ? -1 : 0], face: cheer ? "happy" : strain && level !== 1 ? "strain" : "",
    });
  }
  return at0(2);
}
export const sign = {
  area: "action", groups: ["With others"], shift: [-4, 1], long: { come: 0.65, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    // One after the other they land on the one before.
    halo(g, 0, 0, 30, A, 0.28);
    const when = [0.12, 0.26, 0.4];
    let bend = 0;
    for (const w of when) bend += Math.max(0, ring(t - w, 5, 24, 0.2));
    for (const level of [0, 1, 2]) {
      const land = GROUND - FEET[level] + level * bend * 0.5;
      const u = seg(t, when[level] - 0.14, when[level]);
      if (u > 0) player(p, 0, land - (1 - u * u) * 30, TOWER[level], { tall: u < 1 ? 1.12 : 1 - bend / 40, arms: u < 1 ? [[-13, -17], [13, -17]] : level < 2 ? (t > when[level + 1] - 0.1 ? holds(level) : undefined) : REACH, look: [0, u < 1 ? 0 : level ? -1 : 0] });
    }
    star(p, 0, STAR, key(t, [0.4, 0], [0.52, 9, "out"], [0.6, 7.5]));
    if (t > 0.3) player(p, 34, GROUND - key(t, [0.3, 20], [0.42, 0, "in"]), "small", { arms: [[-9, -14], [9, -14]] });
    dust(p, 0, GROUND, t - 0.12, { wide: 16, r: 4, long: 0.3, many: 2 });
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 0, 30, A, 0.28);
    const beat = Math.floor(k / 4) % 2;
    if (t < FALL) {
      // They reach and reach.
      const e = t - HEAVE;
      const bend = t < HEAVE - 0.2 ? 0 : e < 0 ? 2 : Math.max(0, ring(e - 0.04, 4, 24, 0.3));
      const lift = key(e, [-0.2, 0], [-0.02, 0], [0.1, 13, "out"], [0.2, 9], [0.3, 11]);
      const sway = e > 0.3 ? key(e, [0.3, 0], [0.45, -3], [0.6, 5], [0.75, -16, "in"]) : e > -0.25 ? 0 : [0, 3, 5, 3, 0, -3, -5, -3][Math.floor(k / 3) % 8];
      const has = e >= 0.08;
      if (!has) star(p, 0, STAR + (beat ? 1 : 0), 7.5);
      const [x, y] = tower(p, sway, lift, { grab: t < HEAVE - 0.2 && t > 0.3 ? beat * 2 : 0, strain: t > 0.3 && !has, cheer: has, bend });
      if (has) { star(p, x, Math.max(-37, y - 26), 7.5, 0, e < 0.2 ? 1 : 0); if (e < 0.22) rays(p, x, -36, 11, e < 0.13 ? 17 : 23, 10, N, { turn: Math.PI / 10, sy: 0.5 }); }
      // The small one waves, runs over, and gets below all of them.
      const run = seg(t, DIVE, DIVE + 0.3);
      if (t < DIVE) { const hop = [0, 5, 0, 5][Math.floor(k / 3) % 4]; player(p, 34, GROUND - hop, "small", { arms: beat ? [[-9, -15], [9, -8]] : [[-9, -8], [9, -15]], look: [-1, -1], face: "oh", spin: beat }); }
      else if (run < 1) player(p, 34 - run * 26, GROUND - (k % 4 < 2 ? 2 : 0), "small", { lean: -0.3, kick: k % 4 < 2 ? 2 : -1, look: [-1, 0], arms: [[-8, -4], [7, -8]], spin: k >> 1 });
      else if (e < -0.05) player(p, 11, GROUND, "small", { tall: 0.72, wide: 1.2, look: [-1, 0], arms: [[-9, -6], [-7, -10]] });
      else player(p, sway > 3 ? 1 : 0, GROUND, "small", { arms: [[-7, -13], [7, -13]], face: e > 0.45 ? "oh" : "strain" });
      if (e >= -0.1 && e < 0.25) dust(p, 0, GROUND, e, { wide: 20, r: 4, long: 0.3, many: 2 });
      if (t > 0.55 && t < 0.95) { const [dx, dy] = [16 + Math.floor((t - 0.55) / 0.1), GROUND - 14 + Math.floor((t - 0.55) / 0.1) * 3]; p.rect(dx, dy, 2, 3, N[7]); }
      return;
    }
    // Down they come, and lie there in a heap. The star thinks it is a game.
    const e = t - FALL;
    const heap = [[-30, 1.5], [-7, -1.35], [18, 1.7]];
    const from = [[-5, 11], [-12, 31], [-19, 49]];
    if (t < UP) {
      const u = seg(e, 0, 0.22) ** 1.6;
      for (const level of [1, 0, 2]) {
        const [hx, turn] = heap[level];
        const x = from[level][0] + (hx - from[level][0]) * u;
        const y = GROUND - from[level][1] * (1 - u) - (level === 1 ? 4 * u : 0) - (u === 1 ? Math.max(0, ring(e - 0.22, 4, 20, 0.25)) : 0);
        player(p, Math.round(x), Math.round(y), TOWER[level], { turn: turn * u, arms: u < 1 ? [[-13, -14], [13, -14]] : undefined, face: e > 0.3 ? "happy" : "oh" });
      }
      player(p, 0, GROUND - 14 * seg(e, 0.12, 0.24), "small", { face: e > 0.3 ? "happy" : "oh", arms: [[-9, -14], [9, -14]], spin: k >> 2 });
      dust(p, -4, GROUND, e - 0.2, { wide: 38, r: 6, long: 0.35 });
      // It bounces from head to head, and up.
      const [bx, by] = [key(e, [0, -22], [0.2, -24, "line"], [0.45, -4, "line"], [0.68, 18, "line"], [0.8, 18]), key(e, [0, -36], [0.08, -37, "out"], [0.22, 4, "in"], [0.33, -12, "out"], [0.45, 4, "in"], [0.56, -10, "out"], [0.68, 12, "in"], [0.8, -20, "out"])];
      return star(p, bx, by, 7.5, Math.floor(e / 0.1) * 0.32);
    }
    // Once more, because it was nice.
    const v = t - UP;
    const [sx, sy] = [key(v, [0, 18], [0.2, 0, "out"]), key(v, [0, -20], [0.2, STAR - 3, "out"], [0.3, STAR])];
    star(p, sx, sy, 7.5, v < 0.2 ? v * 4 : 0);
    if (v > 0.2 && v < 0.35) wink(p, 7, STAR - 5, [3, 5, 2][Math.floor((v - 0.2) / 0.05)] ?? 2, N[7], A[6]);
    const jumps = [0.02, 0.18, 0.34];
    for (const level of [0, 1, 2]) {
      const w = seg(v, jumps[level], jumps[level] + 0.2);
      const [hx, turn] = heap[level];
      const to = GROUND - FEET[level];
      const bend = level === 0 ? Math.max(0, ring(v - 0.38, 3, 24, 0.2)) + Math.max(0, ring(v - 0.54, 3, 24, 0.2)) : 0;
      if (w === 0) player(p, hx, GROUND - (level === 1 ? 4 : 0), TOWER[level], { turn, face: "happy" });
      else if (w < 1) player(p, hx * (1 - w), GROUND + (to - GROUND) * w - Math.sin(w * Math.PI) * 12, TOWER[level], { turn: turn * (1 - w) ** 2, arms: [[-13, -17], [13, -17]], face: "happy" });
      else player(p, 0, to, TOWER[level], { tall: 1 - bend / 20, arms: level === 2 ? REACH : v > jumps[level + 1] + 0.12 ? holds(level) : undefined, look: level === 2 ? [1, -1] : [0, level ? -1 : 0] });
    }
    const back = seg(v, 0.1, 0.5);
    player(p, 34 * back, GROUND - (back < 1 ? (k % 4 < 2 ? 3 : 0) + (1 - seg(v, 0, 0.15)) * 14 : 0), "small", { spin: back < 1 ? k >> 1 : 0, look: [back < 1 ? 1 : -1, -1], kick: back < 1 ? (k % 4 < 2 ? 2 : -1) : 0, arms: back < 1 ? [[-8, -4], [8, -8]] : [[-9, -8], [9, -15]], face: back < 1 ? "" : "oh" });
  },
  go({ p, g, k }) {
    halo(g, 0, 0, [30, 28, 18, 0, 0, 0, 0][k], A, 0.26);
    if (k < 3) { const s = [0.82, 0.5, 0.2][k]; return pressed(p, 0, GROUND, [1.08, 0.8, 0.4][k], s, (q) => { tower(q, 0, 0); star(q, 0, STAR, 7.5); }); }
    dust(p, 0, GROUND, (k - 3) * 0.08, { wide: 22, r: 5, long: 0.35 });
    gone(p, 0, 20, 22, -34, k - 3, A);
  },
};
