import { clamp, type Point, smooth } from "../play.ts";
import { HEAD } from "../sizes.ts";
import type { Moon } from "./moon.ts";
import type { Moons } from "./moons.ts";
import { standing } from "./names.ts";
import { reachOf } from "./shape.ts";

/** One moon, or several that are one: how much room it needs, and where it is going to be. */
interface Seat {
  list: Moon[];
  size: number;
  half: number;
  high: number;
  at: Point;
  isHeld: boolean;
}
/** How often everybody makes a little room for everybody else. */
const ROUNDS = 16;

/** Where moons want to be: apart from each other, in a line below the page's head, and out of the way of the planet and of an open tower. */
export class Seats {
  readonly #moons: Moons;
  constructor(moons: Moons) {
    this.#moons = moons;
  }
  /** Below the page's head. */
  get #head(): number {
    return this.#moons.round.isLow ? 122 : 94;
  }
  #all(): Seat[] {
    const { merge, here, play, round: { look: { s } } } = this.#moons;
    const held = merge.held?.body?.own ?? merge.held?.group?.list[0]!.own ?? null;
    // Of those that are one the first one speaks for all.
    return here.filter((moon) => here.find((one) => one === moon || moon.with.has(one)) === moon).map((moon) => {
      const group = merge.body(moon)?.group ?? null;
      const size = this.#moons.sizeOf(moon);
      const { x, y } = group ? reachOf(merge, group) : { x: size, y: size };
      const list = [moon, ...moon.with];
      // On a phone the names of several stand beside them, and that of a single one above it, where it may be wider.
      const half = !play.isPhone ? x : group ? x + 62 * s : Math.max(x, standing(play, this.#moons, moon.word.text).w / 2);
      return { list, size, half, high: y, at: { ...moon.wish }, isHeld: held !== null && list.includes(held) };
    });
  }

  place(): void {
    const { play, round: { look }, parked, merge } = this.#moons;
    const seats = this.#all();
    /** 1 while one sees the whole planet from outside, and they stand beside it. */
    const orbit = play.isPhone ? 0 : 1 - smooth(0.5, 1.7, look.z);
    const spare = (play.isPhone ? 0.24 : seats.length > 3 ? 0.4 : 0.78) * (seats[0]?.size ?? 0);
    for (let round = 0; round < ROUNDS; round += 1) {
      for (const [k, a] of seats.entries()) {
        if (!a.isHeld) a.at.y += (this.#line(a.high, orbit) - a.at.y) * 0.22 * (1 - orbit * 0.8);
        for (const b of seats.slice(k + 1)) if (!a.isHeld && !b.isHeld) yieldTo(a, b, spare);
      }
      for (const seat of seats) if (!seat.isHeld) this.#keeps(seat, orbit);
    }
    if (parked > 0) this.#parks(seats, parked);
    for (const { list, size, at } of seats) for (const moon of list) {
      // Whoever stands aside for something comes back to its place.
      if (orbit < 0.02 && parked === 0) moon.wish = { ...at };
      merge.rest(moon, at, size);
    }
  }
  #line(high: number, orbit: number): number {
    const { play, round: { look: { s } } } = this.#moons;
    return (play.isPhone ? HEAD + 32 * s + high : this.#head + 44 * s + high) * (1 - orbit) + orbit * play.tall * 0.47;
  }
  /** Beside the planet, and inside the window. */
  #keeps({ at, half, high }: Seat, orbit: number): void {
    const { play: { wide, tall, isPhone }, round: { look: { x, y, r, s } } } = this.#moons;
    if (orbit > 0) {
      const [dx, dy, wants] = [at.x - x || 0.1, at.y - y, r + half + 58 * s];
      if (Math.hypot(dx, dy) < wants) at.x += Math.sign(dx) * (Math.sqrt(Math.max(0, wants ** 2 - dy ** 2)) - Math.abs(dx)) * orbit;
    }
    at.x = clamp(at.x, half + 8, Math.max(half + 8, wide - half - 8));
    at.y = clamp(at.y, (isPhone ? HEAD + 14 * s : this.#head + 36 * s) + high, tall - high - 30);
  }
  /** While one looks at a word they wait in the corners. */
  #parks(seats: Seat[], parked: number): void {
    const { play: { wide }, round: { look: { s } } } = this.#moons;
    for (const way of [-1, 1]) {
      let far = 46 * s;
      const own = seats.filter(({ at, list }) => (at.x < wide / 2 ? -1 : 1) === way && !list.some((moon) => this.#moons.falls(moon)));
      for (const { at, half, high, isHeld } of own.toSorted((a, b) => way * (b.at.x - a.at.x))) {
        if (!isHeld) {
          at.x += (wide / 2 + way * (wide / 2 - far - half) - at.x) * parked;
          at.y += (this.#head + 40 * s + high - at.y) * parked;
        }
        far += 2 * half + 30 * s;
      }
    }
  }
}

/** They go out of each other's way along the horizon. */
function yieldTo(a: Seat, b: Seat, spare: number): void {
  const [dx, dy] = [b.at.x - a.at.x || 0.01, b.at.y - a.at.y];
  const far = Math.hypot(dx, dy) || 1;
  const wants = a.half + b.half + spare;
  if (far >= wants) return;
  const by = ((wants - far) / far) * 0.5;
  const [px, py] = [((Math.sign(dx) * far * 2 + dx) / 3) * by, dy * 0.4 * by];
  [a.at.x, a.at.y, b.at.x, b.at.y] = [a.at.x - px, a.at.y - py, b.at.x + px, b.at.y + py];
}
