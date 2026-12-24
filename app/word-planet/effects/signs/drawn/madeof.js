import { A, B, bits, dust, eyes, gone, halo, hash, key, M, N, pressed, rays, ring, rush, seg, wink } from "./_lib.js";

// One block, and nobody knows what it is made of: a quarter wood, a quarter stone, a quarter ice, a quarter jelly. It tries them all on. Only the jelly wobbles on.
const [X, Y, S] = [0, 30, 21];
const WOOD = (u, v) => { const q = v * 3; const line = q % 1 < 0.1; const knot = Math.hypot((u - 0.62) * 1.3, v - 0.5); return line ? M[1] : knot < 0.07 ? M[1] : knot < 0.13 ? M[4] : (Math.sin(u * 9 + Math.floor(q) * 2 + v * 34) > 0.72 ? M[2] : M[3 + (Math.floor(q) % 2)]); };
const STONE = (u, v) => { const row = Math.floor(v * 4); const w = (u * 3 + (row % 2) * 0.5) % 1; if (v * 4 % 1 < 0.13 || w < 0.08) return N[1]; const h = hash(row, Math.floor(u * 3 + (row % 2) * 0.5)); return N[v * 4 % 1 < 0.28 ? 6 : h > 0.6 ? 5 : h > 0.3 ? 4 : 3]; };
const ICE = (u, v) => { const d = (u + v * 0.6) % 0.62; return d < 0.07 ? N[7] : d > 0.12 && d < 0.16 ? B[7] : v > 0.8 ? B[4] : u < 0.07 || v < 0.07 ? N[7] : B[5 + (u + v < 0.7 ? 1 : 0)]; };
const JELLY = (u, v) => { const b = Math.hypot(u - 0.3, v - 0.72) < 0.07 || Math.hypot(u - 0.75, v - 0.3) < 0.05; return b ? A[7] : u < 0.1 || v < 0.08 ? A[7] : v > 0.86 || u > 0.92 ? A[3] : A[v < 0.4 ? 5 : 4]; };
const MIX = (u, v) => { if (Math.abs(u - 0.5) < 0.03 || Math.abs(v - 0.5) < 0.03) return N[0]; return [[WOOD, STONE], [ICE, JELLY]][v < 0.5 ? 0 : 1][u < 0.5 ? 0 : 1](u < 0.5 ? u * 2 : u * 2 - 1, v < 0.5 ? v * 2 : v * 2 - 1); };
const KINDS = [MIX, WOOD, STONE, ICE, JELLY];
const TOPS = [null, M, N, B, A];
/** The block: a front, a top and a side, all of one stuff. `wob` bends it like jelly. */
function block(p, kind, wob = 0, { face = null } = {}) {
  const deep = 13;
  const lean = (v) => wob * (1 - v) * 9 + Math.sin(v * Math.PI) * wob * 5;
  p.shade(X - S - 14, Y - S * 2 - deep - 3, X + S + deep + 14, Y, (x, y) => {
    const v = (y - Y + S * 2) / (S * 2);
    const l = lean(Math.max(0, Math.min(1, v)));
    const u = (x - X + S + 6 - l) / (S * 2);
    if (v >= 0 && v < 1 && u >= 0 && u < 1) return KINDS[kind](u, v);
    // Above: it runs back to the right.
    const w = (Y - S * 2 - y) / (deep * 0.62);
    const ux = (x - X + S + 6 - lean(0) - w * deep) / (S * 2);
    if (w >= 0 && w < 1 && ux >= 0 && ux < 1) { const C = kind ? TOPS[kind] : ux < 0.5 ? M : N; return ux < 0.03 || w > 0.86 ? C[7] : kind === 1 && Math.floor(w * 3 + ux * 2) % 2 ? C[5] : C[6]; }
    const s = (x - X - S + 6 - l) / deep;
    const sv = v + s * 0.19;
    if (s >= 0 && s < 1 && sv >= 0 && sv < 1) { const C = kind ? TOPS[kind] : sv < 0.5 ? N : A; const line = kind === 1 ? sv * 3 % 1 < 0.1 : kind === 2 || !kind && sv < 0.5 ? sv * 4 % 1 < 0.13 : false; return C[line ? 0 : kind === 4 ? 3 : 2]; }
    return 0;
  });
  if (face) { const l = lean(0.45); eyes(p, X - 6 + l, Y - S - 3, { gap: 7, rx: 3, ry: 4, look: face === "side" ? 1 : 0, shut: face === "shut", happy: face === "glad" }); if (face !== "side") p.arc(X - 6 + l, Y - S + 2, 5, 1.6, 0.3, 2.84, N[0]); else p.rect(X - 8 + l, Y - S + 6, 5, 1, N[0]); }
}
export const sign = {
  area: "world", groups: ["Made of"], long: { come: 0.55, stay: 3.2, go: 0.35, fast: 5 },
  come({ p, g, t, k }) {
    // Four quarters fall together from four sides, and none of them fits the others.
    halo(g, 0, 0, 36, A, 0.28);
    if (t < 0.2) {
      const v = [11, 9, 5, 2][k];
      for (const [q, [sx, sy]] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].entries()) { const [cx, cy] = [X - 6 + sx * (S / 2 + v), Y - S + sy * (S / 2 + v) - 1]; p.shade(cx - S / 2, cy - S / 2, cx + S / 2, cy + S / 2, (x, y) => [WOOD, STONE, ICE, JELLY][q]((x - cx + S / 2) / S, (y - cy + S / 2) / S)); }
      return;
    }
    const s = key(t, [0.2, 0.86], [0.28, 1.08, "out"], [0.36, 1]);
    pressed(p, X, Y, 2 - s, s, (q) => block(q, 0));
    if (k < 6) rays(p, X, Y - S, 31, k < 5 ? 36 : 38, 12, N, { turn: 0.13, sy: 0.85 });
    dust(p, X, Y, t - 0.2, { wide: 26, r: 4, long: 0.3 });
    if (k > 8) wink(p, X + 15, Y - 42, [4, 2, 0][k - 9] ?? 0, N[7]);
  },
  stay({ p, g, t }) {
    const AT = [0, 0.7, 1.15, 1.6, 2.05, 2.95];
    let q = 0;
    while (q < 5 && t >= AT[q + 1]) q += 1;
    const kind = q === 5 ? 0 : q;
    const e = t - AT[q];
    halo(g, 0, 0, 36, kind === 3 ? B : A, 0.28);
    if (kind === 0) { const s = q === 5 ? key(e, [0, 0.9], [0.1, 1.06, "out"], [0.18, 1]) : 1; return pressed(p, X, Y, 2 - s, s, (d) => block(d, 0)); }
    // It hops, turns once around itself in the air, and lands as something else.
    const hop = key(e, [0, 7], [0.1, 0, "in"]) + key(AT[q + 1] - t, [0, 7], [0.12, 0, "in"]);
    const thin = e < 0.05 ? 0.5 : 1;
    const isJelly = kind === 4;
    const heavy = kind === 2 && e >= 0.1 && e < 0.2;
    const s = isJelly ? 1 + ring(e - 0.1, 0.16, 15, 0.7) : heavy ? 0.94 : e >= 0.1 && e < 0.15 ? 0.95 : 1;
    const wob = isJelly ? Math.sin((e - 0.1) * 15) * Math.max(0, 1 - e * 1.05) * 1 : 0;
    pressed(p, X, Y, (2 - s) * thin, s, (d) => block(d, kind, wob, { face: isJelly && e > 0.3 ? (e < 0.55 ? "side" : e < 0.62 ? "shut" : "glad") : null }), { dy: -Math.round(hop) });
    if (kind === 1 && e > 0.12 && e < 0.2) for (const w of [-1, 1]) p.rect(X - 6 + w * 27, Y - 10, 3, 1, M[6]);
    if (kind === 2) { dust(p, X, Y, e - 0.1, { wide: 30, r: 5, long: 0.3 }); if (heavy) bits(p, X, Y, e - 0.1, [[-90, -70, 3, 5], [90, -70, 3, 5], [-60, -100, 2, 6], [70, -100, 2, 6]], N, { long: 0.3 }); }
    if (kind === 3 && e > 0.12) { const u = seg(e, 0.12, 0.42); wink(p, X - 22 + u * 34, Y - 38 + u * 12, u < 0.5 ? 5 : 3, N[7], B[7]); }
  },
  go({ p, g, k }) {
    // It falls apart into what it was.
    halo(g, 0, 0, [36, 30, 16, 0, 0, 0, 0][k], A, 0.26);
    if (k === 0) return pressed(p, X, Y, 1.07, 0.9, (s) => block(s, 0));
    for (const [q, [sx, sy]] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].entries()) {
      const r = [0, 9, 6, 3, 0, 0, 0][k];
      const [cx, cy] = [X - 6 + sx * (S / 2 + k * 4), Y - S + sy * (S / 2 + k * 3) - k];
      if (r) p.shade(cx - r, cy - r, cx + r, cy + r, (x, y) => [WOOD, STONE, ICE, JELLY][q]((x - cx + r) / r / 2, (y - cy + r) / r / 2));
      else wink(p, cx, cy, [0, 0, 0, 0, 4, 2, 0][k], N[7], [M, N, B, A][q][6]);
    }
    if (k === 6) gone(p, 0, 0, 0, -10, 3, A);
  },
  fast({ p, g, k, n }) {
    halo(g, 0, 0, 38, A, 0.3);
    p.tx -= 2; block(p, 0, k % 2 ? -0.3 : -0.15); p.tx += 2;
    rush(p, g, k, n, { long: 28, stretch: 1.06 });
  },
};
