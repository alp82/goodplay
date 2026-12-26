import { WALL } from "./groups.ts";
import type { Moon } from "./moons/moon.ts";
import type { Grip } from "./hands.ts";
import type { Parts } from "./parts.ts";
import type { Point } from "./play.ts";
import type { Wheel } from "./wheel.ts";

/** From so many pixels on a drag or a swipe is a turn, which leads out of an open tower. */
const TURN = 14;
/** Nearer to the middle of the whole planet a thumb turns it as if it were so many pixels away. */
const HUB = 60;

/** From so far inside a moon on all of it stands where the games of any word do. */
const INSIDE = 1.9;

/** Every way to turn what is there, with a hand, a key, a swipe or the die. A turn belongs to the wheels: on the open tower it goes out to them first, and goes on there as one movement. */
export class Turning {
  readonly #parts: Parts;
  /** The hand that holds the ring of words, if one does: where it began and where it is now. */
  held: { grip: Grip; from: Point; at: Point } | null = null;
  /** The place that a hand holds while the open tower closes, or null. */
  #pin: number | null = null;
  /** How far two fingers went aside on the open tower. A little of it isn't a turn yet. */
  #swiped = { now: 0, by: 0 };
  /** Where somebody was who threw the die in a moon, for as long as its wall is still in sight. */
  #inside: { list: Moon[]; level: number } | null = null;
  /** The die was thrown on the way into a moon, and goes as soon as one is there. */
  #waits = false;
  /** It was thrown, and its word isn't there yet. */
  #brings = false;
  /** Other words have games now. */
  changes(goes: (k: number) => number): void {
    if (this.#pin !== null) this.#pin = goes(this.#parts.round.wrap(Math.round(this.#pin)));
  }
  constructor(parts: Parts) {
    this.#parts = parts;
  }

  /** How far a hand is around the planet. A thumb turns the whole of it by what it has taken hold of there, and nearer up it goes upwards and downwards wherever it is. Before a wall it goes along the ground. */
  turnOf(at: Point, from: Point): number {
    const { round, side, approach: { zoom } } = this.#parts;
    if (!side || zoom.at > 7) return round.polar(at).turn;
    const { x, y, r } = round.look;
    if (zoom.at >= 0.5) return at.y / r;
    const [cx, cy] = [from.x - x, from.y - y];
    const far = Math.max(HUB, Math.hypot(cx, cy));
    return ((at.y - from.y) * cx - (at.x - from.x) * cy) / far ** 2;
  }
  /** Where a hand is along a wall, in thousands of pixels. On a phone it goes on upwards and downwards. */
  onWall({ x, y }: Point): number {
    return (this.#parts.side ? y : x) / 1000;
  }
  /** How many units of a ring lie between the front and a turn. */
  farOn(ring: 0 | 1 | 2): (turn: number) => number {
    const { round } = this.#parts;
    this.#pin = null;
    return (turn) => (ring === 0 && this.#pin !== null ? this.#pin - round.standsAt(this.#pin, turn) : (turn * round.radius(ring)) / (ring === 0 ? round.pitch : round.wheel.rings[ring]!.size));
  }
  /** Whether a drag went so far that it means a turn. */
  isTurn(at: Point, from: Point): boolean {
    return Math.abs(this.#parts.side ? at.y - from.y : at.x - from.x) > TURN;
  }

  /** Out of the open tower, when one is open. On a phone the next word opens in its place, and only the die leads out. */
  lowers(now: number, isThrown = false): void {
    const { approach, round, side } = this.#parts;
    if (!approach.isOnTower || (side && !isThrown)) return;
    // What a hand holds goes on being under it.
    const { held } = this;
    const turn = held ? this.turnOf(held.at, held.from) : 0;
    this.#pin = held ? round.placeBy(turn) : null;
    approach.turnsOut(now);
    held?.grip.takes(turn);
  }
  /** What a hand on a trackpad runs along now. */
  get wheel(): Wheel {
    const { sky, approach, walls, round } = this.#parts;
    return sky.wheel ?? (approach.isOnWall ? walls.center.wheel : round.wheel);
  }
  /** What a key turns. Whoever has just left a wall turns the words already, although it is still in sight. */
  get keyed(): Wheel {
    const { sky, approach, round } = this.#parts;
    return sky.wheel ?? (approach.zoom.to < WALL ? round.wheel : this.wheel);
  }
  /** Whether that is the wheels, and no wall. */
  get isOnWheels(): boolean {
    return this.wheel === this.#parts.round.wheel;
  }

  /** One step to the side: a column of a wall, a word, a group or an area, whatever this level is made of. */
  step(by: 1 | -1, now: number): void {
    const { keyed } = this;
    const { play: { hints }, round, approach, sky: { opened }, walls } = this.#parts;
    const isOnWall = keyed !== round.wheel;
    hints.did(isOnWall ? "wall" : "words");
    if (isOnWall) return (opened.isIn ? opened.wall : walls.center).steps(by, now);
    this.lowers(now);
    approach.turned();
    const { to } = approach.zoom;
    if (to > 4) return round.wheel.notch(0, by, now);
    const all = to > 2 ? round.blocks : round.areas;
    const rest = round.wrap(Math.round(round.wheel.rest));
    const at = to > 2 ? round.landAt[rest]! : round.areas.findIndex((area) => rest < area.to);
    round.wheel.fly(round.short(Math.round(round.middleOf(all[(at + by + all.length) % all.length]!))), now);
  }
  /** Two fingers on a trackpad go aside. */
  swipe(by: number, isAbove: boolean, now: number): void {
    const { play: { hints }, round, approach, spin } = this.#parts;
    approach.moved(null);
    spin.stop(now);
    hints.did(!this.isOnWheels && isAbove ? "wall" : "words");
    if (!this.isOnWheels && isAbove) return this.wheel.nudge(0, by, now);
    const { now: before, by: sum } = this.#swiped;
    this.#swiped = { now, by: (now - before > 200 ? 0 : sum) + by };
    if (Math.abs(this.#swiped.by) > TURN) this.lowers(now);
    approach.turned();
    // Beside an open tower words lie further apart, and still go as far as the hand.
    round.wheel.nudge(0, (by * round.wheel.rings[0]!.size) / round.pitch, now);
  }
  /** The die turns the wheels that are there, wherever one is. From the whole planet it brings one to the columns of its word, and from the open tower out to the wheels. Everywhere else how near one is stays as it is. Before a wall that of another word comes, and out of a moon it leads there as well. */
  throw(now: number): void {
    const { play, approach, spin, sky: { opened }, walls, round } = this.#parts;
    play.hints.did("throw");
    approach.moved(null);
    this.#waits = opened.isIn && opened.m < INSIDE;
    if (this.#waits) return;
    if (opened.isIn) this.#leavesMoon();
    this.#brings = true;
    if (approach.zoom.due === WALL && round.v === 1) {
      // Whoever has only just asked for the wall gets that of the new word.
      if (approach.zoom.isFree) approach.zoom.go(WALL);
      approach.turned();
      return walls.passes(spin.throw(now, { isWall: true }));
    }
    this.lowers(now, true);
    approach.turned();
    spin.throw(now, { dives: approach.dives });
  }
  /** The wall of a moon stands where that of any word does. So the planet takes it over, the moon stands in the sky again, and nobody sees any of it. */
  #leavesMoon(): void {
    const { approach, sky, round } = this.#parts;
    const { list, wall } = sky.opened;
    this.#inside = { list, level: approach.zoom.to };
    sky.leaves();
    round.wheel.put(Math.round(round.wheel.at));
    round.guest = { k: round.center, wall, words: list.map(({ word }) => word) };
    approach.put(WALL);
  }
  /** Once in every picture. A hand that caught the wheels while the wall of the moon was still there is before that moon again. */
  tick(now: number): void {
    const { approach, spin, sky: { opened }, round } = this.#parts;
    if (this.#waits && !opened.isIn) this.#waits = false;
    if (this.#waits && opened.m >= INSIDE) this.throw(now);
    if (this.#brings && !spin.isOnWay) {
      this.#brings = false;
      // Before a wall, or on the way to one, that of the word is open now. So a press leads out of that, however far the way to it still is.
      if (approach.zoom.to === WALL) approach.zoom.reaches();
    }
    if (!round.guest) return void (this.#inside = null);
    if (spin.isRunning || round.wheel.isRunning || this.held || !this.#inside) return;
    const { list, level } = this.#inside;
    if (approach.zoom.to === WALL && round.center === round.guest.k) {
      approach.put(level);
      opened.put(list, round.guest.wall.wheel.at);
    }
    round.guest = null;
  }
}
