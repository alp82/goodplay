// An effect for pixelfx (https://github.com/patch-gg/pixelfx), which `draw.mjs` puts next to its own.
import { clamp, ease, fit, Lights, Rng, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Heart burst",
  desc: "Somebody loves something: a heart flashes white, a thin ring snaps out, small hearts are thrown wide, brake, hang for a moment and wink out one after the other.",
  tags: ["pickup", "heart", "love", "burst", "one-shot"],
  size: [100, 100],
  origin: [50, 56],
  duration: 0.8,
  loop: false,
  fps: 30,
  options: { palette: ["#35082a", "#6a1a56", "#a83388", "#e35fbb", "#ff8fd8", "#ffb8e6", "#ffe0f5", "#ffffff"], seed: 7 },
};

const HEARTS = [
  [".aa.aa.", "abbaaaa", "abaaaaa", ".aaaaa.", "..aaa..", "...a..."],
  [".a.a.", "abaaa", "aaaaa", ".aaa.", "..a.."],
  ["a.a", "aaa", ".a."],
];

export function create(o) {
  const C = fit(o.palette, 8);
  const R = new Rng(o.seed);
  const lights = new Lights();
  lights.add(0, 0, 26, C[4], 0.7, 0.26);
  // They go all around, and a little more upwards, as if they were lighter than air.
  const hearts = Array.from({ length: 9 }, (_, i) => {
    const a = -TAU / 4 + ((i + R.range(-0.18, 0.18)) / 9) * TAU;
    return { x: 0, y: 0, a, speed: i % 2 ? R.range(150, 180) : R.range(235, 270), sway: R.range(0, TAU), size: i % 2 ? 1 : 0, life: i % 2 ? R.range(0.38, 0.5) : R.range(0.52, 0.72), color: i % 4 === 1 ? C[6] : i % 2 ? C[5] : C[4] };
  });
  const sparks = Array.from({ length: 12 }, (_, i) => ({ a: ((i + 0.5) / 12) * TAU + R.range(-0.15, 0.15), far: R.range(26, 40), life: R.range(0.2, 0.34) }));
  let t = 0;
  return {
    update(dt) {
      t += dt;
      for (const heart of hearts) {
        heart.speed -= heart.speed * 7 * dt;
        // Once it has lost its speed it goes on rising, and sways a little.
        const floats = clamp((t - 0.14) / 0.2, 0, 1);
        heart.x += (Math.cos(heart.a) * heart.speed + Math.sin(t * 9 + heart.sway) * 9 * floats) * dt;
        heart.y += (Math.sin(heart.a) * heart.speed - 24 * floats) * dt;
      }
      lights.update(dt);
    },
    draw(p) {
      const u = t / 0.2;
      if (u < 1) {
        const r = 5 + 16 * ease.outExpo(u);
        p.ring(0, 0, r, u < 0.35 ? 2 : 1, u < 0.25 ? WHITE : C[5], 1.25 - u * 1.2);
        p.glowRing(0, 0, r, 4, C[4], 0.35 * (1 - u));
      }
      for (const { a, far, life } of sparks) {
        const k = t / life;
        if (k >= 1) continue;
        const r = 7 + (far - 7) * ease.outExpo(k);
        const tail = r - 5 * (1 - k);
        p.line(Math.cos(a) * tail, Math.sin(a) * tail, Math.cos(a) * r, Math.sin(a) * r, k < 0.4 ? C[6] : C[5], clamp(1.4 * (1 - k), 0, 1));
      }
      for (const { x, y, size, life, color } of hearts) {
        const k = t / life;
        if (k >= 1) continue;
        // It shrinks in steps, as a sprite would, and never fades into a haze.
        const art = HEARTS[Math.min(2, size + (k > 0.62 ? 1 : 0) + (k > 0.84 ? 1 : 0))];
        const fresh = t < 0.07;
        p.sprite(art, { a: fresh ? WHITE : color, b: WHITE }, Math.round(x - art[0].length / 2), Math.round(y - art.length / 2), { a: 1 });
        p.glow(x, y, 5, C[4], 0.28 * (1 - k));
      }
      if (t < 0.075) p.sprite(HEARTS[0], { a: WHITE, b: WHITE }, -3, -3, { a: 1 });
      lights.draw(p);
    },
  };
}
