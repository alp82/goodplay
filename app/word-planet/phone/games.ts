import type { Ball } from "../look.ts";
import { type Hall, Loop } from "../loop.ts";
import { clamp, smooth } from "../play.ts";
import type { Spot } from "../places.ts";
import { loopOf } from "../hall.ts";
import type { Side } from "../side.ts";
import type { Fit, Frame } from "./frame.ts";
import { type One, wedgeAt } from "./one.ts";
import { type Rows, rowsFor } from "./order.ts";
import type { Wall } from "../walls.ts";
import { keyOf, nearest, on, type Place, polar, RIGHT, type Spoke, type Step } from "./place.ts";

/** How large it is, and which side of it one stands before: its edge has gone down to so far above the line. */
const [R, FRONT, FOOT] = [2100, 0.2, 104];
/** Air at both sides of the covers, and room for the marks. */
const [AIR, MARKS] = [12, 38];
/** How wide its word may be. The die lies beside it, and beside games that give something away an eye as well. */
const [WORD, BESIDE_EYE] = [232, 186];
/** So much of the way the next words are nowhere. Then each has the whole window for itself, one beside the other. */
const APART = 0.9;

/** All games of a word, which go round, and the word large on the ground below them. */
export class Games implements Step {
  at = 0;
  readonly #side: Side;
  readonly #frame: Frame;
  readonly #one: One;
  constructor(side: Side, frame: Frame, one: One) {
    [this.#side, this.#frame, this.#one] = [side, frame, one];
  }
  ball(): Ball {
    const { s, wide, high, ceil } = this.#frame;
    const r = R * s;
    return { x: wide / 2 - Math.sin(FRONT) * r, y: ceil + high - (FOOT - 4) * s + Math.cos(FRONT) * r, r, front: FRONT };
  }
  get tile(): number {
    const { s, wide } = this.#frame;
    return (wide - (2 * AIR + MARKS) * s) / 3;
  }
  /** How far one row is from the next. */
  get down(): number {
    return this.tile / 0.75 + 6 * this.#frame.s;
  }
  /** Where a cover stands: its column, and its row from the one that one begins at, which is the second one in the window. */
  spotOf(column: number, row: number): Spot {
    const { s, ceil } = this.#frame;
    return { x: AIR * s + (column + 0.5) * (this.tile + 6 * s), y: ceil + AIR * s + this.tile / 1.5 + (row + 1) * this.down, turn: 0 };
  }
  rowsOf(k: number): Rows {
    return this.rowsFor(loopOf(this.#side, k));
  }
  rowsFor({ games }: Loop): Rows {
    return rowsFor(this.#one.rows, games);
  }
  /** How a wall lies here: its rows are what goes round. They go on behind the page's head and behind the ground, and between those is the middle of the sky. */
  hall(games: number): Hall {
    const { frame: { s, high }, tile, down } = { frame: this.#frame, tile: this.tile, down: this.down };
    const free = high - (FOOT - 4) * s;
    return { games, rows: 1, each: 3, shows: (high + 1.27 * tile) / down - 1, room: free / down, middle: (free / 2 - AIR * s - tile / 1.5) / down - 1 };
  }
  /** Which games are in sight when a wall is rolled so far, by their number. */
  inSight(loop: Loop, roll: number): number[] {
    const order = this.rowsFor(loop);
    const rows = Array.from({ length: Math.ceil(this.#frame.high / this.down) + 2 }, (_, at) => Math.round(roll) - 2 + at).filter((row) => loop.has(row, roll));
    return rows.flatMap((row) => [0, 1, 2].map((column) => order.gameAt(loop.near(row), column))).filter((game) => game < loop.games);
  }
  /** Where one of them hangs then, `by` how far the wall is there. A row that isn't full stands in the middle. */
  hangs(loop: Loop, game: number, roll: number, by = 1): { column: number; row: number } {
    const order = this.rowsFor(loop);
    const { row, column } = order.placeOf(game);
    const more = [0, 1, 2].filter((one) => order.gameAt(row, one) >= loop.games).length;
    return { column: column + (more / 2) * by, row: loop.from(loop.near(row, loop.isStill ? 0 : roll), roll * by) - loop.middle * by };
  }
  /** Between the last row and the first one, or null when that is nowhere here. */
  seam(loop: Loop, roll: number): Spot | null {
    const at = loop.seam(roll);
    return at === null || Math.abs(at) > loop.many ? null : { ...this.spotOf(1, at), turn: Math.PI / 2 };
  }
  /** The game that the keys are on, in one of three rows from above. */
  keyed({ loop, wheel, meant }: Wall, row: number): Spot {
    const { many, isStill } = loop;
    const at = isStill ? clamp(row - 1, -((many - 1) >> 1), many >> 1) : loop.near(Math.round(wheel.at) + row - 1);
    const order = this.rowsFor(loop);
    const last = [2, 1, 0].find((one) => order.gameAt(at, one) < loop.games) ?? 0;
    const own = this.hangs(loop, order.gameAt(at, clamp(meant + 1, 0, last)), wheel.at);
    return this.spotOf(own.column, own.row);
  }
  /** Under the page's head nothing is. Moons there need more room, because one sees past them. */
  air(y: number): number {
    const { s, ceil } = this.#frame;
    const more = 62 * this.#side.crown * s;
    return smooth(ceil + more - 44 * s, ceil + more - 4 * s, y + this.tile * 0.6);
  }

  /** Only once it fills the window, the walls of other words stand beside it. */
  #isBeside(k: number): boolean {
    return this.#side.tower.full >= APART && Math.abs(this.#away(k)) < 1.7;
  }
  isHere(k: number): boolean {
    return k === this.#side.wordAt(Math.round(this.at)) && Math.abs(this.#away(k)) <= 0.5;
  }
  /** How far a word is from the middle. Whoever comes nearer to one has it there from the first moment on. */
  #away(k: number): number {
    return Math.abs(this.at - this.#side.wheel.at) < 1e-6 ? this.#side.awayOf(k) : nearest(k - this.at, this.#side.n);
  }
  /** How far the wall of a word is from its place, along the ground. */
  aside(k: number): { x: number; y: number } {
    const away = this.#isBeside(k) || this.isHere(k) ? this.#away(k) : 0;
    const along = away * this.#side.pitch + this.#side.tower.aside(away);
    return { x: Math.cos(FRONT) * along, y: Math.sin(FRONT) * along };
  }
  /** The words whose games are in sight: one, and while the wheel turns before a wall those beside it. */
  words(): number[] {
    const here = Math.round(this.at);
    return [here - 1, here, here + 1].map((place) => this.#side.wordAt(place)).filter((k) => this.isHere(k) || this.#isBeside(k));
  }
  covers(): number[] {
    return this.words().flatMap((k) => {
      const roll = this.#side.rolled(k)?.wheel.at ?? 0;
      return this.inSight(loopOf(this.#side, k), roll).map((game) => keyOf(k, game));
    });
  }
  cover(k: number, j: number): Place {
    if (!this.isHere(k) && !this.#isBeside(k)) return { ...this.#one.cover(k, j), seen: 0 };
    const roll = this.#side.rolled(k)?.wheel.at ?? 0;
    const { row, column } = this.hangs(loopOf(this.#side, k), j, roll, this.#side.tower.full);
    const { x, y } = this.spotOf(column, row);
    const { x: ax, y: ay } = this.aside(k);
    return { x: x + ax, y: y + ay, size: this.tile * (1 + 0.03 * this.#side.give), turn: 0, seen: this.air(y), light: 1 };
  }

  /** How large a word stands on the ground, and where. */
  foot(text: string, isSecret: boolean): Fit & { x: number; y: number } {
    const { s, ceil, high } = this.#frame;
    const fit = this.#frame.fit(text, (isSecret ? BESIDE_EYE : WORD) * s, { most: 34 * s, least: 24 * s });
    return { ...fit, x: 20 * s, y: ceil + high - (fit.stack === 1 ? 38 : 36) * s };
  }
  word(k: number): Place {
    if (!this.isHere(k) && !this.#isBeside(k)) return this.#swung(k);
    const { words, play } = this.#side;
    const { x, y, size, stack } = this.foot(words[k]!.text, play.secrets.ofWord(words[k]!) !== 0);
    const { x: ax, y: ay } = this.aside(k);
    return { x: x + ax, y: y + ay, size, stack, turn: 0, seen: 1 };
  }
  /** The wheel turns until its edge is below, and all other words go along on their spokes. */
  #swung(k: number): Place {
    const own = this.#one.word(k);
    const ball = this.ball();
    const { a, h } = polar(this.#one.ball(), own);
    return { ...own, ...on(ball, a, h), turn: a + ball.front - RIGHT, seen: 0 };
  }
  names(): number[] {
    return [];
  }
  name(g: number): Place {
    const { s, ceil } = this.#frame;
    return { x: 18 * s, y: ceil - 40 * s, size: this.#frame.fitName(this.#frame.land(g).name, 180 * s, 17 * s), turn: 0, seen: 0 };
  }
  wedge(i: number): number {
    return wedgeAt(i, this.#frame.areaOf[this.#frame.g(this.#side.center)]!);
  }
  spokes(): number[] {
    return [];
  }
  spoke(): Spoke {
    return { a: 0, from: 0, to: 0, seen: 0 };
  }
}
