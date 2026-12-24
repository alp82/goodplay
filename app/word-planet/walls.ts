import { clamp } from "./play.ts";
import type { Play } from "./play.ts";
import type { Round } from "./round.ts";
import { plain, Wheel } from "./wheel.ts";

/** A word with fewer games has a wall that ends. */
const MANY = 34;
/** So many walls are remembered with how far they were rolled. */
const KEPT = 24;

/** The games of one word as a wall that rolls to both sides, for as long as there are any. */
export class Wall {
  readonly wheel: Wheel;
  readonly #play: Play;
  readonly #word: number;
  constructor(play: Play, word: number) {
    [this.#play, this.#word] = [play, word];
    this.wheel = new Wheel(0, [plain(1)], { calm: play.calm });
  }
  /** The best ones are there at once, and all others come when somebody looks at it. */
  get games(): number[] {
    const { book } = this.#play;
    return book.wall(this.#word) ?? book.best(this.#word);
  }
  /** How far one can roll it, in columns to each side. */
  get reach(): number {
    const count = this.#play.book.count(this.#word);
    if (count >= MANY) return Infinity;
    const rows = count <= 3 ? 1 : count <= 8 ? 2 : 3;
    return Math.floor(Math.ceil(count / rows) / 2);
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
  constructor(play: Play, round: Round) {
    [this.#play, this.#round] = [play, round];
    round.rolled = (k) => this.#walls.get(k) ?? null;
  }
  of(k: number): Wall {
    let wall = this.#walls.get(k);
    if (!wall) this.#walls.set(k, (wall = new Wall(this.#play, this.#round.words[k]!.at)));
    return wall;
  }
  get center(): Wall {
    return this.of(this.#round.center);
  }

  /** `brings` says whether the word in the middle and those beside it are going to be looked at. `isOpen`: somebody stands before a wall. */
  tick(now: number, since: number, { brings, isOpen }: { brings: number[]; isOpen: boolean }): void {
    const round = this.#round;
    const { swap, center } = round;
    if (swap.t < 1) swap.t = this.#play.calm ? 1 : Math.min(1, swap.t + since / 320);
    for (const away of brings) void this.of(round.wrap(center + away)).games;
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
