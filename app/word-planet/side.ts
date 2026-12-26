import type { Block, Laid } from "./columns.ts";
import { THERE } from "./levels.ts";
import { between, type Look, STOPS } from "./look.ts";
import type { Hall } from "./loop.ts";
import type { Room } from "./opening.ts";
import { Fan } from "./phone/fan.ts";
import { Frame } from "./phone/frame.ts";
import { Games } from "./phone/games.ts";
import { layWhole } from "./phone/lay.ts";
import { Marks } from "./phone/marks.ts";
import { Near } from "./phone/near.ts";
import { One } from "./phone/one.ts";
import { Picture } from "./phone/picture.ts";
import { polar, RIGHT, type Step } from "./phone/place.ts";
import { Seats } from "./phone/seats.ts";
import { Slide } from "./phone/slide.ts";
import { mixed, plainly, type Units } from "./phone/units.ts";
import { Whole } from "./phone/whole.ts";
import type { Spot } from "./places.ts";
import { clamp, mix, type Play, type Point, smooth } from "./play.ts";
import { Round, type Under } from "./round.ts";
import type { Land } from "./words.ts";

/** How far a thumb goes for the next area of the fan, and for the next word beside an open one and before a wall. */
const [AREA, WORD, FOOT] = [420, 52, 90];

/**
 * The same planet on a phone, as one wheel that only comes nearer. One stands before its right side, so the edge runs from the top to the bottom.
 * It rests at five steps (`phone/`): the whole of it, one area that opens like a fan with all its groups, the words of a group with a spoke for each, one word with its games beside it, and the wall of those.
 * Each step knows a place for each cover and each name, and on the way each goes from its one place to its other one (`phone/picture.ts`). All steps lie on the one wheel of words, each with its own measure.
 */
export class Side extends Round {
  override readonly hasWheels = false;
  frame!: Frame;
  whole!: Whole;
  fan!: Fan;
  group!: Near;
  one!: One;
  wall!: Games;
  /** All of them, from the outside in. */
  steps!: Step[];
  marks!: Marks;
  picture!: Picture;
  slide!: Slide;
  #seats = new Seats(this);
  #units!: Units[];
  /** Between which steps it is, in steps. */
  count = 0;
  #unit: Pick<Units, "of" | "back"> = plainly(this.n);
  #unitFor = -1;
  /** What a place counts more here than on the step itself, so that nothing under a hand moves when the measure does. */
  #more = 0;
  /** 1 when the wall of a moon stands behind the ground, from whichever step somebody opened it. */
  walled = 0;

