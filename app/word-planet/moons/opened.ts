import { type Beat, Levels, type Spring } from "../levels.ts";
import type { Look } from "../look.ts";
import { clamp, type Hit, type Play, type Point } from "../play.ts";
import { Side } from "../side.ts";
import type { Wall } from "../walls.ts";
import { InSky } from "./in-sky.ts";
import { InShelf } from "./in-shelf.ts";
import type { Moon, Orb } from "./moon.ts";
import type { Moons } from "./moons.ts";
import { coreOf } from "./shape.ts";

/** How long the way into a moon takes, in parts of the way between two levels. */
const WAY = 0.68;

/** From here on the way in, the covers of a moon stand behind the edge of the ground. */
export const BEHIND = 0.9;

/** What the picture of an open moon has to know in every one. */
export interface Inside {
  list: Moon[];
  wall: Wall;
  /** Where the moon is, or the world that several share. */
  home: Orb;
  /** How far one is inside: 0 in the sky, 2 before its wall. */
  m: number;
  /** At the end of the way nearer it gives a little. */
  give: number;
  now: number;
  since: number;
}
/** Words that stand on an arc: its middle and radius, how far they reach to each side, and how large they are. */
export interface Foot extends Point {
  r: number;
  half: number;
  size: number;
  /** Where their middle is on it, as an angle from its top. */
  turn?: number;
}
/** How a moon opens. On a phone that is something else, because the moons stay in sight there. */
export interface Opening {
  /** The planet makes room for it. */
  look(own: Look, m: number): Look;
  /** Where something of the sky is seen on the way. */
  camera(inside: Inside): (at: Orb) => Orb;
  draw(inside: Inside): void;
  /** The words, on the ground before the wall. */
  drawWords(inside: Inside): void;
  /** Where they stand on an arc, for what stands beside them. */
  readonly foot: Foot | null;
  /** Which cover the keys are on, in one of three rows from above. */
  coverAt(row: number): Hit | null;
}

/** The moon that somebody looks into: the way there and back, and the wall of its games. */
export class Opened {
  list: Moon[] = [];
  way = levels(false);
  readonly #play: Play;
  readonly #moons: Moons;
  readonly #give: Spring;
  readonly #how: Opening;
  constructor(play: Play, moons: Moons, give: Spring) {
    [this.#play, this.#moons, this.#give, this.way] = [play, moons, give, levels(play.calm)];
    const { round } = moons;
    this.#how = round instanceof Side ? new InShelf(play, round) : new InSky(play, round);
  }
  get is(): boolean {
    return this.list.length > 0;
  }
  /** Whether somebody is there or on the way there, and hasn't turned back. */
  get isIn(): boolean {
    return this.is && this.way.to > 0.5;
  }
  /** Whether a hand up there means its wall. On the way home it stands in the sky again before it has come to rest. */
  get hasHand(): boolean {
    return this.isIn || this.m > 0.4;
  }
  /** 0 in the sky, 2 before the wall. */
  get m(): number {
    return this.is ? clamp(this.way.at, 0, 1) * 2 : 0;
  }
  get wall(): Wall {
    return this.#moons.wall(this.list);
  }

  /** Looks into these. They are one from then on. */
  #meansAll(list: Moon[]): void {
    this.#moons.join(list);
    this.list = list.toSorted((a, b) => a.x - b.x);
    const { wheel } = this.wall;
    wheel.fly(Math.round(wheel.at), performance.now());
  }
  open(list: Moon[]): void {
    this.#play.book.turnedTo(list.map(({ word }) => word.at));
    this.#meansAll(list);
    this.#play.hints.did("nearer");
    if (this.#play.calm) this.#play.blink();
    this.way.go(1, 1.1);
  }
  /** It is open already, without a way there. */
  put(list: Moon[], rolled: number): void {
    this.#meansAll(list);
    this.wall.wheel.put(Math.round(rolled));
    this.way.put(1);
  }
  close(): void {
    this.#play.hints.did("further");
    if (this.#play.calm) this.#play.blink();
    this.way.go(0, 1.1);
  }
  /** What stands before one is a wall of the planet from now on, and these stand in the sky again. */
  leaves(): void {
    this.way.put(0);
    this.list = [];
  }
  /** Goes on to what one of them is one with now. */
  follows(): void {
    const [one] = this.list;
    if (one && one.with.size + 1 !== this.list.length) this.#meansAll([one, ...one.with]);
  }
  /** One movement of a hand or a key, towards it or away from it. */
  asks(by: 1 | -1, beat: Beat): void {
    const { way } = this;
    const { calm, isPhone, hints } = this.#play;
    hints.did(by > 0 ? "nearer" : "further");
    if (by > 0 && way.next(1, beat.isOn) === undefined) return void (beat.isOn || (this.#give.speed = Math.max(this.#give.speed, 11)));
    if (!calm && !isPhone) return way.push(by, beat);
    if (calm) this.#play.blink();
    way.go(by > 0 ? 1 : 0, 1.1);
  }

  tick(now: number, since: number, isPinching: boolean): void {
    if (!this.is) return;
    this.way.tick(now, since, isPinching);
    if (this.way.at <= 0.001 && this.way.to === 0) this.list = [];
    // One that goes home takes what it shares along.
    else if (this.list.some(({ isGoing }) => isGoing)) {
      const rest = this.list.filter(({ isGoing }) => !isGoing);
      if (rest.length > 0) this.#meansAll(rest);
      else this.way.go(0, 1.1);
    }
  }
  #inside(now: number, since: number): Inside {
    const { list, wall, m } = this;
    const group = list.length > 1 ? this.#moons.merge.body(list[0]!)?.group : null;
    const first = list[0]!;
    const home = group ? { x: group.x, y: group.y, r: coreOf(group) } : { x: first.x, y: first.y, r: Math.max(1, first.r) };
    return { list, wall, home, m, give: this.#give.at, now, since };
  }
  look(own: Look): Look {
    return this.#how.look(own, this.m);
  }
  camera(now: number): (at: Orb) => Orb {
    return this.is ? this.#how.camera(this.#inside(now, 0)) : (at) => at;
  }
  draw(now: number, since: number, isBehind: boolean): void {
    if (this.is && isBehind === (this.#play.isPhone && this.m > BEHIND)) this.#how.draw(this.#inside(now, since));
  }
  drawWords(now: number): void {
    if (this.is) this.#how.drawWords(this.#inside(now, 0));
  }
  get foot(): Foot | null {
    return this.#how.foot;
  }
  coverAt(row: number): Hit | null {
    return this.m > (this.isIn ? 1.4 : 1.9) ? this.#how.coverAt(row) : null;
  }
}
const levels = (calm: boolean): Levels => new Levels(0, { stops: [0, 1], ways: [WAY], grows: 2, calm });
