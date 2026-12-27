import { A, at, B, form, gone, halo, key, N, pressed, puff, rays, TAU } from "./_lib.js";

// What goes on in the head of a professor: a hamster in its wheel. As long as it sleeps nobody has an idea. A knock on the pane, it runs, and there is light. Then it is flung round with the wheel, and that was the idea.
const [WX, WY, WR] = [0, -8, 16];
function hamster(p, angle, { sleeps = false, step = 0, wide = false, flung = false } = {}) {
  at(p, WX, WY, angle, (q) => at(q, 0, WR - 3, flung ? Math.PI : 0, (s) => {
    const y = flung ? 3 : 0;
    for (const u of [-7, 4]) s.rect(u + (step % 2 ? 2 : 0) - (u > 0 && step % 2 ? 4 : 0), y - 1, 3, 3, B[6]);
    form(s, (d, c) => { d.ellipse(-2, y - 6, 9, 6, c); d.circle(5, y - 8, 5, c); }, B, { base: 4, hi: 6, lo: 2, soft: false });
    s.ellipse(0, y - 3, 5, 2.4, N[6]); s.circle(8, y - 6, 2, N[7]);
    s.circle(2, y - 13, 2, N[0]); s.rect(1, y - 14, 3, 3, B[6]); s.rect(-12, y - 7, 2, 2, N[6]);
    if (sleeps) s.rect(4, y - 8, 4, 1, N[0]); else s.rect(5, y - 10, 2, wide ? 4 : 3, N[0]);
    s.rect(9, y - 8, 2, 2, N[0]);
  }));
}
function wheel(p, angle, blur) {
  p.circle(WX, WY, WR + 1, N[0]);
  p.circle(WX, WY, WR, N[1]);
  if (blur) { for (const q of [0, 1, 2, 3]) p.arc(WX, WY, 9 - (q % 2) * 4, 1, angle + (q * TAU) / 4, angle + (q * TAU) / 4 + 0.9, N[3]); }
  else for (let q = 0; q < 3; q += 1) { const a = angle + (q * Math.PI) / 3; p.line(WX - Math.cos(a) * WR, WY - Math.sin(a) * WR, WX + Math.cos(a) * WR, WY + Math.sin(a) * WR, N[3]); }
  p.ring(WX, WY, WR, 2, (v, a) => (Math.floor(((a - angle + TAU * 4) / TAU) * 14) % 2 ? N[6] : N[4]));
}
/** The head from the front, with a pane where others have a forehead. */
function head(p, { look = [0, 0], shut = false, face = "", nod = 0 } = {}) {
  // Shoulders, ears, and the head itself.
  form(p, (s, c) => s.poly([[-26, 38], [-20, 32], [-7, 29], [7, 29], [20, 32], [26, 38]], c), B, { base: 4, hi: 6, lo: 2 });
  at(p, 0, nod, 0, (s) => {
    form(s, (d, c) => { d.rect(-5, 24, 10, 9, c); }, A, { base: 2, hi: 3, lo: 1, soft: false });
    // What is left of the hair, over both ears.
    for (const way of [-1, 1]) {
      form(s, (d, c) => { d.circle(way * 25, 3, 6, c); d.circle(way * 29, 9, 5, c); d.circle(way * 25, 15, 5, c); }, N, { base: 6, hi: 7, lo: 4 });
    }
    form(s, (d, c) => { d.circle(0, -6, 23, c); d.poly([[-23, -6], [23, -6], [21, 14], [13, 29], [-13, 29], [-21, 14]], c); }, A, { base: 4, hi: 6, lo: 2 });
    for (const way of [-1, 1]) form(s, (d, c) => d.ellipse(way * 22, 12, 3, 5, c), A, { base: 3, hi: 5, lo: 1, soft: false });
    const [ex, ey] = look;
    for (const way of [-1, 1]) {
      const x = way * 9;
      if (shut) s.rect(x - 4, 13, 8, 2, N[0]);
      else {
        s.ellipse(x, 14, 5.5, face === "aha" ? 5.6 : 5, N[0]); s.ellipse(x, 14, 4.5, face === "aha" ? 4.6 : 4, N[7]);
        s.rect(Math.round(x - 1 + ex), Math.round(13 + ey), 3, 3, N[0]);
      }
    }
    // Eyebrows say the most.
    const [inner, outer] = face === "aha" ? [7, 6] : face === "strain" ? [11, 8] : face === "hmm" ? [8, 9] : [8, 8];
    for (const way of [-1, 1]) { const up = face === "hmm" && way > 0 ? -2 : 0; s.beam(way * 5, inner + up, way * 13, outer + up, 4.4, N[0]); s.beam(way * 5, inner + up, way * 13, outer + up, 2.8, N[7]); }
    s.ellipse(0, 18, 2.6, 2.4, A[2]); s.ellipse(0, 17.5, 2, 1.8, A[6]);
    if (face === "aha") { s.ellipse(0, 24, 6, 3, N[0]); s.rect(-4, 22, 8, 1, N[7]); s.rect(-2, 25, 4, 1, B[5]); }
    else if (face === "hmm") { s.line(-4, 24, 0, 23, N[0]); s.line(0, 23, 4, 24, N[0]); }
    else if (face === "strain") { s.rect(-5, 22, 10, 3, N[0]); for (const q of [-4, -1, 2]) s.rect(q, 22, 2, 3, N[7]); }
    else s.rect(-4, 23, 8, 1, N[0]);
  });
}
function pane(p, nod) { p.arc(WX, WY + nod, WR - 2, 1.5, -2.7, -1.9, N[7]); p.ring(WX, WY + nod, WR + 2, 1.5, A[6]); }
/** The bulb on its wire. `lit` goes from 0 to 2. */
function bulb(p, x, y, lit) {
  p.line(0, -28, x, y + 7, N[4]);
  if (lit > 1) rays(p, x, y - 3, 10, 14, 8, B, { turn: Math.PI / 8, w: 2, heat: 6 });
  form(p, (s, c) => { s.circle(x, y - 3, 7, c); s.poly([[x - 6, y - 1], [x + 6, y - 1], [x + 3, y + 5], [x - 3, y + 5]], c); }, lit ? B : N, { base: lit > 1 ? 6 : lit ? 4 : 3, hi: 7, lo: lit ? 4 : 1, soft: false });
  if (lit > 1) p.circle(x, y - 4, 4, N[7]); else { p.line(x - 2, y - 3, x, y - 5, lit ? B[7] : N[5]); p.line(x, y - 5, x + 2, y - 3, lit ? B[7] : N[5]); }
  p.rect(x - 3, y + 4, 6, 4, N[5]); p.rect(x - 3, y + 6, 6, 1, N[2]);
}
/** An arm from below: its hand is at the chin, at the pane, or points up. */
function hand(p, x, y, { points = false } = {}) {
  p.beam(24, 34, x + 1, y + 3, 8, N[0]); p.beam(24, 34, x + 1, y + 3, 6, B[4]);
  form(p, (s, c) => { s.circle(x, y, 5, c); if (points) s.beam(x - 1, y - 2, x - 1, y - 12, 3.6, c); }, A, { base: 5, hi: 7, lo: 3, soft: false });
}
const LONG = 3.8;
const [FLUNG, OUT, KNOCK, RUNS, AHA] = [0.55, 1, 1.75, 2.2, 3.2];
export const sign = {
  area: "brains", groups: ["Thinking"], shift: [0, 3], long: { come: 0.65, stay: LONG, go: 0.35 },
  come({ p, g, k }) {
    const t = Math.floor(k / 2) * 0.1 + 0.05;
    // The head comes up, the wheel is fast already, and there is light.
    halo(g, 0, 4, 28, t > 0.45 ? B : A, 0.28);
    const s = key(t, [0, 0.3], [0.16, 1.1, "out"], [0.26, 0.96], [0.34, 1]);
    pressed(p, 0, 40, 1 / Math.max(0.8, s), s, (q) => {
      head(q, { look: [0, -3], face: t > 0.45 ? "aha" : "strain" });
      wheel(q, k * 0.7, true); hamster(q, 0, { step: k }); pane(q, 0);
    });
    if (t > 0.24) bulb(p, 0, key(t, [0.24, -18], [0.34, -35, "out"], [0.42, -32]), t > 0.45 ? 2 : 1);
    if (t >= 0.45 && t < 0.55) rays(p, 0, -35, 12, 22, 10, N, { sy: 0.55 });
  },
  stay({ p, g, t, k }) {
    const lit = t < OUT || t >= AHA ? 2 : t > RUNS + 0.35 ? (Math.floor(k / 2) % 3 ? 1 : 0) : 0;
    halo(g, 0, 4, 28, lit > 1 ? B : A, 0.28);
    const beat = Math.floor(k / 4);
    // It is flung round twice, falls, and sleeps where it lies.
    const isFlung = t >= FLUNG && t < OUT + 0.1;
    const speed = t < FLUNG ? k * 0.8 : t < KNOCK + 0.25 ? 0 : key(t, [KNOCK + 0.25, 0], [RUNS + 0.5, 8, "in"], [LONG, 30.4, "line"]);
    const turn = isFlung ? key(t, [FLUNG, 0], [OUT - 0.1, TAU * 2 - 0.5, "out"], [OUT, TAU * 2 + 0.3], [OUT + 0.1, TAU * 2]) : speed;
    const sleeps = t > OUT + 0.1 && t < KNOCK + 0.12;
    const awake = t >= KNOCK + 0.12 && t < KNOCK + 0.3;
    const runs = t >= KNOCK + 0.3 || t < FLUNG;
    const hot = t > RUNS && t < AHA;
    const nod = hot && t > RUNS + 0.4 ? k % 4 < 2 ? 1 : 0 : t >= AHA && t < AHA + 0.1 ? -2 : [KNOCK, KNOCK + 0.15].some((h) => t >= h && t < h + 0.05) ? 1 : 0;
    const face = t < OUT || t >= AHA ? "aha" : t < OUT + 0.25 ? "" : hot ? "strain" : "hmm";
    const look = t < FLUNG ? [0, -2] : t < OUT + 0.25 ? [0, -2] : t < KNOCK - 0.1 ? [beat % 4 < 2 ? 2 : -2, -1] : [0, -2];
    bulb(p, 0, -32 + (t >= AHA ? key(t, [AHA, -4], [AHA + 0.12, 0]) : t >= OUT && t < OUT + 0.4 ? 1 : 0) + nod, lit);
    head(p, { look, face, nod, shut: t > OUT + 0.02 && t < OUT + 0.12 });
    at(p, 0, nod, 0, (s) => {
      wheel(s, turn, (t >= KNOCK + 0.45 && t > RUNS) || t < FLUNG);
      hamster(s, isFlung ? turn : 0, { sleeps, step: runs ? Math.floor(k / 2) : 0, wide: awake || isFlung });
      pane(s, 0);
      // It breathes.
      if (sleeps && t > OUT + 0.3) s.circle(13 + (beat % 2), -4 - (beat % 2), 1 + (beat % 2) * 1.2, N[7]);
      if (awake) for (const [dx, dy] of [[-3, -2], [0, -4], [3, -2]]) s.rect(4 + dx, -6 + dy, 1, 2, N[7]);
    });
    if (t >= OUT && t < OUT + 0.4) puff(p, 5, -40 + (t - OUT) * -4, 5, (t - OUT) / 0.4);
    if (t >= AHA && t < AHA + 0.15) rays(p, 0, -35, 12, [18, 23, 27][Math.floor((t - AHA) / 0.05)] ?? 27, 10, N, { sy: 0.45 });
    if (hot && t > RUNS + 0.3) for (const way of [-1, 1]) puff(p, way * (33 + ((k % 8) / 8) * 7), 2 - (k % 8) * 0.7, 4, 0.15 + (k % 8) / 10);
    // The hand: at the chin, at the pane, and up.
    if (t < OUT - 0.02 || t >= AHA + 0.05) hand(p, 34, key(t, [0, 6], [OUT - 0.1, 6], [OUT, 14], [AHA, 26], [AHA + 0.12, 3, "out"], [AHA + 0.2, 6]), { points: true });
    else if (t > KNOCK - 0.12 && t < KNOCK + 0.32) hand(p, [KNOCK, KNOCK + 0.15].some((h) => t >= h - 0.01 && t < h + 0.06) ? 19 : 25, -4);
    else hand(p, key(t, [OUT, 30], [OUT + 0.2, 13]), key(t, [OUT, 20], [OUT + 0.2, 29]) + (beat % 2 && t > OUT + 0.3 && t < KNOCK ? 1 : 0));
    if ([KNOCK, KNOCK + 0.15].some((h) => t >= h - 0.01 && t < h + 0.06)) rays(p, 15, -10, 3, 7, 6, N);
  },
  go({ p, g, k }) {
    halo(g, 0, 4, [28, 26, 18, 0, 0, 0, 0][k], B, 0.26);
    if (k < 3) { const s = [1.06, 0.6, 0.2][k]; return pressed(p, 0, 40, [0.96, 1.05, 0.8][k], s, (q) => { bulb(q, 0, -32, k ? 0 : 2); head(q, { look: [0, -2], face: "aha" }); wheel(q, 0, true); hamster(q, 0); pane(q, 0); }); }
    gone(p, 0, 26, 0, -36, k - 3, B);
  },
};
