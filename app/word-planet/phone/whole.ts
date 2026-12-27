import { landOn } from "../columns.ts";
import { type Ball, aroundOf, asideOf, orbit } from "../look.ts";
import { LOOK } from "../groups.ts";
import { clamp, mix, type Point, smooth } from "../play.ts";
import type { Side } from "../side.ts";
import type { Frame } from "./frame.ts";
import { below, hidden, keyOf, nearest, on, type Place, polar, RIGHT, type Spoke, type Step } from "./place.ts";

/** So far beside the middle of the window it stands, and so large it is against one that nothing stands beside: the marks at the right need their room. */
const [ASIDE, PART] = [16, 0.86];
/** So much of its size has no covers in its middle, for the name of a group. */
const MIDDLE = 0.74;
/** So far below the middle that name stands while the sign for coming nearer is above it. */
const BELOW = 11;
/** How large the names of areas are around it, and how far out they stand. For a planet of the full size. */
const [AREA, OUT] = [38, 34];

/** The whole planet. */
export class Whole implements Step {
  at = 0;
  readonly #side: Side;
  readonly #frame: Frame;
  /** Where covers lie on it, and those of each group that can be seen. */
  #face = new Map<number, Place & { x: number; down: number }>();
  #keys: number[] = [];
  #seen: { k: number; j: number }[][] = [];
  #laid: unknown = null;
  readonly #isBelow: boolean[] = [];
  /** The group that is named in its middle. */
  hub = 0;
  /** From 0 to 1: how much there is to read beside a thumb, and how much the planet makes room for that. */
  asides = 0;
  leans = 0;
  /** Whether the names of areas may still turn over. */
  isStill = true;
  /** The area that comes to the front. Its name reads down there, as those beside the marks do. */
  comes: number | null = null;

