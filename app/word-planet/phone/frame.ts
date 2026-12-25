import { knownOf } from "../columns.ts";
import { broken } from "../lines.ts";
import { clamp, mix } from "../play.ts";
import type { Side } from "../side.ts";
import { HEAD, SHELF } from "../sizes.ts";
import type { Land } from "../words.ts";

/** How large a name is, whether it stands in two lines, and how wide it is then. */
export interface Fit {
  size: number;
  stack: 0 | 1;
  w: number;
}
/** So many of the best known words of a group are asked for their best game. */
const TOPS = 12;

/** What all stages share: the window, which words of a group are known best, and how large a name can be. */
export class Frame {
  readonly side: Side;
  /** The best known words of each group that have different games, the best first. */
  tops: number[][] = [];
  /** The place of a word among those, or -1. */
  topOf = new Int16Array(0);
  /** From 0 to 1: how many words are better known. */
  readonly share: number[] = [];
  /** The groups of each area. */
  readonly areas: { from: number; to: number }[];
  readonly areaOf: number[] = [];
  /** The words of each area. */
  readonly areaWords: { from: number; to: number }[];
  readonly #halves = new Map<string, string[]>();

  constructor(side: Side) {
    this.side = side;
    const { landAt } = side;
    this.areaWords = side.areas.map(({ from, to }) => ({ from, to }));
    this.areas = side.areas.map(({ from, to }) => ({ from: landAt[from]!, to: landAt[to - 1]! + 1 }));
    for (const [i, { from, to }] of this.areas.entries()) for (let g = from; g < to; g += 1) this.areaOf[g] = i;
    this.counts();
  }
  /** Which words are known best. That depends on the games that stand on them. */
  counts(): void {
    const { side } = this;
    const { n, blocks } = side;
    const known = knownOf(side);
    for (const [at, k] of known.map((_, own) => own).toSorted((a, b) => known[b]! - known[a]!).entries()) this.share[k] = at / n;
    this.topOf = new Int16Array(n).fill(-1);
    this.tops = blocks.map(({ land }) => this.#best(land));
  }
  #best({ from, to }: Land): number[] {
    const had = new Set<number>();
    const best: number[] = [];
    for (const k of Array.from({ length: to - from }, (_, at) => from + at).toSorted((a, b) => this.share[a]! - this.share[b]!)) {
      const [game] = this.side.games(k);
      if (game === undefined || had.has(game) || best.length === TOPS) continue;
      had.add(game);
      this.topOf[k] = best.length;
      best.push(k);
    }
    return best;
  }

  get s(): number {
    return this.side.play.wide / 390;
  }
  get wide(): number {
    return this.side.play.wide;
  }
  /** Below the page's head, and below the moons when there are any. */
  get ceil(): number {
    return HEAD + 6 + this.side.crown * SHELF;
  }
  /** Just above the line. */
  get floor(): number {
    return this.side.play.tall - 4;
  }
  get mid(): number {
    return (this.ceil + this.floor) / 2;
  }
  get high(): number {
    return this.floor - this.ceil;
  }
  land(g: number): Land {
    return this.side.blocks[g]!.land;
  }
  /** The group of a word. */
  g(k: number): number {
    return this.side.landAt[k]!;
  }
  get many(): number {
    return this.side.blocks.length;
  }
  wrapLand(g: number): number {
    return ((g % this.many) + this.many) % this.many;
  }
  text(k: number): string {
    return this.side.words[k]!.text;
  }
  measure(text: string, size: number): number {
    return this.side.play.glass.measure(text, size);
  }

  /** A name in its two halves, or all of it when it is one word. */
  halves(text: string): string[] {
    const own = this.#halves.get(text) ?? broken(this.side.play, text, 20, 1);
    this.#halves.set(text, own);
    return own;
  }
  /** How wide a name is in one line, or in two. */
  width(text: string, size: number, stack = 0): number {
    const one = stack < 1 ? this.measure(text, size) : 0;
    return stack > 0 ? mix(one, Math.max(...this.halves(text).map((half) => this.measure(half, size))), stack) : one;
  }
  #largest(room: number, most: number, wide: (size: number) => number): number {
    const at = wide(most);
    if (at <= room) return most;
    // Smaller letters have another width, so the second look is the right one.
    const size = (most * room) / at;
    return clamp((size * room) / wide(size), 1, most);
  }
  /** As large as a name can be in some room. It gets two lines only where one would be smaller than `least`. */
  fit(text: string, room: number, { most, least }: { most: number; least: number }): Fit {
    const size = this.#largest(room, most, (at) => this.width(text, at));
    const low = this.#largest(room, most * 0.94, (at) => this.width(text, at, 1));
    if (size >= least || this.halves(text).length === 1 || low <= size) return { size, stack: 0, w: this.width(text, size) };
    return { size: low, stack: 1, w: this.width(text, low, 1) };
  }
  /** The same for a name that stays in one line. */
  fitName(text: string, room: number, most: number): number {
    return this.#largest(room, most, (at) => this.width(text, at));
  }
}
