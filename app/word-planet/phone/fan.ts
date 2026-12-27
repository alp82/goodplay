import type { Ball } from "../look.ts";
import { clamp, mix, type Point, smooth } from "../play.ts";
import type { Side } from "../side.ts";
import type { Frame } from "./frame.ts";
import { hidden, keyOf, nearest, on, type Place, polar, RIGHT, type Spoke, type Step } from "./place.ts";
import type { Whole } from "./whole.ts";

/** Where its turning point is, how large it is, where names begin, and how much room the marks take at the right. In a window that is 390 wide. */
const [CENTER, R, LEFT, MARKS] = [-330, 860, 20, 54];
/** So many covers a group shows at most, and how large the words below its name are. */
const [MOST, WORD] = [6, 15.5];
/** From where to where the line between two groups goes, from the turning point. */
const LINE = { from: 336, to: 750 };

/** Where the name of a group stands in its blade. */
interface Named {
  size: number;
  w: number;
  from: number;
  hasWords: boolean;
}

/** One area opens like a fan, and all its groups are in sight at once. The words of each lie folded in its blade. */
export class Fan implements Step {
  at = 0;
  /** Which area is in the middle, with parts of one while a hand turns it. */
  turn = 0;
  /** Somebody still comes to it from the whole planet. Then the rest of that lies beside it. */
  isAhead = false;
  readonly #side: Side;
  readonly #frame: Frame;
  readonly #whole: Whole;
  constructor(side: Side, frame: Frame, whole: Whole) {
    [this.#side, this.#frame, this.#whole] = [side, frame, whole];
  }
  ball(): Ball {
    const { s, mid } = this.#frame;
    return { x: CENTER * s, y: mid, r: R * s, front: RIGHT };
  }
  /** How far it opens to each side. */
  get open(): number {
    const { s, high } = this.#frame;
    return Math.asin(clamp((high / 2 - 22 * s) / (540 * s), 0.2, 0.85));
  }
  get #many(): number {
    return this.#frame.areas.length;
  }
  get area(): number {
    return ((Math.round(this.turn) % this.#many) + this.#many) % this.#many;
  }
  #off(i: number): number {
    return nearest(i - this.turn, this.#many) * (2 * this.open + 0.34);
  }
  blade(g: number): { a: number; step: number } {
    const i = this.#frame.areaOf[g]!;
    const { from, to } = this.#frame.areas[i]!;
    const step = (2 * this.open) / (to - from);
    return { a: this.#off(i) - this.open + (g - from + 0.5) * step, step };
  }
  /** The group whose blade lies there. */
  groupAt(point: Point): number {
    const { a } = polar(this.ball(), point);
    return this.names().reduce((best, g) => (Math.abs(this.blade(g).a - a) < Math.abs(this.blade(best).a - a) ? g : best));
  }
  names(): number[] {
    return [-1, 0, 1].flatMap((by) => {
      const { from, to } = this.#frame.areas[(this.area + by + this.#many) % this.#many]!;
      return Array.from({ length: to - from }, (_, k) => from + k);
    });
  }
  /** The next area lies outside of the window and needs no fading, unless the rest of the planet lies there. */
  #seen(a: number): number {
    return smooth(1.6, 1.4, Math.abs(a)) * (this.isAhead ? smooth(this.open + 0.2, this.open + 0.02, Math.abs(a)) : 1);
  }
  /** How far from the turning point names begin. */
  #start(a: number): number {
    return ((LEFT - CENTER) * this.#frame.s) / Math.cos(clamp(a, -1, 1));
  }
  #named(g: number): Named {
    const { s } = this.#frame;
    const { a, step } = this.blade(g);
    const from = this.#start(a);
    const thick = step * (from + 50 * s);
    const { name } = this.#frame.land(g);
    const size = this.#frame.fitName(name, 150 * s, clamp(thick * 0.5, 17.5 * s, 25 * s));
    return { size, w: this.#frame.measure(name, size), from, hasWords: thick > 60 * s };
  }
  /** Covers leave the names their room. */
  #coverFrom({ from, w }: Named): number {
    const { s } = this.#frame;
    return Math.max(506 * s, from + Math.max(w + 12 * s, 148 * s));
  }
  name(g: number): Place {
    const { a, step } = this.blade(g);
    const { size, from, hasWords } = this.#named(g);
    const up = hasWords ? -Math.min(13 * this.#frame.s, step * from * 0.16) / from : 0;
    return { ...on(this.ball(), a + up, from - this.ball().r), size, turn: a, seen: this.#seen(a) };
  }

  covers(): number[] {
    return this.names().flatMap((g) => this.#frame.best[g]!.slice(0, MOST).map(({ k, nth }) => keyOf(k, nth)));
  }
  cover(k: number, j: number): Place {
    const g = this.#frame.g(k);
    const { a } = this.blade(g);
    if (this.isAhead && Math.abs(a) > this.open + 0.06) return this.#onPlanet(k, j, g);
    const at = this.#frame.bestAt.get(keyOf(k, j)) ?? MOST;
    const own = at < MOST ? this.#inBlade(g, at) : null;
    return own && own.seen > 0.02 ? own : this.#onSpoke(k, j);
  }
  /** Behind the name, one after the other. Two fit between the names and the marks, also where they stand askew. */
  #inBlade(g: number, nth: number): Place {
    const { s, wide } = this.#frame;
    const { a, step } = this.blade(g);
    let [d, w] = [this.#coverFrom(this.#named(g)), 0];
    const end = wide - MARKS * s;
    const most = ((end - (d + CENTER * s) - 6 * s) / 2) * mix(1, 0.86, Math.abs(Math.sin(a)));
    for (let n = 0; n <= nth; n += 1) {
      w = Math.min(0.75 * step * d * 0.88, 82 * s, most);
      if (n < nth) d += w + 5 * s;
    }
    const at = on(this.ball(), a, d + w / 2 - this.ball().r);
    const right = at.x + (w / 2) * Math.cos(a) + (w / 1.5) * Math.abs(Math.sin(a));
    return { ...at, size: w, turn: a, seen: this.#seen(a) * smooth(end + 9 * s, end + 2 * s, right), light: 0.96 };
  }
  /** Beside the area that is open lies the rest of the planet, as large as it is from here. */
  #onPlanet(k: number, j: number, g: number): Place {
    const { r } = this.ball();
    const face = this.#whole.faceOf(k, j);
    const a = this.#beside(face?.x ?? this.#whole.middleOf(g));
    return { ...on(this.ball(), a, (face?.down ?? -0.3) * r), size: (face?.size ?? 0.08) * r, turn: a, seen: face ? face.seen : 0, light: 0.9 };
  }
  #beside(x: number): number {
    const { areas, span } = this.#side;
    const { start, long } = areas[this.area]!;
    const a = (nearest(x - start - long / 2, span) / span) * 2 * Math.PI;
    return Math.sign(a) * Math.max(Math.abs(a), 1.12);
  }
  /** Where the name of another area is then. It leaves the window with the planet. */
  ringed(i: number): Place & { bend: number } {
    const { start, long } = this.#side.areas[i]!;
    const a = this.#beside(start + long / 2);
    return { ...on(this.ball(), a, 34), size: 38, turn: a + (this.#whole.area(i).turn - this.#whole.angle(start + long / 2)), seen: 0, bend: 0 };
  }
  /** Where the spoke of a word lies while its blade is closed. */
  #folded(k: number): { a: number; step: number } {
    const g = this.#frame.g(k);
    const { from, to } = this.#frame.land(g);
    const { a, step } = this.blade(g);
    return { a: a + step * ((k + 0.5 - from) / (to - from) - 0.5), step: step / (to - from) };
  }
  /** As narrow as its spoke, and as far out as it will be among the words. So each has a way of its own from here on. */
  #onSpoke(k: number, j: number): Place {
    const { s } = this.#frame;
    const { a, step } = this.#folded(k);
    const { x, size } = this.#side.group.column(Math.min(j, 1));
    const d = (x - CENTER * s) / Math.cos(clamp(a, -1, 1));
    return hidden(on(this.ball(), a, d - this.ball().r), Math.min(size, step * d * 0.62), a);
  }

  /** In a wide blade its best known words stand below its name. */
  words(): number[] {
    return this.names().flatMap((g) => this.#listed(g).map(({ k }) => k));
  }
  #listed(g: number): { k: number; from: number; down: number }[] {
    const named = this.#named(g);
    const { from, hasWords, size } = named;
    if (!hasWords) return [];
    const { s } = this.#frame;
    const room = this.#coverFrom(named) - from - 14 * s;
    const lines = this.blade(g).step * from > 100 * s ? 2 : 1;
    const out: { k: number; from: number; down: number }[] = [];
    let [line, x] = [0, 0];
    for (const { k, nth } of this.#frame.best[g]!) {
      if (nth > 0) break;
      const w = this.#frame.measure(this.#frame.text(k), WORD * s);
      if (x > 0 && x + w > room) [line, x] = [line + 1, 0];
      if (line >= lines) break;
      if (w > room) continue;
      out.push({ k, from: from + x, down: size * 0.5 + 8 * s + line * 21 * s });
      x += w + 13 * s;
    }
    return out;
  }
  word(k: number): Place {
    const { s } = this.#frame;
    const g = this.#frame.g(k);
    const { a } = this.blade(g);
    const own = this.#frame.bestAt.has(keyOf(k, 0)) ? this.#listed(g).find((one) => one.k === k) : undefined;
    if (!own) {
      const folded = this.#folded(k).a;
      return hidden(on(this.ball(), folded, this.#start(folded) - this.ball().r), 5 * s, folded);
    }
    // Below the name, across the blade.
    const at = on(this.ball(), a, own.from - this.ball().r);
    return { x: at.x - Math.sin(a) * own.down, y: at.y + Math.cos(a) * own.down, size: WORD * s, turn: a, seen: this.#seen(a) * 0.86 };
  }

  /** The name of the area that is open. The next one comes from below. */
  title(i: number): Place {
    const { s, ceil } = this.#frame;
    const o = nearest(i - this.turn, this.#many);
    return { x: 18 * s, y: ceil + 20 * s + clamp(o, -1, 1) * 34 * s, size: 27 * s, turn: 0, seen: smooth(0.5, 0.08, Math.abs(o)) };
  }
  wedge(i: number): number {
    return this.#off(i) - this.open - 0.17;
  }
  #isFirst(g: number): boolean {
    return g === this.#frame.areas[this.#frame.areaOf[g]!]!.from;
  }
  spokes(): number[] {
    return this.names().flatMap((g) => [...(this.#isFirst(g) ? [this.#side.n + g] : []), this.#frame.land(g).to - 1]);
  }
  spoke(id: number): Spoke {
    const { n } = this.#side;
    const { s } = this.#frame;
    const g = id < n ? this.#frame.g(id) : id - n;
    const { a, step } = this.blade(g);
    const { from, to } = this.#frame.land(g);
    const own = { from: LINE.from * s, to: LINE.to * s };
    if (id >= n) return { a: a - step / 2, ...own, seen: this.#isFirst(g) ? 0.3 * this.#seen(a) : 0 };
    return { a: a + step * ((id + 1 - from) / (to - from) - 0.5), ...own, seen: id === to - 1 ? 0.3 * this.#seen(a) : 0 };
  }
}