  constructor(side: Side, frame: Frame) {
    [this.#side, this.#frame] = [side, frame];
  }
  lay(): void {
    const { face, blocks } = this.#side;
    if (this.#laid === face) return;
    [this.#laid, this.#face, this.#keys, this.#seen] = [face, new Map(), [], blocks.map(() => [])];
    // Where the same one lies there twice, it is the one that is seen.
    for (const { k, nth, x, down, w, isLate } of face.toSorted((a, b) => Number(a.isLate) - Number(b.isLate))) {
      const key = keyOf(k, nth);
      if (this.#face.has(key)) continue;
      this.#face.set(key, { x, down, y: 0, size: w, turn: 0, seen: isLate ? 0 : 1 });
      if (isLate) continue;
      this.#keys.push(key);
      this.#seen[this.#frame.g(k)]!.push({ k, j: nth });
    }
  }
  ball(): Ball {
    const side = this.#side;
    const { s, wide } = this.#frame;
    const { r: all, top } = orbit(side, side.crown);
    const [r, x] = [all * PART, wide / 2 - ASIDE * s];
    const large = r * 1.3;
    return { x: mix(x, 146 * s - large, this.leans), y: top + all, r: mix(r, large, this.leans), front: RIGHT };
  }
  /** Where a place of the round is, as an angle from the front. */
  angle(x: number): number {
    const { span } = this.#side;
    return (nearest(x - this.#side.along(this.at), span) / span) * 2 * Math.PI;
  }
  /** Between two places of the wheel, evenly around the planet. */
  between(from: number, to: number, part: number): number {
    const side = this.#side;
    return side.atAlong(mix(side.along(from), side.along(to), part));
  }
  middleOf(g: number): number {
    const { start, long } = this.#side.blocks[g]!;
    return start + long / 2;
  }
  /** What lies there: a group, or the one that is named in the middle. */
  groupAt(point: Point): number {
    const side = this.#side;
    const ball = this.ball();
    const { a, h } = polar(ball, point);
    if (h < -ball.r * 0.72) return this.hub;
    const x = side.along(this.at) + (a / (2 * Math.PI)) * side.span;
    return Math.max(0, side.blocks.findLastIndex(({ start }) => start <= ((x % side.span) + side.span) % side.span));
  }
  columnAt(point: Point): number {
    const ball = this.ball();
    const { a, h } = polar(ball, point);
    return h > 4 ? -1 : landOn(this.#side, this.#side.along(this.at) + (a / (2 * Math.PI)) * this.#side.span, -h / ball.r);
  }
  /** Where a cover lies on it: along its edge, and how deep and how wide in parts of its size. */
  faceOf(k: number, j: number): { x: number; down: number; size: number; seen: number } | undefined {
    return this.#face.get(keyOf(k, j));
  }

  covers(): number[] {
    return this.#keys;
  }
  /** Those that only come nearer up lie below others that are seen. */
  cover(k: number, j: number): Place {
    const all = this.#seen[this.#frame.g(k)]!;
    const own = this.#onFace(k, j);
    if ((own && own.seen > 0) || all.length === 0) return own ?? hidden(this.ball(), 1);
    const over = all[(k * 7 + j * 3) % all.length]!;
    return below(this.#onFace(over.k, over.j) ?? hidden(this.ball(), 1));
  }
  #onFace(k: number, j: number): Place | null {
    const own = this.#face.get(keyOf(k, j));
    if (!own) return null;
    const [ball, a, d] = [this.ball(), this.angle(own.x), 1 + own.down];
    const light = 0.56 + 0.6 * Math.max(0, Math.cos(a + 2) * d * 0.62 + Math.sqrt(Math.max(0, 1 - d * d)) * 0.78);
    return { ...on(ball, a, own.down * ball.r), size: own.size * ball.r, turn: a, seen: own.seen, light };
  }
  words(): number[] {
    return [];
  }
  word(k: number): Place {
    const ball = this.ball();
    return hidden(on(ball, this.angle(this.middleOf(this.#frame.g(k))), -0.4 * ball.r), 5);
  }
  names(): number[] {
    return [this.hub];
  }
  name(g: number): Place {
    const ball = this.ball();
    if (g !== this.hub) return hidden(on(ball, this.angle(this.middleOf(g)), -0.45 * ball.r), 6);
    const most = 25 * this.#frame.s;
    const { size, stack, w } = this.#frame.fit(this.#frame.land(g).name, ball.r * MIDDLE, { most, least: most });
    return { x: ball.x - w / 2, y: ball.y + BELOW * this.#frame.s * this.#side.play.hints.sign, size, turn: 0, seen: 1, stack, centre: 1 };
  }
  /** Where the name of an area stands, as an angle: in its middle, or beside it where another name needs the room. */
  areaAngle(i: number): number {
    const { areas, play: { glass } } = this.#side;
    const { r } = this.ball();
    const around = aroundOf(r, 0.5 * this.#frame.s);
    const turnOf = (one: number) => this.angle(areas[one]!.start + areas[one]!.long / 2);
    return turnOf(i) + asideOf(i, areas.length, { turnOf, wideOf: (one) => glass.measure(LOOK[areas[one]!.what].name, AREA * around), size: AREA * around, high: r + OUT * around });
  }
  /** The name of an area around it, by its middle. `bend` is how much its line is bent. */
  area(i: number): Place & { bend: number } {
    const ball = this.ball();
    const a = this.areaAngle(i);
    const around = aroundOf(ball.r, 0.5 * this.#frame.s);
    if (this.isStill) this.#isBelow[i] = Math.cos(a + RIGHT) < 0;
    const isBelow = i === this.comes ? a > 0.6 : (this.#isBelow[i] ?? false);
    const h = OUT * around;
    return { ...on(ball, a, h), size: AREA * around, turn: a + RIGHT - (isBelow ? Math.PI : 0), seen: 1, bend: (isBelow ? -1 : 1) / (ball.r + h) };
  }
  wedge(i: number): number {
    return this.angle(this.#side.areas[i]!.start);
  }
  spokes(): number[] {
    return [];
  }
  spoke(): Spoke {
    return { a: 0, from: 0, to: 0, seen: 0 };
  }
}
/** How much of its turn the planet has done on the way to one of its groups, or back. It is done a little before the way is. */
export const turnedAt = (t: number): number => (smooth(0, 0.86, t) + clamp(t / 0.86, 0, 1)) / 2;
