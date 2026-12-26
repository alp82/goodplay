import { clamp } from "./play.ts";
import type { Play } from "./play.ts";
import type { Round } from "./round.ts";
import { plain, Wheel } from "./wheel.ts";

/** A word with fewer games has a wall that ends. */
const MANY = 34;
/** So many of a word's games are the first thing that one sees of its wall. */
const SEEN = 18;
/** So many walls are remembered with how far they were rolled. */
const KEPT = 24;

/** The games of one word, or those that some have in common, as a wall that rolls to both sides, for as long as there are any. */
export class Wall {
  readonly wheel: Wheel;
  readonly #play: Play;
  readonly #words: number[];
  /** When its games came, so that they don't pop up. */
  #since: number;
  constructor(play: Play, words: number[]) {
    [this.#play, this.#words] = [play, words];
    this.wheel = new Wheel(0, [plain(1)], { calm: play.calm });
    this.#since = words.length === 1 ? 0 : Infinity;
  }
  /** The first of its words, by its number among all of them. */
  get word(): number {
    return this.#words[0]!;
  }
  /** The best ones of a word are there at once, and all others come when somebody looks at it. */
  get games(): number[] {
    const { book } = this.#play;
    return book.wall(this.#words) ?? (this.#words.length === 1 ? book.best(this.#words[0]!) : []);
  }
  /** How many there are, or null while nobody knows. */
  get count(): number | null {
    const { book } = this.#play;
    return this.#words.length === 1 ? book.count(this.#words[0]!) : (book.wall(this.#words)?.length ?? null);
  }
  /** Few games stand together in the middle. */
  get isFew(): boolean {
    return (this.count ?? MANY) < MANY;
  }
  get rows(): number {
    const count = this.count ?? MANY;
    return count <= 3 ? 1 : count <= 8 ? 2 : 3;
  }
  /** How far one can roll it, in columns to each side. */
  get reach(): number {
    return this.isFew ? Math.floor(Math.ceil((this.count ?? 0) / this.rows) / 2) : Infinity;
  }
  /** Turns it at once by so many columns, as far as it goes, and says how many those were. */
  rolls(by: number): number {
    const { wheel, reach } = this;
    const from = wheel.at;
    wheel.put(clamp(from + by, -reach, reach));
    return wheel.at - from;
  }
  /** How far from the middle of the window the column hangs that the keys mean. Whoever has come back from a game may find the wall between two of them. */
  get aside(): number {
    return Math.round(this.wheel.at) - this.wheel.at;
  }
  /** How far its games have faded in, from 0 to 1. */
  shown(now: number): number {
    if (this.#since === Infinity && this.games.length > 0) this.#since = now;
    return clamp((now - this.#since) / 220, 0, 1);
  }
  tick(now: number): void {
    const { wheel, reach } = this;
    wheel.tick(now);
    if (!wheel.isRunning && wheel.held < 0 && Math.abs(wheel.at) > reach) wheel.fly(clamp(wheel.at, -reach, reach), now);
  }
}

/** The walls that somebody has looked at, by the place of their word. */
export class Walls {
  readonly #play: Play;
  readonly #round: Round;
  readonly #walls = new Map<number, Wall>();
  /** The word that somebody has turned to last, until they leave the walls. */
  #turnedTo = -1;
  constructor(play: Play, round: Round) {
    [this.#play, this.#round] = [play, round];
    round.rolled = (k) => (round.guest?.k === k ? round.guest.wall : (this.#walls.get(k) ?? null));
  }
  /** Other words have games now. What somebody has rolled stays so with its word. */
  changes(): void {
    const known = [...this.#walls.values()];
    this.#walls.clear();
    this.#turnedTo = -1;
    for (const wall of known) if (this.#round.has(wall.word)) this.#walls.set(this.#round.placeOf(wall.word), wall);
  }
  of(k: number): Wall {
    const { guest } = this.#round;
    if (guest?.k === k) return guest.wall;
    let wall = this.#walls.get(k);
    if (!wall) this.#walls.set(k, (wall = new Wall(this.#play, [this.#round.words[k]!.at])));
    return wall;
  }
  get center(): Wall {
    return this.of(this.#round.center);
  }

  /** The die goes past these. Their games are on their way before anybody sees them. */
  passes(words: number[]): void {
    for (const k of words) {
      const { games } = this.of(k);
      for (const game of games.slice(0, SEEN)) this.#play.glass.soon(game, this.#round.wallTile);
    }
  }

  /** `brings` says whether the word in the middle and those beside it are going to be looked at. `isOpen`: somebody stands before a wall. */
  tick(now: number, since: number, { brings, isOpen }: { brings: number[]; isOpen: boolean }): void {
    const round = this.#round;
    const { swap, center } = round;
    if (swap.t < 1) swap.t = this.#play.calm ? 1 : Math.min(1, swap.t + since / 320);
    if (brings.length === 0 && !isOpen) this.#turnedTo = -1;
    else if (brings.length > 0 && this.#turnedTo !== center) {
      this.#turnedTo = center;
      this.#play.book.turnedTo([round.words[center]!.at]);
    }
    for (const away of brings) void this.of(round.wrap(center + away)).games;
    if (round.guest) {
      const { wheel } = round.guest.wall;
      wheel.rings[0]!.size = round.across;
      round.guest.wall.tick(now);
    }
    for (const [k, wall] of this.#walls) {
      const { wheel } = wall;
      wheel.rings[0]!.size = round.across;
      wall.tick(now);
      if (k === center && isOpen) continue;
      // Whoever comes back to a word finds its games from the first one on.
      if (isOpen && Math.abs(round.turnOf(k)) * round.look.r <= this.#play.wide) continue;
      if (wheel.at !== 0) wheel.put(0);
      if (this.#walls.size > KEPT) this.#walls.delete(k);
    }
  }

  /** Games that somebody rolled far away come back a short way. */
  comesBack(now: number): void {
    const { swap, center } = this.#round;
    const wheel = this.#walls.get(center)?.wheel;
    if (!wheel) return;
    if (wheel.isRunning) wheel.fly(Math.round(wheel.at), now);
    if (Math.abs(wheel.at) < 5) return;
    const by = Math.round(wheel.at) - Math.sign(wheel.at) * 3;
    Object.assign(swap, { k: center, by, t: 0 });
    wheel.put(wheel.at - by);
  }
}
