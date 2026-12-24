import type { Round } from "./round.ts";

/** So many words on each side have their best game here before somebody comes nearer, and so many all games of their tower. */
const [BEST, TOWERS] = [44, 5];
/** So many words the wheel turns before the next ones are asked for. */
const STEP = 4;

/** The covers that somebody will see next: those that rise out of the ground on the way to the columns, and those around the word in the middle, the closest first. */
export class Ahead {
  #center: number | null = null;

  /** It hasn't looked yet. */
  get isNew(): boolean {
    return this.#center === null;
  }

  look(round: Round): void {
    const { center, play } = round;
    if (this.#center !== null && Math.abs(round.near(center - this.#center)) < STEP) return;
    this.#center = center;
    const around = Array.from({ length: BEST * 2 + 1 }, (_, k) => round.games(round.wrap(center + (k % 2 === 0 ? k / 2 : -(k + 1) / 2))));
    const rising = round.face.flatMap(({ k, nth, isLate }) => (isLate ? round.games(k).slice(nth, nth + 1) : []));
    play.glass.covers.ahead = [...new Set([...rising, ...around.flatMap((games) => games.slice(0, 1)), ...around.slice(0, TOWERS * 2 + 1).flat()])];
  }
}
