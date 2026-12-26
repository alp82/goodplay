import { Grip } from "../hands.ts";
import type { Spring } from "../levels.ts";
import type { Look } from "../look.ts";
import { clamp, type Hit, type Play, type Point, smooth } from "../play.ts";
import type { Round } from "../round.ts";
import { Side } from "../side.ts";
import { GAP } from "../sizes.ts";
import { Swipe } from "../swipe.ts";
import type { Wheel } from "../wheel.ts";
import type { Word } from "../words.ts";
import { Echo } from "./echo.ts";
import type { KeptMoon, Moon, Orb } from "./moon.ts";
import { Moons } from "./moons.ts";
import { Names } from "./names.ts";
import { BEHIND, Opened } from "./opened.ts";
import { grasp } from "./shape.ts";
import { Worlds } from "./worlds.ts";

/** Whoever has just joined two can take that back, or go into them, for so many seconds. */
const FRESH = 4.5;
/** So many milliseconds they take to come back. */
const BACK = 480;

/** What a hand has in the sky. */
interface Held {
  what: "echo" | "moon" | "wall" | "swipe";
  from: Point;
  moon: Moon | null;
  /** All that are one with it come along. */
  isWhole: boolean;
  /** It is one with others, and came off while it was held if that isn't so any more. */
  wasOne: boolean;
  isName: boolean;
  grip: Grip | null;
  swipe?: Swipe;
  hit: Hit | null;
  hasMoved: boolean;
}

/** What is kept of the sky. */
export interface KeptSky {
  moons: KeptMoon[];
  /** The words of the moon that is open, and how far its wall is rolled. */
  open: string[];
  rolled: number;
}

/** The sky above the planet: the moons, the echo of a word that somebody leaves, and the wall of a moon that is open. A hand that has something up here is heard here. */
export class Sky {
  readonly moons: Moons;
  readonly opened: Opened;
  readonly #play: Play;
  readonly #round: Round;
  readonly #worlds: Worlds;
  readonly #names: Names;
  readonly #echo: Echo;
  #held: Held | null = null;
  /** Those that a mouse points at. */
  #over: Moon[] = [];
  /** How far they have come back, from 0 to 1. */
  #there = 1;

