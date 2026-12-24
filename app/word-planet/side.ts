import type { Laid } from "./columns.ts";
import { drawSideCovers } from "./draw-side-covers.ts";
import { SideWords } from "./draw-side-words.ts";
import { COLUMNS, OPEN, WALL } from "./groups.ts";
import { type Look, orbit, seat, through, TO_WHEELS } from "./look.ts";
import type { Room } from "./opening.ts";
import { clamp, type Point, smooth } from "./play.ts";
import { Round, type Spot, type Under } from "./round.ts";
import { DOWN, laySide } from "./side-lands.ts";

/** One row of words, in pixels of a window that is 390 wide, and how wide a cover is there. */
export const [ROW, SMALL] = [90, 60];
/** From the columns: how wide a cover is, and how far one is from the next outwards. */
export const [ON_EDGE, ACROSS] = [47, 51.5];
/** The page's head, and how much room moons take below it. */
export const [HEAD, SHELF] = [76, 104];
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * The same planet on a phone, seen at its right side: there the edge runs from the top to the bottom, so words lie one below the other like the rows of a date picker, and the covers of each stand to the right of it.
 * The names of groups stand at the left. Before the wall the planet goes down below the window, and the covers fill it.
 * Everything here is upright: along the edge things only move, they don't turn with it.
 */
export class Side extends Round {
  override readonly hasWheels = false;
  override readonly wideColumns = 1;
  override readonly outer = 0.5;
  readonly text = new SideWords(this);
  /** The best known word of each group. */
  firsts: number[] = [];
  /** 1 when the wall of a moon stands behind the ground, from whichever level somebody opened it. */
  walled = 0;

  protected override laid(): Laid {
    const { firsts, ...laid } = laySide(this);
    this.firsts = firsts;
    return laid;
  }
  override get scale(): number {
    return this.play.wide / 390;
  }
  override get isLow(): boolean {
    return false;
  }
  override get high(): number {
    return 1;
  }
  override get inSight(): number {
    return this.play.tall;
  }
  /** Below the page's head, and below the moons when there are any. */
  get ceil(): number {
    return HEAD + this.crown * SHELF;
  }
  /** Where the row in the middle is. */
  get middleY(): number {
    return mix(this.ceil, this.play.tall - 66, 0.5);
  }
  /** How wide a cover of the wall is, and how far one row is from the next. */
  override get wallTile(): number {
    return (this.play.wide - 36 * this.scale) / 3;
  }
  get wallDown(): number {
    return this.wallTile / 0.75 + this.wallTile * 0.055;
  }
  /** Where the middle row of the wall is. */
  get wallY(): number {
    return this.ceil + 18 * this.scale + 1.5 * this.wallDown;
  }

  override at(z: number): Look {
    this.lay();
    const { n, scale: s, middleY: mid, play: { wide, tall } } = this;
    const whole = orbit(this, this.crown);
    const way = (...steps: number[]) => through(steps, z);
    const r = Math.exp(way(...[whole.r, 1850 * s, 2100 * s, 2100 * s, 2100 * s].map(Math.log)));
    const edge = { x: way(wide / 2 + whole.r, 230 * s, 182 * s, 175 * s, wide / 2), y: way(whole.top + whole.r, mid, mid, mid, tall - 112 * s) };
    const right = Math.PI / 2;
    const long = Math.exp(way(...[2 * Math.PI * whole.r, this.span * s, n * ROW * s, n * ROW * s, n * ROW * s].map(Math.log)));
    return {
      z, ...seat(edge, r, way(right, right, right, right, 0.2)), s, long: z < COLUMNS ? Math.max(long, 2 * Math.PI * r) : long,
      row: smooth(...TO_WHEELS.word, this.partOfWay(z)), word: { deep: 12 * s, size: 21 * s }, lands: [0, 0], areas: [0, 0],
    };
  }
  private partOfWay(z: number): number {
    return clamp((z - COLUMNS) / 2, 0, 1);
  }
  /** Three covers high, and before the wall as far as the window. */
  override room(): Room {
    const { look, scale: s, play: { wide, tall } } = this;
    const [opened, full] = [smooth(OPEN - 1, OPEN, look.z), smooth(OPEN, WALL, look.z)];
    // Three rows of the wall stand between the head and the ground.
    const tile = mix((wide - 197 * s) / 2, this.wallTile, full) * (1 + 0.03 * this.give);
    const three = 1.5 * (tile / 0.75) + 12 * s;
    return { opened, full, tile, half: three + Math.max(0, tall * 0.66 - three) * full, gap: 0.2 };
  }

