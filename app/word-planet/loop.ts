import { MANY } from "./sizes.ts";
import type { Ring } from "./wheel.ts";

/** So far a wall that lies still gives under a hand, in columns, and how much of one it has free at its sides. */
const [GIVES, FREE] = [0.35, 0.5];
/** How much wider the gap is where a round ends and begins, in columns. */
const APART = 0.3;
/** Columns count from the middle outwards: 0, 1, -1, 2, -2 … */
const orderOf = (column: number): number => (column <= 0 ? -2 * column : 2 * column - 1);
/** Which game of a column hangs in this one of three rows, from below, when the best one hangs in the middle. */
const MIDDLE = [2, 0, 1] as const;

/** What it takes to lay out a wall, in its own columns: how many games it has and how many stand in one, how many of them the window shows, and how many fit into it with some air. */
export interface Hall {
  games: number;
  rows: number;
  above?: number;
  /** A phone has always three beside each other, however few a moon shows. */
  each?: number;
  shows: number;
  room?: number;
  /** Where the middle of the free sky is, from where one begins. */
  middle?: number;
}

/**
 * The columns of a wall as a round: after the last game the first one comes again, behind a wider gap with a line of light. On a phone they are rows.
 * One round is always longer than the window, so no game is ever in sight twice. When all of them fit into it, the wall lies still in the middle and only gives a little.
 *
 *   loop.lays({ games, rows, shows, … })   for so many games, in every picture
 *   loop.near(c, at)                       the same column, on the round where it is closest. With `at` left out its own number, from the middle outwards
 *   loop.from(c, at)                       how far it is from there, with the gaps between them
 *   loop.has(c, at)                        whether it is the one that hangs in the window, and not the same one a round further
 */
export class Loop implements Ring {
  size = 1;
  games = 0;
  rows = 3;
  /** So many rows more hang above those. */
  above = 0;
  /** How many columns are one round. */
  many = 1;
  gap = 0;
  isStill = true;
  /** How far the middle of a wall that lies still is from its first column. */
  middle = 0;

  lays({ games, rows, above = 0, each = rows + above, shows, room = shows - FREE, middle = 0 }: Hall): void {
    const many = Math.max(1, Math.ceil(games / each));
    Object.assign(this, { games, rows, above, many, isStill: many <= room, gap: Math.max(APART, shows + 1 - many), middle: 0 });
    if (this.isStill) [this.gap, this.middle] = [0, (many % 2 === 0 ? 0.5 : 0) - middle];
  }
  /** The last column before a round ends. */
  get #last(): number {
    return this.many >> 1;
  }
  /** Along the rim, where the gaps count as well. */
  #along(at: number): number {
    const own = at - this.#last;
    const rounds = Math.floor(own / this.many);
    return at + this.gap * (rounds + Math.min(1, own - rounds * this.many));
  }
  of(at: number): number {
    return this.isStill ? (at * GIVES) / Math.max(0.001, GIVES - Math.abs(at)) : this.#along(at);
  }
  back(unit: number): number {
    if (this.isStill) return (unit * GIVES) / (GIVES + Math.abs(unit));
    const { many, gap } = this;
    const own = unit - this.#last;
    const rounds = Math.floor(own / (many + gap));
    const rest = own - rounds * (many + gap);
    return this.#last + rounds * many + (rest < 1 + gap ? rest / (1 + gap) : rest - gap);
  }
  has(column: number, at: number): boolean {
    return this.near(column, this.isStill ? 0 : at) === column;
  }
  near(column: number, at = 0): number {
    return column - Math.ceil(this.from(column, at) / (this.many + this.gap) - 0.5) * this.many;
  }
  from(column: number, at: number): number {
    return this.#along(column) - this.#along(at);
  }
  /** Where the closest gap has its middle, or null when there is none. */
  seam(at: number): number | null {
    const long = this.many + this.gap;
    const own = this.#along(this.#last) + (1 + this.gap) / 2 - this.#along(at);
    return this.isStill ? null : own - Math.round(own / long) * long;
  }

  /** Which game hangs in a column, in a row that counts from below, or in the order of a moon. Null behind the last one. */
  nth(column: number, row: number, isMoon = false): number | null {
    const index = this.#nth(column, row, isMoon);
    return index < this.games ? index : null;
  }
  /** The same on a small world, where rows count from the middle one down. Above and below its wall it has the games of its other side. */
  onBall(column: number, row: number): { game: number | null; line: number } {
    const { rows, above, many, games } = this;
    const line = rows - 1 - row - (rows >> 1);
    if (line >= 0 && line < rows + above) return { game: this.nth(column, line, true), line };
    return { game: games < MANY ? null : this.nth(column + (many >> 1), (line + 2 * rows) % rows, true), line: -1 };
  }
  #nth(column: number, row: number, isMoon: boolean): number {
    const { rows, above, many } = this;
    const own = this.near(column);
    const order = orderOf(own);
    if (row >= rows) return rows * many + order * (above || 2) + row - rows;
    // Next to the middle of a word the upper two come first as well: they move over from the narrow tower without crossing another one.
    if (rows === 3 && (isMoon || own === 1)) return order * rows + MIDDLE[row]!;
    return order * rows + (isMoon ? rows - 1 - row : row);
  }
}
