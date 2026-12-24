import type { Place } from "../../groups.ts";
import { clamp, smooth } from "../../play.ts";
import { GAP } from "./line.ts";
import type { Paper } from "./paper.ts";
import { type Act, bump, EMBER, GOLD, hash, LONG, out, sunAt } from "./tools.ts";

/** How strong the line is while nothing happens. */
const LINE = 0.5;
const rest = (p: Paper, much = 1): void => {
  const { soft, much: own } = p.shape;
  for (let k = 0; k < soft.length; k += 1) p.at(soft[k]!, p.a, LINE * much * own[k]!, -0.25);
};
/** From the left to the right, above and below at once. */
const both = (u: number): number => 1 - Math.abs(2 * u - 1);
/** Goes over every pixel of the line: which one it is, where it lies, and which way is out there. */
function over(p: Paper, draw: (at: { k: number; n: number; x: number; y: number; dx: number; dy: number }) => void): void {
  const { line, out: way } = p.shape;
  for (let n = 0; n < line.length; n += 1) {
    const k = line[n]!;
    draw({ k, n, x: k % p.w, y: Math.floor(k / p.w), dx: way[n * 2]!, dy: way[n * 2 + 1]! });
  }
}
/** How bright signals make that place on the line, which run along it. The knots where they pass stay lit for a moment. */
function signalAt(a: number, t: number, pixels: number): number {
  let light = 0;
  for (let q = 0; q < 3; q += 1) {
    const way = q % 2 ? -1 : 1;
    const at = hash(q, 5) * 0.2 + q / 3 + way * 0.55 * out(t / 1.4);
    const back = way * (at - a);
    light = Math.max(light, 1 - (back - Math.floor(back)) / 0.055);
    const knot = Math.round(a * 22) / 22;
    const passed = way * (at - knot);
    const since = passed - Math.floor(passed);
    if (Math.abs(a - knot) * pixels < 0.8 && since < 0.16) light = Math.max(light, 0.9 - since * 4);
  }
  return light;
}