  // --- Where things are.
  override get across(): number {
    return Math.max(1, this.tower.tile / 0.75 + this.tower.tile * 0.055);
  }
  override isOnOpen(at: Point): boolean {
    return this.tower.opened > 0.5 && !this.isGround(at) && Math.abs(at.y - this.middleY) < this.tower.half + 8;
  }
  isGround(at: Point): boolean {
    return this.polar(at).under > -4;
  }
  /** Out of the wall a word comes back to the middle, not to where the edge lay there. */
  override get front(): Point {
    return this.look.z < COLUMNS ? this.edge : { x: this.edge.x, y: this.middleY };
  }
  override aim(point: Point): number {
    return (point.y - this.front.y) * (1 - this.tower.full);
  }
  override ringAt(): 0 {
    return 0;
  }
  override rowsOf(): number {
    return 3;
  }
  /** Where a cover of the wall stands: its place in the row, and the row. */
  override spotOf(j: number, row: number): Spot {
    const { scale: s } = this;
    return { x: 12 * s + (j + 0.5) * (this.tower.tile + 6 * s), y: this.wallY + row * this.across, turn: 0 };
  }
  override first({ from }: { from: number }): number {
    return this.firsts[this.landAt[from]!]!;
  }
  /** Here a group is longer than the window, so a press means the very place. */
  override meantIn(...[block, at]: Parameters<Round["meantIn"]>): number {
    return at ? this.placeAt(at) : super.meantIn(block, at);
  }
  /** Which place of the round is at that height, on the rows. */
  byHeight(y: number): number {
    const { r, y: middle } = this.look;
    return this.placeBy(Math.asin(clamp((y - middle) / r, -1, 1)));
  }

  // --- Drawing.
  readonly #spot: Spot = { x: 0, y: 0, turn: 0 };
  /** So far out from the edge, at that angle. On the whole planet things turn with its edge, and as rows hardly. */
  out(turn: number, high: number): Spot {
    const { x, y, r, front } = this.look;
    const own = turn * (1 - 0.8 * smooth(0, 0.85, this.u));
    const spot = this.#spot;
    spot.x = x + Math.sin(turn + front) * r + Math.cos(own) * high;
    spot.y = y - Math.cos(turn + front) * r + Math.sin(own) * high;
    spot.turn = own;
    return spot;
  }
  /** How much of something is there: under the page's head nothing is. */
  air(y: number, more = 0): number {
    return 1 - Math.max(smooth(0.25, 0.8, this.u), this.walled) * (1 - smooth(this.ceil - 24 + more, this.ceil + 14 + more, y));
  }
  override drawCovers(_now: number, _since: number, alpha = 1): void {
    drawSideCovers(this, alpha);
  }
  override drawNames(_since: number, alpha = 1): void {
    this.text.draw(alpha);
  }
  override wordSpot(k: number): Spot & { size: number } {
    return this.text.spotOf(k);
  }

  override under(at: Point): Under {
    const { z } = this.look;
    if (z < 1.45) return super.under(at);
    const title = this.text.titleAt(at);
    if (title >= 0) return { what: "land", land: title };
    if (!this.isGround(at)) return null;
    const isWall = this.tower.full > 0.5;
    const k = this.text.wordAt(at, isWall ? 22 : 34);
    if (k >= 0) return { what: "word", k };
    if (isWall) return null;
    return z < 4.3 ? { what: "land", land: this.landUnder(this.polar(at).turn) } : { what: "word", k: this.byTurn(at) };
  }
}
export { DOWN };
