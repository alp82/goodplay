import { A, apart, at, B, bits, dust, form, gone, halo, key, N, pressed, puff, seg } from "./_lib.js";

// One ride and one driver, who never stops for anything. The road ends? Then it is a motorcycle, a train, a boat, a submarine, a helicopter. Whatever stands on its roof is always of use again: an exhaust, a chimney, a periscope, a rotor.
const ROAD = 27;
/** The driver, from the waist up: a helmet, goggles, and a scarf that shows how quick they are. (x, y) is where they sit. */
function driver(p, x, y, k, { lean = 0, look = 0, hand = [9, -6], scarf = 0, oh = false } = {}) {
  at(p, x, y, lean, (s) => {
    const w = [0, 2, 0, -2][Math.floor(k / 2) % 4];
    if (scarf > -1) { s.poly([[-3, -10], [-10, -12 + w - scarf * 4], [-18, -10 - w - scarf * 9], [-17, -6 - w - scarf * 9], [-10, -8 + w - scarf * 4], [-3, -6]], N[0]); s.poly([[-3, -9], [-10, -11 + w - scarf * 4], [-17, -9 - w - scarf * 9], [-16, -7 - w - scarf * 9], [-10, -8 + w - scarf * 4], [-3, -7]], B[5]); }
    form(s, (d, c) => d.poly([[-5, -8], [4, -8], [6, 2], [-6, 2]], c), B, { base: 3, hi: 5, lo: 1, soft: false });
    if (hand) { s.beam(0, -5, ...hand, 4.6, N[0]); s.beam(0, -5, ...hand, 3, B[4]); s.rect(hand[0] - 1, hand[1] - 1, 3, 3, N[7]); }
    form(s, (d, c) => d.circle(1, -14, 7, c), N, { base: 6, hi: 7, lo: 5, soft: false });
    form(s, (d, c) => { d.arc(1, -14, 7.6, 7.6, Math.PI, Math.PI * 2, c); d.rect(-6, -15, 5, 5, c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
    s.rect(-6, -16, 15, 5, N[0]); s.rect(1 + look, -15, 3, 3, N[7]); s.rect(5 + look, -15, 3, 3, N[7]); s.px(3 + look, -14, N[0]); s.px(7 + look, -14, N[0]);
    if (oh) s.rect(4, -10, 3, 3, N[0]); else { s.rect(3, -9, 4, 1, N[0]); s.px(7, -10, N[0]); }
  });
}
function tire(p, x, y, r, a, { rail = false } = {}) {
  if (r < 2) return;
  p.circle(x, y, r, N[rail ? 0 : 1]); p.ring(x, y, r, 1.2, N[rail ? 5 : 3]); p.circle(x, y, r * 0.55, N[6]);
  const q = Math.floor(a) % 4;
  const [u, v] = [[3, 0], [2, 2], [0, 3], [-2, 2]][q];
  p.line(x - u * r * 0.15, y - v * r * 0.15, x + u * r * 0.15, y + v * r * 0.15, N[1]);
}
const SPLASH = [[-125, -170, 4, 6], [-95, -200, 3, 7], [-50, -160, 4, 5], [60, -160, 3, 7], [105, -200, 4, 6], [120, -150, 3, 5]];
const flat = { soft: false };
/** Each of the six, around (0, 0), which is the middle of its body. `k` is the time in pictures. */
const RIDES = {
  car(p, k) {
    for (const x of [-20, 20]) p.circle(x, 14, 9, N[0]);
    driver(p, -5, 4, k, { hand: [10, -3] });
    form(p, (s, c) => s.poly([[-35, 0], [-14, -1], [-10, 4], [6, 4], [9, -3], [12, -3], [34, 2], [36, 13], [-36, 13]], c), A, { base: 4, hi: 6, lo: 2 });
    p.line(10, -3, 5, -13, N[7]); p.line(11, -3, 6, -13, N[6]);
    p.rect(-34, 8, 68, 2, B[5]); p.circle(33, 5, 3, N[7]); p.rect(-37, 9, 5, 3, N[5]); p.rect(33, 10, 5, 3, N[5]);
    for (const x of [-20, 20]) { p.circle(x, 14, 9, N[0]); tire(p, x, 15, 7.6, k / 2); }
  },
  bike(p, k) {
    p.beam(-20, 13, -4, 8, 4, N[4]); p.beam(20, 13, 12, -6, 3.4, N[5]); p.beam(12, -6, 8, -9, 3, N[6]);
    // The exhaust, which will be a chimney.
    p.beam(-6, 12, -27, 8, 5, N[0]); p.beam(-6, 12, -27, 8, 3.4, N[6]);
    form(p, (s, c) => { s.poly([[-22, -4], [-6, -1], [4, -6], [13, -3], [10, 9], [-7, 11], [-10, 4], [-20, 1]], c); }, A, { base: 4, hi: 6, lo: 2 });
    p.rect(-3, 3, 9, 6, N[4]); p.rect(-3, 5, 9, 1, N[2]); p.poly([[-23, -5], [-7, -3], [-7, 0], [-20, 0]], N[1]);
    p.circle(15, -5, 3, N[7]);
    driver(p, -8, -3, k, { lean: 0.2, hand: [17, -8] });
    p.beam(-8, -1, 1, 4, 5, N[0]); p.beam(-8, -1, 1, 4, 3.4, B[3]); p.beam(1, 4, -2, 11, 3.4, B[3]); p.rect(-3, 10, 6, 3, N[7]);
    for (const x of [-20, 20]) tire(p, x, 13, 9.5, k / 2);
  },
  train(p, k) {
    form(p, (s, c) => { s.rect(-34, -20, 22, 3, c); }, B, { base: 4, hi: 6, lo: 2, ...flat });
    for (const x of [-33, -15]) p.rect(x, -17, 2, 18, A[3]);
    driver(p, -25, 3, k, { hand: [9, -5], scarf: 0 });
    form(p, (s, c) => { s.rect(-35, 1, 25, 11, c); s.rect(-12, -7, 42, 17, c); s.circle(29, 1, 8.5, c); }, A, { base: 4, hi: 6, lo: 2 });
    for (const x of [-4, 10]) p.rect(x, -7, 3, 17, B[4]);
    p.circle(30, 1, 4, N[0]); p.circle(30, 1, 2.6, N[7]);
    form(p, (s, c) => { s.rect(17, -17, 6, 11, c); s.poly([[13, -23], [27, -23], [23, -16], [17, -16]], c); }, N, { base: 4, hi: 7, lo: 2, ...flat });
    form(p, (s, c) => s.circle(4, -8, 4, c), B, { base: 4, hi: 6, lo: 2, ...flat });
    p.poly([[33, 9], [42, 18], [28, 18]], N[5]);
    for (const x of [-27, -11, 5, 21]) tire(p, x, 14, 6.5, k / 2, { rail: true });
    const c = [2, 0, -2, 0][Math.floor(k / 2) % 4]; const d = [0, 2, 0, -2][Math.floor(k / 2) % 4];
    p.rect(-28 + d, 13 + c, 50, 2, N[7]);
  },
  boat(p, k) {
    form(p, (s, c) => { s.rect(6, -19, 9, 15, c); }, N, { base: 6, hi: 7, lo: 4, ...flat }); p.rect(6, -16, 9, 4, B[4]);
    driver(p, -9, -1, k, { hand: [9, -7] });
    form(p, (s, c) => s.rect(-3, -9, 24, 8, c), N, { base: 6, hi: 7, lo: 4, ...flat }); for (const x of [2, 8, 14]) p.rect(x, -6, 3, 3, B[2]);
    form(p, (s, c) => s.poly([[-34, -4], [38, -6], [27, 15], [-27, 15]], c), A, { base: 4, hi: 6, lo: 2 });
    p.poly([[-30, 6], [31, 5], [27, 15], [-27, 15]], B[4]); p.poly([[-29, 5], [31, 4], [31, 6], [-29, 7]], N[7]);
  },
  sub(p, k) {
    p.rect(3, -24, 3, 14, N[0]); p.rect(3, -24, 2, 14, N[5]); p.rect(3, -26, 9, 4, N[0]); p.rect(3, -25, 8, 3, N[5]); p.rect(10, -25, 2, 3, N[7]);
    form(p, (s, c) => s.rect(-6, -14, 18, 8, c), A, { base: 3, hi: 6, lo: 2, ...flat });
    form(p, (s, c) => { s.ellipse(0, 3, 33, 13, c); s.poly([[-26, 0], [-38, -8], [-38, 14], [-26, 7]], c); }, A, { base: 4, hi: 6, lo: 2 });
    // They look out of a large pane.
    p.circle(3, 2, 11, N[0]); p.circle(3, 2, 9.5, B[1]);
    const was = [...p.C];
    driver(p, 1, 12, k, { hand: null, scarf: -1 });
    for (let y = 0; y < p.h; y += 1) for (let x = 0; x < p.w; x += 1) { const [u, v] = [p.fromX(x + 0.5, y + 0.5) - 3, p.fromY(x + 0.5, y + 0.5) - 2]; if (u * u + v * v > 90) p.C[y * p.w + x] = was[y * p.w + x]; }
    p.ring(3, 2, 11, 1.8, N[5]); p.arc(3, 2, 8.5, 1.2, -2.8, -2, N[7]);
    p.circle(-17, 3, 3.6, N[0]); p.circle(-17, 3, 2.4, B[6]); p.circle(23, 3, 3.6, N[0]); p.circle(23, 3, 2.4, B[6]);
    const w = [9, 5, 2, 5][Math.floor(k / 2) % 4]; p.rect(-42, 3 - w, 3, w * 2, N[6]);
  },
  heli(p, k) {
    form(p, (s, c) => { s.poly([[-10, -4], [-42, -8], [-42, -4], [-10, 6]], c); s.poly([[-44, -17], [-38, -17], [-36, -4], [-42, -4]], c); }, A, { base: 3, hi: 5, lo: 2, ...flat });
    p.circle(1, 1, 16, N[0]); p.circle(1, 1, 15, B[1]);
    driver(p, 1, 9, k, { hand: [11, -2], scarf: -1 });
    form(p, (s, c) => { s.poly([[-15, -5], [-7, -14], [2, -15], [-3, -6], [-6, 6], [17, 7], [12, 14], [-8, 15], [-15, 6]], c); }, A, { base: 4, hi: 6, lo: 2 });
    p.arc(1, 1, 15, 1.2, -0.9, -0.2, N[7]);
    p.rect(-1, -21, 3, 6, N[5]);
    const r = Math.floor(k / 2) % 2; form(p, (s, c) => { s.rect(r ? -34 : -20, -23, r ? 68 : 40, 3, c); }, N, { base: 6, hi: 7, lo: 5, ...flat });
    const [u, v] = r ? [6, 0] : [0, 6]; p.line(-41 - u, -13 - v, -41 + u, -13 + v, N[7]);
    p.beam(-10, 21, 14, 21, 2.4, N[5]); p.line(-6, 15, -7, 20, N[5]); p.line(9, 15, 10, 20, N[5]);
  },
};
const NAMES = ["car", "bike", "train", "boat", "sub", "heli"];
/** How long each of them is there, and how long it takes to become the next one. Whatever turns or waves comes round in half of that, so that its pictures serve twice. */
const [EACH, MORPH] = [0.8, 0.2];
const LONG = EACH * NAMES.length;
/** What it drives on. */
function ground(p, k, kind, u = 1) {
  const step = Math.floor(k / 2) % 4;
  if (u <= 0) return;
  p.rect(-44 * u, ROAD, 88 * u, 2, N[kind === "road" ? 3 : 6]);
  if (kind === "road") for (let c = -48 - step * 6; c < 44; c += 24) p.rect(Math.max(c, -42 * u), ROAD + 4, Math.max(0, Math.min(c + 10, 42 * u) - Math.max(c, -42 * u)), 2, N[5]);
  else for (let c = -40 - step * 3; c < 40; c += 12) if (c > -44) p.rect(c, ROAD + 2, 5, 3, N[3]);
}
/** The sea: from the side with water below its waves, or only its surface, when somebody is under it. */
function sea(p, y, k, isUnder = false) {
  const x = (Math.floor(k / 2) % 4) * 4;
  for (let u = -44; u < 44; u += 1) {
    const top = y + [0, -1, -2, -1][Math.floor(((u + x + 64) % 16) / 4)];
    if (!isUnder) p.rect(u, top + 2, 1, Math.max(0, Math.min(38, y + 13) - top - 2 - Math.floor(Math.abs(u) / 9)), B[3]);
    p.rect(u, top, 1, 2, N[7]);
  }
  if (!isUnder) for (let c = -40 - x * 1.5; c < 36; c += 24) if (c > -40) p.rect(c, y + 6, 7, 1, B[6]);
}
/** One of them as it stands `e` seconds after it came: how high, and how far it leans. */
function ride(p, name, e, k) {
  const hop = [0, 1, 0, 0][Math.floor(k / 2) % 4];
  const [y, lean] = {
    car: () => [11 - hop, 0],
    bike: () => [key(e, [0, 7], [0.2, 11, "in"]) - hop, key(e, [0, -0.4], [0.1, -0.35], [0.2, 0])],
    train: () => [key(e, [0, 3], [0.1, 7, "in"]) - hop * 0.5, 0],
    boat: () => [key(e, [0, 4], [0.1, 15, "in"], [0.2, 9, "out"], [0.3, 11]) + hop, key(e, [0, 0.14], [0.2, -0.08], [0.3, 0]) + (e > 0.3 ? [0, 0.05, 0.05, 0][Math.floor(k / 2) % 4] : 0)],
    sub: () => [key(e, [0, 16], [0.2, 10]) + hop, key(e, [0, 0.18], [0.2, 0])],
    heli: () => [key(e, [0, 2], [0.2, -3, "out"], [0.45, -3], [0.6, 3, "in"]) + hop, e < 0.4 ? 0.1 : 0],
  }[name]();
  at(p, 0, y, lean, (s) => RIDES[name](s, k));
}
/** Halfway from one to the other: each row slides from the outline of the first to that of the second, so it is one shape all the time. */
function between(p, from, to, u) {
  const [a, b] = [apart(p, from), apart(p, to)].map((f) => {
    const rows = Array.from({ length: f.h }, (_, y) => { const row = f.color.subarray(y * f.w, (y + 1) * f.w); return [row.findIndex(Boolean), row.findLastIndex(Boolean)]; });
    return { f, rows, top: rows.findIndex(([x]) => x >= 0), low: rows.findLastIndex(([x]) => x >= 0) };
  });
  const mix = (x, y) => x + (y - x) * u;
  const [top, low] = [Math.round(mix(a.top, b.top)), Math.round(mix(a.low, b.low))];
  for (let y = top; y <= low; y += 1) {
    const v = (y - top) / (low - top);
    const [ra, rb] = [a, b].map((o) => Math.round(o.top + v * (o.low - o.top)));
    const [[a0, a1], [b0, b1]] = [a.rows[ra], b.rows[rb]];
    if (a0 < 0 || b0 < 0) continue;
    const [x0, x1] = [Math.round(mix(a0, b0)), Math.round(mix(a1, b1))];
    for (let x = x0; x <= x1; x += 1) {
      const w = x1 > x0 ? (x - x0) / (x1 - x0) : 0;
      const own = u < 0.5 ? a.f.color[ra * p.w + Math.round(a0 + w * (a1 - a0))] : b.f.color[rb * p.w + Math.round(b0 + w * (b1 - b0))];
      if (own) p.C[y * p.w + x] = own;
    }
  }
}
export const sign = {
  area: "action", groups: ["Vehicles"], shift: [0, 2], long: { come: 0.6, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    halo(g, 0, 4, 28, A, 0.26);
    ground(p, k, "road", seg(t, 0, 0.2));
    // It comes out of the distance, brakes, and is there.
    const s = key(t, [0.05, 0.1], [0.3, 1.12, "out"], [0.4, 0.96], [0.5, 1]);
    pressed(p, -30, ROAD, s, s, (q) => ride(q, "car", 0, k));
    for (const q of [0, 1, 2]) puff(p, -36 - q * 5, ROAD - 3, 5 - q, t * 1.8 - q * 0.12);
  },
  stay({ p, g, t, k }) {
    const now = Math.min(NAMES.length - 1, Math.floor(t / EACH + 0.001));
    const e = t - now * EACH;
    const [name, next] = [NAMES[now], NAMES[(now + 1) % NAMES.length]];
    const u = (e - (EACH - MORPH)) / MORPH;
    const isWet = name === "boat" || name === "sub";
    halo(g, 0, 4, 28, isWet ? B : A, 0.26);
    const beat = (k % 8) / 8;
    if (name === "car" || name === "bike") ground(p, k, name === "bike" && u > 0.4 ? "rail" : "road");
    if (name === "train") ground(p, k, "rail");
    if (name === "heli") ground(p, k, "road", seg(e, 0.4, 0.6));
    if (name === "sub") {
      sea(p, key(e, [0, 4], [0.2, -22, "out"], [0.5, -22], [0.8, 14, "in"]), k, true);
      for (const q of [0, 1, 2, 3]) { const v = (beat + q / 4) % 1; p.ring(-36 + q * 24 + (q % 2) * 3, 34 - v * 44, 2.5, 1, B[6]); }
    }
    if (u > 0) between(p, (s) => ride(s, name, e, k), (s) => ride(s, next, 0, k), u + 0.12);
    else ride(p, name, e, k);
    if (name === "boat") sea(p, key(e, [0, 30], [0.1, 24, "out"], [0.65, 24], [0.8, 8, "in"]), k);
    if (name === "heli" && e < 0.3) sea(p, key(e, [0, 18], [0.3, 38, "in"]), k, true);
    if (name === "train" && u > 0) sea(p, 37 - u * 7, k);
    if (u > 0) return;
    // Smoke, and splashes.
    if (name === "car" || name === "bike") for (const q of [0, 1]) { const v = (beat + q / 2) % 1; puff(p, -40 - v * 8, ROAD - 5 - v * 6, 3.5, 0.15 + v * 0.8); }
    if (name === "train" || name === "boat") for (const q of [0, 1]) { const v = (beat + q / 2) % 1; puff(p, (name === "train" ? 19 : 10) - v * 20, (name === "train" ? -20 : -12) - v * 12, 6, 0.15 + v * 0.8); }
    if (now > 0 && now < 3) dust(p, 0, ROAD, e, { wide: 30, r: 5, long: 0.3 });
    if (now === 3 || now === 5) bits(p, 0, 20, e, SPLASH, B, { long: 0.35, g: 620 });
  },
  go({ p, g, k }) {
    halo(g, 0, 4, [28, 24, 0, 0, 0, 0, 0][k], A, 0.26);
    if (k < 2) { ground(p, k * 2, "road", [1, 0.5][k]); at(p, [-6, 14][k], 11, [-0.12, -0.06][k], (s) => pressed(s, 0, 16, [0.92, 1.15][k], 1, (q) => RIDES.car(q, k))); }
    for (const q of [0, 1, 2]) puff(p, -30 + q * 12, ROAD - 4, 6 - q, 0.2 + k * 0.13);
    gone(p, 10, 14, 42, -20, k - 2, B);
  },
};
