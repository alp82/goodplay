import { Rng } from "../../core/index.js";
import { A, at, B, burst, dust, form, gone, halo, key, M, N, pressed, ring, wink } from "./_lib.js";

// Somebody with a blindfold and a stick, and a piñata that is never where the stick is, because a friend holds the pole. That friend laughs so hard that it slips.
const GROUND = 35;
/** A stripe of paper fringe after the other, as such a pony has it. */
const STRIPES = [A, B, N];
function pinata(p, x, y, angle, { smug = false, afraid = false, legs = 0, head = false } = {}) {
  at(p, x, y, angle, (s) => {
    const body = (d, c) => {
      if (!head) d.poly([[-10, 6], [10, 4], [14, 8], [15, 20], [-12, 20], [-13, 10]], c);
      // Its neck and head, with two ears.
      d.poly([[-12, head ? 2 : 14], [-13, 0], [-20, 2], [-22, -5], [-12, -10], [-3, -7], [0, head ? 2 : 8]], c);
      d.poly([[-11, -8], [-10, -15], [-6, -8]], c); d.poly([[-7, -8], [-4, -14], [-2, -7]], c);
      if (!head) for (const [k, l] of [[0, -10], [1, -4], [2, 6], [3, 11]]) d.poly([[l - 2, 18], [l + 3, 18], [l + 3 + (k % 2 ? legs : -legs), 27], [l - 2 + (k % 2 ? legs : -legs), 27]], c);
    };
    form(s, body, A, { base: 4, hi: 6, lo: 2, soft: false });
    // The fringe lies in rows, each with a ragged lower edge.
    for (let py = 0; py < p.h; py += 1) for (let px = 0; px < p.w; px += 1) {
      const [lx, ly] = [s.fromX(px + 0.5, py + 0.5), s.fromY(px + 0.5, py + 0.5)];
      if (lx < -21 || lx > 15 || ly < -8 || ly > (head ? 1 : 25) || !inside(lx, ly)) continue;
      const v = ly + 20 + (Math.floor(lx / 2) & 1);
      const C = STRIPES[Math.floor(v / 5) % 3];
      const low = ((v % 5) + 5) % 5;
      p.C[py * p.w + px] = C[(C === N ? 6 : 4) - (low > 3.8 ? 2 : 0)];
    }
    // Its face.
    s.rect(-22, -3, 4, 1, N[0]);
    if (smug) { s.rect(-14, -5, 4, 1, N[0]); s.rect(-14, -4, 1, 1, N[0]); s.rect(-20, 0, 6, 1, N[0]); s.px(-14, -1, N[0]); }
    else { s.circle(-12, -4, afraid ? 3.4 : 2.7, N[7]); s.rect(-13, -5, 2, 2, N[0]); if (afraid) s.rect(-19, -1, 3, 2, N[0]); else s.rect(-19, 0, 4, 1, N[0]); }
    // A tail of paper.
    if (!head) for (const [q, C] of [[0, B], [2, N], [4, A]].slice(0, 2)) s.poly([[13, 6 + q / 2], [20 + q / 2, 9 + q * 1.5], [19, 14 + q], [13, 9 + q / 2]], C[5]);
  });
}
const inside = (x, y) => (y > 5 && y < 19 && x > -11.5 && x < 14) || (y <= 14 && y > -8 && x > -12 + (y < 0 ? -9 * Math.max(0, 1 - Math.abs(y + 3) / 5) : 0) && x < -3 + (y > 0 ? y * 0.4 : 0));
/** A child at the party, feet at (x, y): `C` is the shirt, `T` the hat. Hands are points. */
function guest(p, x, y, C, T, { lean = 0, blind = false, look = 0, happy = false, laugh = 0, hands = [], hat = 0, flip = false, dizzy = false, wide = 1, tall = 1, step = 0, bare = false } = {}) {
  pressed(p, x, y, wide, tall, (q) => at(q, x, y, lean, (s) => {
    for (const [k, w] of [-4, 1].entries()) s.rect(w, -5, 4, 5 - (step === k + 1 ? 2 : 0), N[2]);
    for (const [hx, hy] of hands.slice(0, 1)) arm(s, -3, -14, hx, hy, C);
    form(s, (d, c) => d.poly([[-5, -17], [5, -17], [7, -4], [-7, -4]], c), C, { base: 4, hi: 6, lo: 2 });
    s.rect(-6, -9, 12, 2, T[5]);
    form(s, (d, c) => d.ellipse(0, -23, 8, 7.4, c), N, { base: 6, hi: 7, lo: 4 });
    const w = look;
    if (blind) { s.rect(-8, -26, 16, 5, N[7]); s.rect(-8, -22, 16, 1, N[4]); s.poly([[-7, -25], [-13, -27], [-12, -23]], N[7]); s.poly([[-7, -24], [-13, -21], [-10, -19]], N[6]); }
    else if (dizzy) for (const e of [-3, 3]) { s.line(e - 1 + w, -25, e + 1 + w, -23, N[0]); s.line(e - 1 + w, -23, e + 1 + w, -25, N[0]); }
    else if (happy || laugh) for (const e of [-4, 3]) { s.px(e - 1 + w, -23, N[0]); s.rect(e + w, -24, 2, 1, N[0]); s.px(e + 2 + w, -23, N[0]); }
    else for (const e of [-4, 2]) s.rect(e + w, -25, 2, 3, N[0]);
    if (laugh || happy) { s.rect(-3 + w, -20, 6, 1 + (laugh || 2), N[0]); s.rect(-2 + w, -20, 4, 1, N[7]); } else s.rect(-2 + w, -19, 4, 1, N[0]);
    if (!bare) {
      form(s, (d, c) => d.poly([[-6, -28 - hat], [0, -41 - hat], [6, -28 - hat]], c), T, { base: 4, hi: 6, lo: 2, soft: false });
      s.rect(-3, -33 - hat, 6, 2, C[6]); s.circle(0.5, -41 - hat, 2, N[7]);
    }
    for (const [hx, hy] of hands.slice(1)) arm(s, 3, -14, hx, hy, C);
  }, flip));
}
function arm(s, x, y, hx, hy, C) { s.beam(x, y, hx, hy, 5, N[0]); s.beam(x, y, hx, hy, 3.2, C[5]); s.circle(hx, hy, 2.4, N[0]); s.circle(hx, hy, 1.6, N[7]); }
const stick = (p, x, y, a) => { const [c, s] = [Math.cos(a), Math.sin(a)]; p.beam(x - c * 3, y - s * 3, x + c * 21, y + s * 21, 3.6, N[0]); for (let q = -3; q < 21; q += 1) p.beam(x + c * q, y + s * q, x + c * (q + 1), y + s * (q + 1), 2.2, Math.floor((q + 3) / 4) % 2 ? N[7] : B[5]); };
/** The pole of the friend. It lies behind everything, and throws no light of its own. */
const FRIEND = 38;
function pole(p, hx, hy, tx, ty, bend = 0) {
  const n = 24;
  for (let k = 0; k <= n; k += 1) { const u = k / n; const y = hy + (ty - hy) * u - Math.sin(u * Math.PI) * 5 + bend * u * u; p.rect(Math.round(hx + (tx - hx) * u - 1), Math.round(y - 1), u < 0.6 ? 3 : 2, 4, M[u < 0.15 ? 2 : 5]); }
}
/** What was in it, and how it flies. */
const CANDY = [[-44, -150, A], [-26, -205, B], [-8, -175, N], [6, -215, A], [18, -165, B], [30, -195, N], [44, -150, B], [52, -205, A], [64, -120, N], [-14, -110, B], [26, -90, A], [76, -175, B], [-34, -80, N], [12, -60, B]];
/** When something that flies up so fast is on the ground. */
const landed = (vy) => (-vy + Math.sqrt(vy * vy + 1320 * (GROUND - 8))) / 660;
/** A sweet in its paper, or a piece of streamer. */
function sweet(p, x, y, C, q) {
  if (q % 3 === 2) return p.rect(x - 1, y - 2, 3, 5, C[6]);
  p.rect(x - 4, y - 2, 2, 5, C[5]); p.rect(x + 3, y - 2, 2, 5, C[5]); p.rect(x - 2, y - 1, 5, 3, C[4]); p.px(x - 1, y - 1, N[7]);
}
const LONG = 4;
const [FIRST, SECOND, BONK] = [0.55, 1.5, 2.3];
const BATTER = -29;
const IDLE = -1.8;
function scene(p, g, t, k) {
  // How high it hangs, and how it swings.
  const high = key(t, [FIRST - 0.08, 0], [FIRST + 0.06, 18, "out"], [FIRST + 0.5, 18], [FIRST + 0.65, 0], [SECOND - 0.06, 0], [SECOND + 0.06, 18, "out"], [BONK - 0.08, 18], [BONK, 0, "in"], [LONG, 0]);
  const swing = Math.round((ring(t - FIRST, -0.4, 14, 0.4) + ring(t - SECOND, 0.45, 14, 0.3)) * 5) / 5;
  const isBurst = t >= BONK && t < 3.45;
  const back = key(t, [3.4, 0], [3.52, 1.15, "out"], [3.6, 0.92], [3.7, 1]);
  const laughs = (t > FIRST + 0.1 && t < FIRST + 0.75) || (t > SECOND + 0.1 && t < BONK);
  const rolls = t > SECOND + 0.3 && t < BONK;
  const cheers = t > 2.6 && t < 3.4;
  const x = key(t, [SECOND + 0.3, 1], [SECOND + 0.5, -8, "io"], [3.3, -8], [3.4, 1, "io"]);
  const y = -13 - high;
  // The friend at the other end of the pole.
  const hop = cheers ? Math.abs(Math.sin(((t - 2.6) / 0.4) * Math.PI)) * 7 : laughs ? Math.floor(k / 4) % 2 * 2 : 0;
  const hold = [-10, -11 - high * 0.25];
  const lean = rolls ? 0.16 : high > 10 ? 0.12 : 0;
  const [tx, ty] = [x + 5, y - 12];
  if (t < 2.7 && !cheers) pole(g, FRIEND + hold[0], GROUND + hold[1] - 2, tx, ty, isBurst ? 8 : -ring(t - FIRST, 4, 30, 0.3)); else if (t >= 3.4) pole(g, FRIEND + hold[0], GROUND + hold[1] - 2, tx, ty - (1 - back) * 14);
  if (!isBurst) { g.line(tx, ty, x + 3, y + 15, N[6]); pressed(p, tx, ty + 6, t >= 3.4 ? back : 1, t >= 3.4 ? back : 1, (s) => pinata(s, x, y + 8, swing, { smug: t < FIRST - 0.25 || (t > FIRST + 0.2 && t < SECOND - 0.2) || (t > SECOND + 0.15 && !rolls), afraid: t > BONK - 0.1, legs: high > 5 && t < SECOND ? (Math.floor(k / 4) % 2 ? 2 : -2) : 0 })); }
  guest(p, FRIEND, GROUND - hop, B, A, { flip: true, lean, laugh: laughs ? 1 + Math.floor(k / 4) % 2 * 2 : 0, happy: cheers, hands: cheers ? [[-10, -26], [10, -26]] : [[10, -10 - high * 0.25], [12, -13 - high * 0.25]], look: 1, hat: cheers ? hop * 0.4 : 0 });
  // The one who can't see all this.
  const e1 = t - FIRST;
  const e2 = t - SECOND;
  if (t < BONK) {
    const spins = e2 > 0.1 && e2 < 0.3;
    const sits = e2 >= 0.3;
    const wind = key(t, [0.1, 0], [FIRST - 0.12, 1], [FIRST - 0.04, 1.15], [FIRST + 0.05, -1, "out"], [FIRST + 0.5, -1], [FIRST + 0.65, 0], [SECOND - 0.14, 1.1], [SECOND - 0.04, 1.3], [SECOND + 0.05, -1.1, "out"]);
    const a = IDLE - Math.max(0, wind) * 0.8 + Math.max(0, -wind) * 2.2;
    const face = spins ? Math.cos((e2 - 0.1) / 0.2 * Math.PI * 2) : 1;
    const step = t < FIRST - 0.2 || (t > 1.2 && t < SECOND - 0.2) ? 1 + Math.floor(k / 4) % 2 : 0;
    const wx = BATTER + (sits ? -4 : key(t, [FIRST - 0.06, 0], [FIRST + 0.05, 5, "out"], [FIRST + 0.5, 5], [FIRST + 0.65, 0], [SECOND - 0.06, 0], [SECOND + 0.05, 6, "out"], [SECOND + 0.3, -4]));
    const hand = [9 + (wind < 0 ? 3 : -wind * 6), -15 - Math.max(0, wind) * 6 + Math.max(0, -wind) * 4];
    guest(p, wx, GROUND + (sits ? 1 : 0), A, B, { flip: face < 0, blind: true, lean: sits ? -0.22 : -wind * 0.13, hands: [hand, hand], step, wide: Math.max(0.35, Math.abs(face)), hat: e1 > 0 && e1 < 0.15 ? 3 : 0 });
    if (!spins && !sits) stick(p, wx + hand[0], GROUND + hand[1], a);
    else stick(p, wx + (sits ? 12 : 10 * face), GROUND - (sits ? 6 : 14), sits ? 0.15 : face > 0 ? 0.2 : 2.9);
    for (const [e, r] of [[e1, 26], [e2, 28]]) if (e >= 0 && e < 0.12) p.arc(wx + 6, GROUND - 14, r, (u) => 4 * Math.sin(Math.PI * u), -1.5, 0.5, (u) => N[u > 0.6 ? 7 : 6]);
    if (sits) { dust(p, wx, GROUND + 1, e2 - 0.3, { wide: 14, r: 3, long: 0.3, many: 2 }); for (const q of [0, 1, 2]) { const c = Math.floor(k / 4) % 2 * 1.05 + q * 2.1; p.rect(Math.round(wx - 6 + Math.cos(c) * 11), Math.round(GROUND - 41 + Math.sin(c) * 3), 2, 2, q ? B[6] : N[7]); } }
    return;
  }
  // It all comes down at once.
  const e = t - BONK;
  const jump = cheers ? Math.abs(Math.sin(((t - 2.6) / 0.4) * Math.PI)) * 7 : 0;
  const isAgain = t > 3.6;
  guest(p, BATTER + key(t, [BONK, -4], [2.6, 0]), GROUND - jump, A, B, {
    blind: e < 0.22 || isAgain, dizzy: e >= 0.22 && e < 0.4, happy: e >= 0.4 && !isAgain, bare: !isAgain,
    hands: cheers ? [[-10, -26], [10, -26]] : e < 0.35 ? [[-11, -7], [11, -7]] : [[-9, -9], isAgain ? [9, -15] : [9, -9]], tall: 1 - ring(e, 0.3, 24, 0.3), wide: 1 + ring(e, 0.24, 24, 0.3), step: isAgain ? 1 + Math.floor(k / 4) % 2 : 0,
  });
  if (isAgain) stick(p, BATTER + 9, GROUND - 15, IDLE); else stick(p, BATTER + 10, GROUND, 0);
  // The head of it finds a new one.
  if (!isAgain) pinata(p, BATTER + key(t, [BONK, 4], [2.6, 8]), GROUND - 27 - jump, 0, { head: true, smug: e > 0.3 });
  for (const [q, [vx, vy, C]] of CANDY.entries()) {
    if (t > 3.4) continue;
    const [cx, cy] = [-12 + vx * Math.min(e, landed(vy)), Math.min(GROUND - 1 - (q % 3) * 2, 6 + vy * e + 330 * e * e)];
    sweet(p, Math.round(cx), Math.round(cy), C, q);
  }
  if (e < 0.1) at(p, -10, 4, 0, (s) => burst(s, 30, 0.85, 0, new Rng(3), A, B));
  if (t > 3.5 && t < 3.65) wink(p, -8, -20, [3, 5, 2][Math.floor((t - 3.5) / 0.05)] ?? 2, N[7], B[6]);
}
export const sign = {
  area: "mood", groups: ["Party"], shift: [0, 4], long: { come: 0.65, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    // The guests hop in, and the pole comes over their heads.
    halo(g, 0, 4, 26, B, 0.28);
    const a = key(t, [0, -30], [0.2, 0, "in"]);
    const b = key(t, [0.1, -30], [0.3, 0, "in"]);
    if (t >= 0.42) { const s = key(t, [0.4, 0.2], [0.52, 1.14, "out"], [0.6, 1]); pole(g, FRIEND - 10, GROUND - 13, 6, -25); g.line(6, -25, 4, 2, N[6]); return pressed(p, 6, -19, s, s, (q) => pinata(q, 1, -5, (1 - s) * 0.8, {})), both(p, a, b, t); }
    both(p, a, b, t);
  },
  stay({ p, g, t, k }) {
    halo(g, 0, 4, 26, B, 0.28);
    scene(p, g, t, k);
  },
  go({ p, g, k }) {
    halo(g, 0, 4, [36, 30, 20, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) { const s = [1.06, 0.7, 0.3][k]; return pressed(p, 0, GROUND, s, [0.86, 0.6, 0.24][k], (q) => scene(q, q, 0, 0)); }
    for (const [q, [vx, vy, C]] of CANDY.entries()) if (k < 6 && q % 2) sweet(p, Math.round(vx * (k - 2) * 0.12), Math.round(24 + vy * (k - 2) * 0.06), C, q);
    gone(p, 0, 20, 20, -30, k - 3, B);
  },
};
function both(p, a, b, t) {
  if (t > 0.08) guest(p, FRIEND, GROUND + b, B, A, { flip: true, look: 1, hands: [[10, -10], [12, -13]], tall: 1 - ring(t - 0.3, 0.2, 26, 0.25), hat: Math.max(0, -b * 0.2) });
  guest(p, BATTER, GROUND + a, A, B, { blind: true, hands: [[9, -15], [9, -15]], tall: 1 - ring(t - 0.2, 0.2, 26, 0.25), hat: Math.max(0, -a * 0.2) });
  if (t > 0.3) stick(p, BATTER + 9, GROUND - 15, IDLE);
  dust(p, BATTER, GROUND, t - 0.2, { wide: 12, r: 3, long: 0.3, many: 2 }); dust(p, FRIEND, GROUND, t - 0.3, { wide: 12, r: 3, long: 0.3, many: 2 });
}