/** The line around the letters of each area, and what happens to it. At rest every name is as easy to read as without. */
export const OUTLINES: Record<Place, Act> = {
  /** A fuse: it burns from the left to the right, above and below, and what it leaves behind cools down. */
  action(p, t) {
    rest(p);
    if (t < 0) return;
    const [head, beat] = [(t / 1.05) * 1.02, Math.floor(t * 24)];
    over(p, ({ k, n, x, y, dy }) => {
      const age = head - both(p.shape.along[n]!);
      const heat = 1 - age / 0.42;
      if (age < 0 || heat <= 0) return;
      const color = heat > 0.86 ? p.a : heat > 0.45 ? GOLD : EMBER;
      p.at(k, color, 0.35 + 0.65 * heat, heat > 0.9 ? 0.8 : 0);
      if (dy >= 0) return;
      // Small flames on what burns.
      const high = Math.floor(heat * 3.4 * hash(x, beat));
      for (let q = 1; q <= high; q += 1) p.px(x, y - q, q === high ? EMBER : GOLD, 0.9 - 0.2 * q);
    });
  },
  /** Somebody lays it anew, stone by stone. */
  building(p, t) {
    if (t < 0) return rest(p);
    const fades = 1 - smooth(0, 0.16, t);
    over(p, ({ k, x, y, dx, dy }) => {
      const stone = Math.floor(x / 5);
      const own = t - 0.12 - (stone * 5 * 0.85) / p.w - 0.12 * hash(stone, dy + 2);
      if (own < 0) return p.at(k, p.a, LINE * fades, -0.25);
      const off = Math.round(5 * (1 - out(own / 0.15)));
      const hot = 1 - clamp((own - 0.13) / 0.42, 0, 1);
      p.px(x + (dy ? 0 : dx * off), y + dy * off, p.a, LINE + (1 - LINE) * hot, own < 0.13 ? 0 : -0.25 + 0.9 * hot);
    });
  },
  /** Signals run along it. */
  brains(p, t) {
    rest(p);
    if (t < 0) return;
    const { line, along } = p.shape;
    const much = 1 - smooth(1.2, 1.5, t);
    for (let n = 0; n < line.length; n += 1) {
      const light = signalAt(along[n]!, t, line.length);
      if (light > 0) p.at(line[n]!, p.a, Math.min(1, 0.5 + light) * much, light * 0.8);
    }
  },
  /** It breathes: a wave goes out from the letters, and a smaller one after it. */
  mood(p, t) {
    rest(p);
    if (t < 0) return;
    const { far } = p.shape;
    for (const [late, much] of [[0, 1], [0.34, 0.7]] as const) {
      const u = (t - late) / 1.15;
      if (u <= 0 || u >= 1) continue;
      const [at, alpha] = [GAP + 0.6 + 7 * out(u) * much, 0.62 * much * (1 - u) ** 1.5 * smooth(0, 0.12, u)];
      for (let k = 0; k < far.length; k += 1) {
        const near = 1.2 - Math.abs(far[k]! - at);
        if (near > 0.08) p.at(k, p.a, alpha * Math.min(1, near), 0.2 * (1 - u));
      }
    }
  },
  /** A pen writes it anew. The ink is wet behind it, and dries. */
  story(p, t) {
    if (t < 0) return rest(p);
    const dries = smooth(1.3, LONG, t);
    rest(p, 0.3 + 0.7 * (1 - smooth(0, 0.14, t)) + 0.7 * dries);
    const u = clamp(t / 1.3, 0, 1);
    const head = u * u * (3 - 2 * u) * 1.01;
    const nib = { x: 0, y: 0, up: 1, along: -1 };
    over(p, ({ k, n, x, y, dy }) => {
      const along = p.shape.along[n]!;
      if (along > head) return;
      if (along > nib.along) Object.assign(nib, { x, y, up: dy > 0 ? 1 : -1, along });
      const wet = 1 - (head - along) / 0.34;
      p.at(k, p.a, (LINE + (1 - LINE) * Math.max(0, wet)) * (1 - dries), wet > 0 ? 0.6 * wet : -0.25);
    });
    if (nib.along < 0 || t > 1.35) return;
    // The pen itself leans over what it writes.
    for (const [q, light] of [0.85, 0.35, 0, 0, 0].entries()) p.px(nib.x + Math.ceil((q + 1) * 0.6), nib.y + nib.up * (q + 1), p.b, 1, light);
  },
  /** Grass comes up on it, the wind goes through, and it goes down again. */
  world(p, t) {
    rest(p);
    if (t < 0) return;
    over(p, ({ k, x, y, dy }) => {
      const up = bump((t - (0.45 * x) / p.w) / 1.2);
      const high = Math.round((0.9 + 3 * hash(x, 3) ** 1.8) * Math.min(1, 1.5 * up));
      if (dy >= 0 || high === 0) return;
      const wind = Math.round(Math.sin(t * 7 - x * 0.16) * up);
      p.at(k, p.a, 0.9, -0.3);
      for (let q = 1; q <= high; q += 1) p.px(x + (q > 2 ? wind : 0), y - q, p.a, 0.95, q === high ? 0.12 : -0.14 * (high - q));
    });
  },
  /** The sun goes over it, and lights the side that it is on. */
  good(p, t) {
    rest(p, 0.8);
    if (t < 0) return;
    const [sun, much] = [sunAt(p, t), 1.3 * bump(t / LONG) ** 0.5];
    over(p, ({ k, x, y }) => {
      const near = Math.exp(-(((x - sun.x) / 15) ** 2) - ((y - sun.y) / 15) ** 2);
      if (near > 0.08) p.at(k, sun.late > 0.5 ? p.b : GOLD, near * much, 0.45 * near);
    });
  },
};
