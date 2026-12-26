import { LIST } from "../../core/word-planet/address.ts";
import { rowsOf } from "./hall.ts";
import { Loop } from "./loop.ts";
import { clamp, type Play } from "./play.ts";
import type { Round } from "./round.ts";
import { MANY } from "./sizes.ts";
import { Wheel } from "./wheel.ts";

/** So many of a word's games are the first thing that one sees of its wall. */
const SEEN = 18;
/** So many columns of a small world can be seen. */
const ON_BALL = 7;
/** So many walls are remembered with how far they were rolled. */
const KEPT = 24;

/** The games of one word, or those that some have in common, as a wall that goes round to both sides. When all of them are in sight it lies still. */
export class Wall {
  readonly wheel: Wheel;
  readonly loop = new Loop();
  /** How the same games lie on a small world. On a phone only that has columns. */
  readonly ball: Loop;
  /** On a wall that lies still the keys go from column to column, and this is where they are. */
  meant = 0;
  readonly #play: Play;
  readonly #round: Round;
  readonly #words: number[];
  /** So many rows more than three it may have. */
  readonly #most: number;
  /** When its games came, so that they don't pop up. */
  #since: number;
  constructor(round: Round, words: number[], most = 3) {
    [this.#play, this.#round, this.#words, this.#most] = [round.play, round, words, most];
    this.ball = this.#play.isPhone ? new Loop() : this.loop;
    this.wheel = new Wheel(0, [this.loop], { calm: round.play.calm });
    this.#since = words.length === 1 ? 0 : Infinity;
    this.lays();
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
  /** Few games stand together on a moon. */
  get isFew(): boolean {
    return (this.count ?? MANY) < MANY;
  }
  /** For the window that is there. Until all games of a word have come their number says how long a round is, and plates hang in their places. */
  lays(): this {
    const { loop, ball, wheel } = this;
    const [round, games] = [this.#round, this.#play.book.wall(this.#words, false)?.length ?? Math.min(this.count ?? 0, LIST)];
    loop.lays(round.hall(games, this.#most));
    if (ball !== loop) ball.lays({ games, rows: rowsOf(round, games), shows: ON_BALL });
    // Whoever comes back to fewer games finds them in the middle.
    if (games > 0 && loop.isStill && Math.abs(wheel.at) >= 0.35) wheel.put(0);
    return this;
  }
  /** How far from the middle of the window the column is that the keys are on. Whoever has come back from a game may find the wall between two of them. */
  get aside(): number {
    const { loop, meant, wheel: { at } } = this;
    return loop.isStill ? meant - loop.middle : loop.from(Math.round(at), at);
  }
  /** One press of a key to the side. */
  steps(by: 1 | -1, now: number): void {
    const { loop, wheel } = this;
    if (!loop.isStill) return wheel.notch(0, by, now);
    const many = this.#play.isPhone ? 3 : loop.many;
    this.meant += by - Math.ceil((this.meant + by) / many - 0.5) * many;
  }
  /** Turns it at once by so many columns, and the gap between two rounds counts as well. Says how many those were: none on a wall that lies still. */
  rolls(by: number): number {
    const { loop, wheel } = this;
    if (loop.isStill) return 0;
    wheel.put(loop.back(loop.of(wheel.at) + by));
    return by;
  }
  /** How far its games have faded in, from 0 to 1. */
  shown(now: number): number {
    if (this.#since === Infinity && this.games.length > 0) this.#since = now;
    return clamp((now - this.#since) / 220, 0, 1);
  }
  tick(now: number): void {
    const { wheel } = this.lays();
    wheel.tick(now);
    if (!wheel.isRunning && wheel.held < 0) this.counts();
  }
  /** Its place in the round, and not how often it went round. */
  counts(): void {
    const { wheel, loop } = this;
    if (loop.games > 0 && loop.near(wheel.at) !== wheel.at) wheel.skip(Math.round(loop.near(wheel.at) - wheel.at));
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
    if (!wall) this.#walls.set(k, (wall = new Wall(this.#round, [this.#round.words[k]!.at])));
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
      wall.meant = 0;
      if (this.#walls.size > KEPT) this.#walls.delete(k);
    }
  }

  /** Games that somebody rolled far away come back a short way. */
  comesBack(now: number): void {
    const { swap, center } = this.#round;
    const wall = this.#walls.get(center);
    if (!wall) return;
    const { wheel } = wall;
    wall.counts();
    if (wheel.isRunning) wheel.fly(Math.round(wheel.at), now);
    if (Math.abs(wheel.at) < 5) return;
    const by = Math.round(wheel.at) - Math.sign(wheel.at) * 3;
    Object.assign(swap, { k: center, by, t: 0 });
    wheel.put(wheel.at - by);
  }
}