  constructor(play: Play, round: Round, give: Spring) {
    [this.#play, this.#round] = [play, round];
    this.moons = new Moons(play, round);
    this.opened = new Opened(play, this.moons, give);
    [this.#worlds, this.#names, this.#echo] = [new Worlds(play, this.moons), new Names(play, this.moons), new Echo(play, round, this.moons)];
    this.moons.onJoined = () => this.opened.is && this.opened.follows();
  }
  /** On a phone moons can be reached while one of them is open. */
  get #isInReach(): boolean {
    return !this.opened.hasHand || this.#play.isPhone;
  }
  /** The echo of a word that somebody could catch now. */
  get waiting(): Orb | null {
    return this.opened.hasHand ? null : this.#echo.place;
  }
  get isHeld(): boolean {
    return this.#held !== null;
  }
  /** Whether the pointer means something up here, so that nothing below it comes closer. */
  get isMeant(): boolean {
    const { pointer } = this.#play;
    return this.#over.length > 0 || (pointer !== null && this.#echo.isAt(pointer));
  }

  /** Other words have games now. */
  changes(goes: (k: number) => number): void {
    this.moons.changes();
    this.#echo.changes(goes);
    if (this.opened.isIn && this.opened.list.some(({ isGoing }) => isGoing)) this.opened.close();
  }

  // --- A hand.
  #under(at: Point): { moon: Moon; isWhole: boolean; isName: boolean } | null {
    const name = this.#names.at(at);
    if (name) return { moon: name, isWhole: false, isName: true };
    const own = grasp(this.moons.merge, at);
    return own && own.moon.up > 0.3 ? { ...own, isName: false } : null;
  }
  /** A thumb covers most of two that are one, so only their very middle moves both. */
  #isMiddle(moon: Moon, at: Point): boolean {
    const group = this.moons.merge.body(moon)?.group;
    return !this.#play.isPhone || !group || Math.hypot(at.x - group.x, at.y - group.y) < 0.36 * moon.r;
  }
  /** False when there is nothing up here. */
  down(at: Point, now: number): boolean {
    const base = { from: at, moon: null, isWhole: false, wasOne: false, isName: false, grip: null, hit: null, hasMoved: false };
    this.#over = [];
    if (!this.opened.hasHand && this.#echo.isAt(at)) {
      this.#echo.isHeld = true;
      this.#held = { ...base, what: "echo" };
      return true;
    }
    const own = this.#isInReach ? this.#under(at) : null;
    if (own) {
      const { moon, isWhole, isName } = own;
      this.#held = { ...base, what: "moon", moon, isName, isWhole: isWhole && this.#isMiddle(moon, at), wasOne: moon.with.size > 0 };
      return true;
    }
    if (!this.opened.hasHand) return false;
    this.#held = { ...base, what: "wall", hit: this.#play.raised(at) ?? this.#play.hit(at), grip: new Grip(this.opened.wall.wheel, { ring: 0, turn: this.#along(at), now, far: (x) => (x * 1000) / this.#across }) };
    return true;
  }
  /** Where a hand is along a wall, in thousands of pixels, and how far one of its columns is from the next. On a phone it goes on upwards and downwards. */
  #along({ x, y }: Point): number {
    return (this.#play.isPhone ? y : x) / 1000;
  }
  get #across(): number {
    return this.#round instanceof Side ? this.#round.wallDown : this.#round.wallTile * (1 + GAP);
  }

  move(at: Point, now: number): boolean {
    const held = this.#held;
    if (!held) return false;
    const [dx, dy] = [at.x - held.from.x, at.y - held.from.y];
    if (!held.hasMoved && Math.hypot(dx, dy) > 7) {
      held.hasMoved = true;
      if (held.what === "echo") this.#pulls(held, at);
      else if (held.what === "wall" && this.#play.isPhone && Math.abs(dx) > Math.abs(dy) * 1.2) this.#swipes(held, dx > 0 ? -1 : 1, at, now);
    }
    if (held.what === "swipe") held.swipe?.move(at.x, now);
    else if (held.what === "wall") held.grip?.drag(this.#along(at), now);
    else if (held.what === "moon" && held.hasMoved) this.#carries(held, at);
    return true;
  }
  /** Caught by a hand that takes it along at once. */
  #pulls(held: Held, at: Point): void {
    const moon = this.#catches(true);
    if (!moon) return;
    Object.assign(held, { what: "moon", moon });
    this.moons.merge.grab(moon, at);
  }
  #swipes(held: Held, by: 1 | -1, { x }: Point, now: number): void {
    const { way } = this.opened;
    held.grip?.release(now, false);
    Object.assign(held, { what: "swipe", grip: null });
    if (by > 0 && way.to === 1) return this.opened.asks(1, { now, gap: 0, isOn: false });
    way.go(by > 0 ? 1 : 0, 1.1);
    held.swipe = new Swipe(way, { x, by, wide: this.#play.wide, now });
  }
  #carries({ moon, from, isWhole }: Held, at: Point): void {
    if (!moon || moon.isGoing) return;
    const { merge } = this.moons;
    if (!merge.held) merge.grab(moon, from, isWhole);
    merge.move(at);
    const { x, y } = merge.held?.group ?? moon;
    // Whoever is only pulled at keeps its place until it comes off.
    if (!merge.held?.body?.group) for (const own of [moon, ...moon.with]) own.wish = { x, y };
    this.#over = isWhole ? [moon, ...moon.with] : [moon];
  }

  /** Gives the cover that was pressed, or whether a hand had anything here. */
  up(at: Point, now: number, { wasTap, isLost }: { wasTap: boolean; isLost: boolean }): Hit | boolean {
    const held = this.#held;
    if (!held) return false;
    const { what, moon, grip, hit, isName } = held;
    [this.#held, this.#echo.isHeld] = [null, false];
    if (what === "swipe") return held.swipe?.release(at.x, now, isLost), true;
    grip?.release(now, held.hasMoved);
    if (grip && held.hasMoved) this.#play.hints.did("wall");
    if (moon && held.hasMoved) return this.#drops(moon, held.wasOne), true;
    if (!wasTap || grip?.isCatch) return true;
    if (what === "echo") this.#catches(false);
    else if (moon) this.#presses(moon, isName);
    else if (hit) return hit;
    // The ground, or the night between covers.
    else this.opened.close();
    return true;
  }
  #presses(moon: Moon, isName: boolean): void {
    if (isName && moon.with.size > 0) this.moons.merge.part(moon);
    else if (isName && !this.#play.isPhone) this.moons.letGo(moon);
    else this.opened.open([moon, ...moon.with]);
  }
  /** Whoever puts it back into the ground lets it go. */
  #drops(moon: Moon, wasOne: boolean): void {
    const { merge } = this.moons;
    const isPulled = Boolean(merge.held?.body?.group);
    merge.release();
    this.#over = [];
    if (!isPulled && this.#isInGround(moon, wasOne && moon.with.size === 0)) for (const own of [moon, ...moon.with]) this.moons.letGo(own);
  }
  /** One that was only torn off another one and came down a little on the way isn't lost. */
  #isInGround(moon: Moon, isTorn: boolean): boolean {
    const round = this.#round;
    const { x, y, r, z } = round.look;
    if (round instanceof Side) return moon.y > round.ceil + (isTorn ? 90 : 10) * round.scale && round.isGround(moon);
    const horizon = y - Math.sqrt(Math.max(0, r ** 2 - (moon.x - x) ** 2));
    return moon.y > horizon + moon.r * 0.15 && (z > 1.2 || Math.hypot(moon.x - x, moon.y - y) < r);
  }
  #catches(isHeld: boolean): Moon | null {
    const own = this.#echo.catches();
    if (own) this.#play.hints.did("keep");
    return own && this.moons.take(own.k, own.from, isHeld);
  }

  /** Whether a mouse points at something up here. */
  hover(at: Point): boolean {
    this.#over = [];
    if (!this.opened.hasHand && this.#echo.isAt(at)) return true;
    const own = this.#isInReach ? this.#under(at) : null;
    if (own) this.#over = own.isWhole || own.moon.with.size === 0 ? [own.moon, ...own.moon.with] : [own.moon];
    return own !== null;
  }
  left(): void {
    this.#over = [];
  }

  // --- Nearer and further. False: that isn't about the sky.
  asks(by: 1 | -1, { isOn, at, now, gap }: { isOn: boolean; at: Point | null; now: number; gap: number }): boolean {
    if (this.opened.hasHand) {
      this.opened.asks(by, { now, gap, isOn });
      return true;
    }
    // One that only comes past under the pointer isn't meant.
    const own = by > 0 && at && !isOn ? this.#under(at) : null;
    if (!own) return false;
    this.opened.open([own.moon, ...own.moon.with]);
    return true;
  }
  pinch(by: number): boolean {
    if (!this.opened.hasHand) return false;
    this.opened.way.pinch(by);
    return true;
  }
  /** Out of the moon that is open, or two that have only just met are two again. */
  back(): boolean {
    if (this.opened.isIn) this.opened.close();
    else if (!this.opened.hasHand) {
      const own = this.#fresh;
      if (own) this.moons.merge.part(own.list.at(-1)!.own);
      return own !== undefined;
    }
    return true;
  }
  /** Takes what waits, or goes into what has only just met. */
  enter(): boolean {
    if (this.opened.hasHand) return false;
    if (this.#echo.waits) return this.#catches(false) !== null;
    const own = this.#fresh;
    if (own) this.opened.open(own.list.map(({ own: moon }) => moon));
    return own !== undefined;
  }
  get #fresh() {
    return this.moons.merge.groups.find(({ age }) => age < FRESH);
  }
  /** The wall that is open, for whoever turns it. */
  get wheel(): Wheel | null {
    return this.opened.isIn ? this.opened.wall.wheel : null;
  }

  // --- What the page hears.
  /** What somebody has up there: those that are one, or all others. */
  get words(): Word[] {
    const { here, merge } = this.moons;
    return (merge.groups.at(-1)?.list.map(({ own }) => own) ?? here).map(({ word }) => word);
  }
  /** Where the name of a moon stands, while one sees it. */
  spotOf(k: number): (Point & { size: number }) | null {
    const own = this.#names.plates.find(({ moon }) => moon.k === k);
    return own ? { x: own.x, y: own.y, size: 24 * this.#round.look.s } : null;
  }
  show(words: Word[]): void {
    this.opened.open(this.moons.gather(this.#placesOf(words)));
  }
  /** The same without a way there, for whoever comes by an address. */
  #placesOf(words: Word[]): number[] {
    return [...new Set(words.map(({ at }) => this.#round.placeOf(at)))];
  }
  begin(words: Word[]): void {
    const list = this.moons.gather(this.#placesOf(words));
    for (const moon of list) moon.up = 1;
    this.opened.put(list, 0);
  }
  get kept(): KeptSky {
    const { opened } = this;
    return { moons: this.moons.kept, open: opened.isIn ? opened.list.map(({ word }) => word.address) : [], rolled: opened.isIn ? opened.wall.wheel.at : 0 };
  }
  put({ moons, open, rolled }: KeptSky): void {
    this.moons.put(moons);
    const list = this.moons.here.filter(({ word }) => open.includes(word.address));
    if (list.length > 0) this.opened.put(list, rolled);
    this.#round.crown = moons.length > 0 ? 1 : 0;
  }

  /** The planet has taken over the wall of the moon that is open. The moons come back into the sky before it. */
  leaves(): void {
    this.opened.leaves();
    if (!this.#play.isPhone) this.#there = this.#round.inner = 0;
  }
  /** Whatever is open closes, and all moons go home. */
  clear(): void {
    if (this.opened.isIn) this.opened.close();
    for (const moon of this.moons.here) this.moons.letGo(moon);
  }

  // --- The picture.
  /** Before the planet knows where it stands. */
  tick(now: number, since: number, isPinching: boolean): void {
    const round = this.#round;
    this.opened.tick(now, since, isPinching);
    round.crown += ((this.moons.here.length > 0 ? 1 : 0) - round.crown) * (1 - Math.exp(-since / 170));
    if (Math.abs(round.crown - Math.round(round.crown)) < 0.002) round.crown = Math.round(round.crown);
    [round.flat, round.low] = [round.isLow ? 1 : round.crown, round.crown * 0.8 * (1 - this.moons.parked)];
  }
  look(own: Look): Look {
    return this.opened.look(own);
  }
  /** How much of the planet's covers and of its words is there while a moon is open. */
  get rest(): { covers: number; words: number; die: number } {
    const { m } = this.opened;
    if (this.#play.isPhone) {
      const all = 1 - smooth(0.05, 0.8, m);
      return { covers: all, words: all, die: all };
    }
    return { covers: 1 - (this.#round.look.z > 5.5 ? smooth(0, 0.7, m) : 0.6 * smooth(0, 0.9, m)), words: 1 - smooth(0.1, 1.2, m), die: 1 - smooth(0.05, 0.7, m) };
  }
  /** After the planet has found its place. */
  settle(now: number, since: number): void {
    const { moons, opened } = this;
    if (opened.is) opened.wall.tick(now);
    moons.settle(since, now);
    const place = opened.camera(now);
    for (const moon of moons.list) {
      this.#sees(moon, place(moon));
      const isMeant = this.#over.includes(moon) || (this.#play.isPhone && opened.isIn && opened.list.includes(moon));
      moon.light += ((isMeant ? 1 : 0) - moon.light) * (1 - Math.exp(-since / 90));
    }
  }
  /** Where one sees it, on its way up or down as well. */
  #sees(moon: Moon, there: Orb): void {
    const { wide, tall, calm } = this.#play;
    const up = calm ? moon.up : smooth(0, 1, moon.up);
    if (moon.isGoing) {
      // Home to its word, wherever that is now.
      const word = this.opened.m < 0.5 ? this.#round.wordSpot(moon.k) : { x: wide / 2, y: tall + 60 };
      moon.from = { ...moon.from, x: clamp(word.x, -80, wide + 80), y: Math.min(word.y, tall + 80) };
    }
    const { x, y, r } = moon.from;
    moon.seen = { x: x + (there.x - x) * up, y: y + (there.y - y) * up, r: r * (Math.max(1, there.r) / r) ** up };
  }
  /** On a phone the wall of a moon stands behind the edge of the ground, from halfway there. */
  get hasWallBehind(): boolean {
    return this.#play.isPhone && this.opened.m > BEHIND;
  }
  drawBehind(now: number, since: number): void {
    this.opened.draw(now, since, true);
  }
  draw(now: number, since: number, { to, isRolling }: { to: number; isRolling: boolean }): void {
    const { opened } = this;
    const { m } = opened;
    const { calm, isPhone } = this.#play;
    this.#there = calm ? 1 : Math.min(1, this.#there + since / BACK);
    const there = (this.#round.inner = smooth(0.2, 1, this.#there));
    this.#echo.draw(now, since, { to, isAside: opened.hasHand || isRolling });
    opened.draw(now, since, false);
    const sway = calm ? 0 : Math.sin(now / 9000) * 0.55 * (isPhone ? 1 : 1 - smooth(0, 1, m));
    this.#worlds.draw({ now, place: opened.camera(now), opened: isPhone ? [] : opened.list, fade: isPhone ? 1 : there * (1 - smooth(0.02, 0.32, m)), sway });
    this.#names.draw(since, isPhone ? 1 : there * (1 - smooth(0.15, 0.7, m)));
    opened.drawWords(now);
  }
}