  constructor(play: Play, start = 0) {
    super(play, start);
    this.#lays();
  }
  /** All steps, for the words that are here. */
  #lays(): void {
    this.frame = new Frame(this);
    this.whole = new Whole(this, this.frame);
    this.fan = new Fan(this, this.frame, this.whole);
    this.group = new Near(this, this.frame);
    this.one = new One(this, this.frame, this.group);
    this.wall = new Games(this, this.frame, this.one);
    this.steps = [this.whole, this.fan, this.group, this.one, this.wall];
    this.slide = new Slide(this, this.frame.areaWords);
    this.marks = new Marks(this.frame);
    this.picture = new Picture(this);
    const words = plainly(this.n);
    this.#units = [{ of: (at) => this.along(at), back: (x) => this.atAlong(x), all: 0 }, this.slide.units, this.group.units, words, words];
  }
  protected override built(): void {
    const { marks } = this;
    this.#lays();
    [this.#seats, this.#unitFor, this.#more] = [new Seats(this), -1, 0];
    this.#unit = plainly(this.n);
    this.marks.goesOn(marks);
  }
  protected override change(): (k: number) => number {
    const goes = super.change();
    this.#measures();
    this.slide.stands(this.wheel.at);
    return goes;
  }
  protected override laid(): Laid {
    return layWhole(this, this.frame.tops);
  }
  override forget(): void {
    super.forget();
    this.frame.counts();
  }
  override lay(): void {
    super.lay();
    this.#units[0]!.all = this.span;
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
  get ceil(): number {
    return this.frame.ceil;
  }
  get middleY(): number {
    return this.frame.mid;
  }
  override get wallTile(): number {
    return this.wall.tile;
  }
  override hall(games: number): Hall {
    return this.wall.hall(games);
  }
  get wallDown(): number {
    return this.wall.down;
  }

  // --- How it looks from each height.
  override at(z: number): Look {
    this.lay();
    const { frame: { s }, n } = this;
    const count = countOf(z);
    const i = Math.min(STOPS.length - 2, Math.floor(count));
    const t = count - i;
    const [a, b] = [this.steps[i]!.ball(), this.steps[i + 1]!.ball()];
    const long = (step: number) => [2 * Math.PI * this.whole.ball().r, AREA * s * this.frame.areas.length, this.group.pitch * this.group.units.all, WORD * s * n, FOOT * s * n][step]!;
    return {
      ...(i === 0 || i === 3 ? between(a, b, i === 0 ? smooth(0, 1, t) * 0.35 + t * 0.65 : t) : { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), r: mix(a.r, b.r, t), front: RIGHT }),
      z, s, long: long(i) * (long(i + 1) / long(i)) ** t, row: 1, word: { deep: 0, size: 21 * s }, lands: [0, 0], areas: [0, 0],
    };
  }
  override settle(look: Look): void {
    this.count = countOf(look.z);
    this.#measures();
    super.settle(look);
  }
  override jumps(z: number): void {
    super.jumps(z);
    this.slide.stands(this.wheel.at);
  }
  /** Each step has its own measure of the round, and they go over into each other. */
  #measures(): void {
    if (this.#unitFor === this.count) return;
    const { wheel, count, n } = this;
    const unit = this.unit(wheel.at);
    const i = Math.min(this.#units.length - 2, Math.floor(count));
    [this.#unit, this.#unitFor] = [mixed(this.#units[i]!, this.#units[i + 1]!, count - i, n), count];
    this.#more = unit - this.#unit.of(wheel.at);
    // What runs goes on to where it was going.
    if (wheel.isRunning && wheel.held < 0) wheel.skip(0);
  }
  override unit(at: number): number {
    return this.#unit.of(at) + this.#more;
  }
  override back(unit: number): number {
    return this.#unit.back(unit - this.#more);
  }
  override unitOf(k: number): number {
    return this.unit(k);
  }
  override placeBy(turn: number): number {
    return this.back(this.unit(this.wheel.at) + (turn * this.look.r) / this.pitch);
  }
  override room(): Room {
    const { look, scale: s, play: { wide } } = this;
    const [opened, full] = [smooth(2, 3, this.count), smooth(3, 4, this.count)];
    // Once a wall fills the window, that of the next word stands right beside it.
    return { opened, full, tile: mix(this.one.tile, this.wall.tile, full) * (1 + 0.03 * this.give), half: ((wide / 2 + 5 * s) / Math.cos(look.front)) * smooth(0.5, 1, full), gap: 1 };
  }
  override get across(): number {
    return this.wall.down;
  }
  override get isFace(): boolean {
    return this.count <= 3;
  }

  // --- Nearer and further.
  /** To what somebody means there, from the step where they are. */
  leads(place: number, by: 1 | -1): void {
    this.mends(true);
    this.#seats.leads(place, by);
  }
  /** From which step somebody goes on that way now. */
  leaves(by: 1 | -1): number {
    return this.#seats.leaves(by);
  }
  /** Out again to where they came from. */
  turnsBack(): void {
    this.mends(true);
    this.#seats.turnsBack();
  }
  /** Which place of the wheel is going to be in the middle of the next step for whoever points there. */
  meantAt(at: Point | null, goal: number): number {
    const step = Math.round(this.count);
    // Whoever turns round midway goes back to what comes there already.
    if (Math.abs(this.count - step) > THERE) return this.#seats.placeOf(Math.ceil(this.count));
    if (step === 0) return at ? this.#middleOf(this.whole.groupAt(at)) : this.wheel.at;
    if (step === 1) return this.group.startOf(at ? this.fan.groupAt(at) : this.landAt[goal]!);
    return step === 2 && at ? (this.picture.wordNear(at, 140 * this.scale) ?? goal) : goal;
  }
  /** And of the group in the middle of an area. */
  middleOfArea(area: number): number {
    const { from, to } = this.frame.areas[area]!;
    const { land } = this.blocks[from + Math.floor((to - from) / 2)]!;
    return Math.floor((land.from + land.to - 1) / 2);
  }
  #middleOf(g: number): number {
    return Math.round(super.middleOf(this.blocks[g]!));
  }
  override hold(point: Point, k: number | null = null): void {
    this.leads(k ?? this.meantAt(point, this.goal), 1);
  }
  override bring(k: number): void {
    this.leads(k, 1);
  }
  override bringTo(at: number): void {
    this.leads(at, 1);
  }
  override stands(k: number | null): { k: number | null; at: number; point: Point } {
    return { k, at: this.#seats.placeOf(Math.round(this.count)), point: this.edge };
  }
  override bringBack({ at }: { at: number }): void {
    this.leads(at, -1);
  }
  override loose(): void {
    this.#seats.loose();
  }
  override stops(now: number): void {
    const to = this.#seats.stops();
    if (to !== null) this.wheel.fly(this.short(this.wrap(Math.round(to))), now);
  }
  override get held(): number | null {
    return this.#seats.to === null ? null : this.wrap(Math.round(this.#seats.to));
  }
  override get isHolding(): boolean {
    return this.#seats.isOn;
  }
  override keep(): void {
    this.#seats.keep();
  }
  /** The group and the word that somebody goes to, or where one is. */
  get focus(): { g: number; k: number } {
    const k = this.goal;
    return { g: this.landAt[k]!, k };
  }
  /** Where the word that begins a group stands: in the middle of its area on the whole planet, and once its words are there at the top. */
  override first({ from }: Pick<Land, "from">): number {
    return this.group.startOf(this.landAt[from]!);
  }
  override meantIn(block: Block): number {
    return this.count < 0.5 ? Math.round(super.middleOf(block)) : this.first(block.land);
  }
  override middleOf(part: { start: number; long: number }): number {
    const block = this.blocks.find(({ start, long }) => start === part.start && long === part.long);
    return this.count > 1.5 && block ? this.first(block.land) : super.middleOf(part);
  }

  override follows(since: number): void {
    this.#seats.tick(since);
    this.whole.lay();
    this.marks.lay();
    for (const [step, one] of this.steps.entries()) one.at = step === 0 ? this.wheel.at : this.#seats.placeOf(step);
    this.slide.tick(since, { at: this.fan.at, aim: this.thrown, isSeen: Math.abs(this.count - 1) < 0.999 });
    this.fan.turn = this.slide.turnAt(this.fan.at);
    this.picture.follows(since);
  }

  // --- Drawing, and what lies under a finger.
  override drawCovers(_now: number, _since: number, alpha = 1): void {
    this.picture.drawCovers(alpha);
  }
  override drawNames(_since: number, alpha = 1): void {
    this.picture.drawNames(alpha);
  }
  override wordSpot(k: number): Spot & { size: number } {
    return this.picture.spotOf(k);
  }
  override spotOf(column: number, row: number): Spot {
    return this.wall.spotOf(column, row);
  }
  override wedges(): { area: number; turn: number }[] {
    return this.picture.wedges();
  }
  isGround(at: Point): boolean {
    return polar(this.look, at).h < 4;
  }
  override isOnOpen(at: Point): boolean {
    return this.count > 2.5 && !this.isGround(at);
  }
  /** Out of the wall a word comes back to the middle, not to where the edge lay there. */
  override get front(): Point {
    return { x: this.edge.x, y: this.middleY };
  }
  override ringAt(): 0 {
    return 0;
  }
  override get rising(): number[] {
    const { from, to } = this.frame.areas[this.frame.areaOf[this.landAt[this.center]!]!]!;
    return this.frame.tops.slice(from, to).flatMap((best) => best.slice(0, 6).flatMap((k) => this.games(k).slice(0, 1)));
  }
  override under(at: Point): Under {
    return this.picture.under(at);
  }
}
/** From a height to how many steps that is from the outside. */
export function countOf(z: number): number {
  let k = 0;
  while (k < STOPS.length - 2 && z > STOPS[k + 1]!) k += 1;
  return clamp(k + (z - STOPS[k]!) / (STOPS[k + 1]! - STOPS[k]!), 0, STOPS.length - 1);
}
