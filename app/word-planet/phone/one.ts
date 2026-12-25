import type { Ball } from "../look.ts";
import { clamp, mix, smooth } from "../play.ts";
import type { Side } from "../side.ts";
import type { Fit, Frame } from "./frame.ts";
import type { Near } from "./near.ts";
import { rowOf } from "./order.ts";
import { below, keyOf, nearest, on, type Place, RIGHT, type Spoke, type Step } from "./place.ts";

/** Where its edge is now, and how large it is: its turning point is so far away that the spokes are almost level. */
const [EDGE, R] = [175, 3000];
/** Words begin where they did among the others of their group, and have so much room before the edge. The marks at the right keep their place. */
const [LEFT, ROOM, MARKS] = [20, 143, 38];
/** How far one word is from the next, and from the one in the middle. */
const [APART, OPEN] = [47, 96];
/** So large a word is in the middle, and the others. */
const [LARGE, SMALL] = [31, 17];

/** One word before its wall: its games stand beside it as high as the window, and the other words of its group above and below it. */
export class One implements Step {
  at = 0;
  readonly #side: Side;
  readonly #frame: Frame;
  readonly #near: Near;
  constructor(side: Side, frame: Frame, near: Near) {
    [this.#side, this.#frame, this.#near] = [side, frame, near];
  }
  ball(): Ball {
    const { s, mid } = this.#frame;
    return { x: (EDGE - R) * s, y: mid, r: R * s, front: RIGHT };
  }
  get tile(): number {
    const { s, wide } = this.#frame;
    return (wide - (EDGE + 16 + MARKS) * s) / 2;
  }
  get #down(): number {
    return this.tile / 0.75 + 6 * this.#frame.s;
  }
  /** So many rows of its games fit in the window. */
  get rows(): number {
    return Math.max(2, Math.floor((this.#frame.high + 6) / this.#down));
  }
  get front(): number {
    return this.#side.wrap(Math.round(this.at));
  }
  /** How far a word is from the middle, in words. */
  #o(k: number): number {
    return nearest(k - this.at, this.#side.n);
  }
  #y(o: number): number {
    const { s, mid } = this.#frame;
    return mid + clamp(bulge(o, APART * s, OPEN * s), -900 * s, 900 * s);
  }
  #a(o: number): number {
    const { s, mid } = this.#frame;
    return Math.asin(clamp((this.#y(o) - mid) / ((R - 60) * s), -0.6, 0.6));
  }

  words(): number[] {
    return Array.from({ length: 21 }, (_, k) => this.#side.wrap(this.front + k - 10));
  }
  /** In one line or two, as somebody finds it among the others, and how it is in the middle. */
  #fits(k: number): { rest: Fit; large: Fit } {
    const { s } = this.#frame;
    const text = this.#frame.text(k);
    const rest = this.#frame.fit(text, ROOM * s, { most: SMALL * s, least: 15 * s });
    return { rest, large: this.#frame.fit(text, ROOM * s, { most: LARGE * s, least: rest.stack === 1 ? Infinity : 26 * s }) };
  }
  word(k: number): Place {
    const { s, ceil, floor } = this.#frame;
    const o = this.#o(k);
    const f = smooth(1, 0, Math.abs(o));
    const { rest, large } = this.#fits(k);
    const a = this.#a(o);
    const y = this.#y(o);
    return {
      ...on(this.ball(), a, ((LEFT - EDGE) * s) / Math.cos(a)), y, turn: a,
      size: mix(rest.size, large.size, f), stack: mix(rest.stack, large.stack, f),
      seen: mix(0.62, 1, f) * smooth(ceil + 34 * s, ceil + 56 * s, y) * smooth(floor + 8, floor - 18, y),
    };
  }

  covers(): number[] {
    const { n } = this.#side;
    return [-1, 0, 1].flatMap((by) => {
      const k = this.#side.wrap(this.front + by);
      return n > 0 && Math.abs(this.#o(k)) < 0.98 ? this.#side.games(k).slice(0, this.rows * 2).map((_, j) => keyOf(k, j)) : [];
    });
  }
  /** Two beside each other, the best ones in the middle. Those of the next word come out of its row. */
  cover(k: number, j: number): Place {
    const { s, mid } = this.#frame;
    const { tile, rows } = this;
    const nth = Math.floor(j / 2);
    if (nth >= rows) return below(this.cover(k, (nth % rows) * 2 + (j % 2)));
    const o = this.#o(k);
    if (Math.abs(o) >= 1) return this.#left(k, j, o);
    const f = smooth(0.8, 0.06, Math.abs(o));
    const x = (EDGE + 7) * s + ((j % 2) + 0.5) * (tile + 6 * s);
    const y = mid + (rowOf(nth) - (rows % 2 === 0 ? 0.5 : 0)) * this.#down;
    return { x: mix((EDGE + 24 + (j % 2) * 40) * s, x, f), y: mix(this.#y(o), y + o * 60 * s, f), size: mix(34 * s, tile, f), turn: 0, seen: smooth(0.95, 0.35, Math.abs(o)), light: 1, under: nth > 0 && f === 0 ? 1 : 0 };
  }
  /** The games of the other words stay on their spokes, until those of the open word have grown over them. */
  #left(k: number, j: number, o: number): Place {
    const { x, size } = this.#near.column(j % 2);
    return { x, y: this.#y(o), size, turn: this.#a(o), seen: 0, light: 0.98, under: k >= 0 && j > 1 ? 1 : 0 };
  }

  #away(g: number): number {
    const { from, to } = this.#frame.land(g);
    return Math.max(0, Math.abs(nearest((from + to - 1) / 2 - this.at, this.#side.n)) - (to - from - 1) / 2);
  }
  names(): number[] {
    const here = this.#frame.g(this.front);
    return [-1, 0, 1].map((by) => this.#frame.wrapLand(here + by));
  }
  name(g: number): Place {
    const { s, ceil, mid, many } = this.#frame;
    const size = this.#frame.fitName(this.#frame.land(g).name, 180 * s, 19 * s);
    const seen = 0.95 * smooth(0.5, 0.12, this.#away(g));
    const here = this.#frame.g(this.front);
    // The others leave where they are.
    return { x: 18 * s, y: seen > 0 ? ceil + 17 * s : mid + clamp(nearest(g - here, many) * APART, -900, 900) * s, size, turn: 0, seen };
  }
  wedge(i: number): number {
    return wedgeAt(i, this.#frame.areaOf[this.#frame.g(this.front)]!);
  }
  spokes(): number[] {
    return this.words();
  }
  spoke(id: number): Spoke {
    const { s } = this.#frame;
    const { n } = this.#side;
    const k = id < n ? id : this.#frame.land(id - n).from - 1;
    const { r } = this.ball();
    return { a: this.#a(this.#o(k) + 0.5), from: r - (EDGE - 6) * s, to: r, seen: id < n ? 0.1 : 0 };
  }
}
/** So near only the area of the word is in sight. */
export const wedgeAt = (i: number, own: number): number => (i === own ? -2 : i > own ? 1.6 : -2.4 - (own - i) * 0.01);
/** Rows that are high in the middle: where the one begins that is `o` rows further. */
export function bulge(o: number, small: number, big: number): number {
  const far = Math.abs(o);
  const more = far >= 1 ? 0.5 : far - (far * far) / 2;
  return Math.sign(o) * (far * small + more * (big - small));
}
