import { WALL } from "./groups.ts";
import type { Grip } from "./hands.ts";
import type { Parts } from "./parts.ts";
import type { Point } from "./play.ts";
import type { Wheel } from "./wheel.ts";

/** From so many pixels on a drag or a swipe is a turn, which leads out of an open tower. */
const TURN = 14;

/** Every way to turn what is there, with a hand, a key, a swipe or the die. A turn belongs to the wheels: on the open tower it goes out to them first, and goes on there as one movement. */
export class Turning {
  readonly #parts: Parts;
  /** The hand that holds the ring of words, if one does: where it began and where it is now. */
  held: { grip: Grip; from: Point; at: Point } | null = null;
  /** The place that a hand holds while the open tower closes, or null. */
  #pin: number | null = null;
  /** How far two fingers went aside on the open tower. A little of it isn't a turn yet. */
  #swiped = { now: 0, by: 0 };
  constructor(parts: Parts) {
    this.#parts = parts;
  }

  /** How far a hand is around the planet. A thumb that goes across the whole of it turns it as it would turn a wheel: above its middle with it, and below the other way. */
  turnOf(at: Point, from: Point): number {
    const { round, side, approach: { zoom } } = this.#parts;
    if (!side || zoom.at >= 0.5) return round.polar(at).turn;
    return (from.y < round.look.y ? 1 : -1) * (at.x / round.look.r);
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

  /** Out of the open tower, when one is open. */
  lowers(now: number): void {
    const { approach, round } = this.#parts;
    if (!approach.isOnTower) return;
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
    const { play: { hints }, round, approach } = this.#parts;
    const isOnWall = keyed !== round.wheel;
    hints.did(isOnWall ? "wall" : "words");
    if (isOnWall) return keyed.notch(0, by, now);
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
  /** The die turns the wheels that are there, wherever one is. How near one is stays as it is, except on the open tower. */
  throw(now: number): void {
    const { play, approach, spin, sky, walls, round } = this.#parts;
    play.hints.did("throw");
    approach.moved(null);
    const { opened } = sky;
    if (opened.isIn) return spin.roll(now, opened.wall.wheel, opened.list[0]!.word.area, opened.wall.reach);
    if (approach.isOnWall) return spin.roll(now, walls.center.wheel, round.words[round.center]!.area, walls.center.reach);
    this.lowers(now);
    approach.turned();
    spin.throw(now);
  }
}
