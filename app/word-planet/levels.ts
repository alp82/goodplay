import { clamp } from "./play.ts";

/** One movement of the hand: when, how long after the one before it, and whether that hand simply goes on. */
export interface Beat {
  now: number;
  gap: number;
  isOn: boolean;
  /** A key, or "back" of the browser: each one is a level of its own, however soon it follows. */
  isPress?: boolean;
}
/** Seconds from one level to the next. */
const PACE = 1.7;
/** How many levels go past in the time that one level takes from rest to rest. */
const TRAVEL = 1.5;
/** Whoever goes on this near to a place, in levels, goes through it. A new movement means the next one from halfway on. */
const [THROUGH, HALF] = [0.13, 0.5];
/** How much of the way a movement of the hand is worth when it holds the place itself. On a slow way it is less, but one alone is always enough. */
const [PART, ALONE] = [0.34, 0.31];
/** The hand never holds a place further ahead than this, in levels. */
const AHEAD = 0.62;
/** And how much nearer the place seems that the hand was going to, so that one movement never falls back. */
const LEANS = 0.2;
/** So near to a place, in levels, whoever comes there is there: the rest of the way is too short to see. */
export const THERE = 0.04;

/**
 * A place that moves between a few resting places.
 *
 *   const levels = new Levels(0, { stops: [0, 3, 5] });
 *   levels.step(1, beat);                           one resting place nearer. Whoever goes on while it moves travels on, evenly and through the places between, for as long as the hand goes on. The other way turns round at once. Nothing is kept for later
 *   levels.push(1, beat);                           the other kind: the hand holds the place itself, and places only draw it in once the hand has gone
 *   levels.pinch(1.04); … levels.rest();            follows two fingers freely, and settles on the nearest place
 *   levels.tick(since);                             once in every picture
 */
export class Levels {
  at: number;
  to: number;
  speed = 0;
  readonly stops: number[];
  readonly calm: boolean;
  /** It runs ahead of the place itself, so that the way begins and ends softly. */
  #aim: number;
  #from: number;
  /** How many times as long as the pace says it takes. */
  #long = 1;
  readonly #grows: number;
  /** Every step counts, as on a phone. Two fingers go as far on every way from one place to the next, and at most to the one beside that where they began, and one turn of a wheel never falls back. */
  readonly #isEven: boolean;
  #pinchedFrom = 0;
  /** How long each way from one place to the next takes, in parts of the pace. */
  readonly #ways: number[];
  #pinchedAt = -9999;
  isPinched = false;
  /** The place that counts as reached although it is still on the way there. */
  #reached: number | null = null;
  /** Where a swipe took hold of it, or null. */
  #held: number | null = null;
  /** It goes at an even speed and brakes, instead of the one soft way from rest to rest. */
  #isRide = false;
  /** Until when the hand counts as going on. */
  #until = -1;
  #brake = 0;
  isFree = false;
  /** The resting place that a hand means at least, counted in levels. */
  #least: number | null = null;
  /** Whoever turns round goes back to that one and no further, even if it has hardly moved from there. */
  #turned: number | null = null;
  #by: 1 | -1 = 1;
  constructor(at: number, { stops, grows = 1.32, isEven = false, calm = false, ways = stops.slice(1).map(() => 1) }: { stops: number[]; grows?: number; isEven?: boolean; calm?: boolean; ways?: number[] }) {
    [this.#ways, this.#isEven] = [ways, isEven];
    [this.at, this.to, this.#aim, this.#from, this.stops, this.#grows, this.calm] = [at, at, at, at, stops, grows, calm];
  }
  get isMoving() {
    return this.at !== this.to || this.speed !== 0 || this.isFree;
  }
  /** Whether it is still on the way, as somebody who looks at it would say. */
  get isAway() {
    return Math.abs(this.at - this.to) > Math.max(0.012, 0.014 * Math.abs(this.to - this.#from));
  }
  /** Whoever goes there has already seen what is there. On a slow computer that can come long before the way ends, because no picture moves far. */
  reaches(): void {
    this.#reached = this.to;
  }
  /** Whether somebody counts as being there, so that one press leads one level on from there. */
  get isThere(): boolean {
    return !this.isAway || this.#reached === this.to;
  }
  /** The resting place where it is, or where it goes. */
  get level() {
    let best = 0;
    for (const [k, stop] of this.stops.entries()) if (Math.abs(stop - this.to) < Math.abs(this.stops[best]! - this.to)) best = k;
    return best;
  }
  /** The resting place that draws it in, also while a hand still holds it. */
  get due(): number {
    return this.isFree ? this.stops[this.#due(this.#by)]! : this.to;
  }
  get isLast() {
    return this.level === this.stops.length - 1;
  }
  /** A place, counted in levels. */
  #count(at: number) {
    const { stops } = this;
    let k = 0;
    while (k < stops.length - 2 && at > stops[k + 1]!) k += 1;
    return k + (at - stops[k]!) / (stops[k + 1]! - stops[k]!);
  }
  #place(count: number) {
    const { stops } = this;
    const k = clamp(Math.floor(count), 0, stops.length - 2);
    return stops[k]! + (count - k) * (stops[k + 1]! - stops[k]!);
  }
  /** How long a level is there. It changes little by little, so that an even speed stays one. */
  #long1(at: number) {
    const { stops } = this;
    const count = this.#count(at);
    const k = clamp(Math.round(count), 1, stops.length - 2);
    if (stops.length < 3) return stops[1]! - stops[0]!;
    const [a, b] = [stops[k]! - stops[k - 1]!, stops[k + 1]! - stops[k]!];
    return a + (b - a) * clamp((count - k) / 0.7 + 0.5, 0, 1);
  }
  /** How long it takes there, in parts of the pace. It changes little by little as well, so a quicker way begins without a jump. */
  #quick(count: number) {
    const ways = this.#ways;
    if (ways.length < 2) return ways[0]!;
    const k = clamp(Math.round(count), 1, ways.length - 1);
    return ways[k - 1]! + (ways[k]! - ways[k - 1]!) * clamp((count - k) / 0.7 + 0.5, 0, 1);
  }
  /** The same for a whole way that may lead past other places. */
  #quickTo(to: number) {
    const [a, b] = [this.#count(this.at), this.#count(to)].toSorted((one, other) => one - other) as [number, number];
    if (b - a < 0.001) return this.#quick(a);
    return this.#ways.reduce((sum, one, k) => sum + one * Math.max(0, Math.min(b, k + 1) - Math.max(a, k)), 0) / (b - a);
  }
  /** Where one more movement leads. Undefined: there is nothing further that way. */
  next(by: 1 | -1, isOn: boolean, isPress = false): number | undefined {
    const { stops, at, to } = this;
    const isSame = this.#goes(by);
    if (isSame && isPress) return stops[clamp(this.#due(by) + by, 0, stops.length - 1)];
    // The other way at once leads back to where it began, even if it has hardly moved from there.
    if (isPress && !this.isThere) return by > 0 ? stops.find((stop) => stop >= at) : stops.findLast((stop) => stop <= at);
    const from = this.#count(this.isThere ? to : at) + by * (isSame ? (isOn ? this.#through : HALF) : 0.01);
    const next = by > 0 ? stops.find((_, k) => k > from) : stops.findLast((_, k) => k < from);
    if (!isSame) return next;
    return next === undefined || (to - next) * by > 0 ? to : next;
  }
  /** Whether it is on its way there already. */
  #goes(by: 1 | -1): boolean {
    return this.isAway && Math.sign(this.to - this.at) === by;
  }
  /** Whether it is there, or has less than half of the way left, so that a new turn means the place after it. */
  #settles(by: 1 | -1): boolean {
    const left = (this.#count(this.to) - this.#count(this.at)) * by;
    return this.#isEven && !this.isFree && left > -THERE && left < HALF;
  }
  /** The place that it has left last, for whoever turns round that way. It counts as left also when the way there wasn't quite over. */
  #left(by: 1 | -1): number {
    const [at, to] = [this.#count(this.at), this.#count(this.to)];
    const near = by > 0 ? Math.ceil(at - THERE) : Math.floor(at + THERE);
    if ((near - to) * by > THERE) return near;
    return by > 0 ? Math.ceil(at) : Math.floor(at);
  }
  /** Where it comes to rest once the hand is gone, counted in levels. */
  #due(by: 1 | -1): number {
    if (this.isFree && this.#turned !== null) return this.#turned;
    const due = Math.round(this.#count(this.to) + (this.isFree ? by * LEANS : 0));
    const least = this.isFree && this.#least !== null ? this.#least : due;
    return clamp(by > 0 ? Math.max(due, least) : Math.min(due, least), 0, this.stops.length - 1);
  }
  #through = THROUGH;
  /** False when it stays where it is. */
  step(by: 1 | -1, { now, gap, isOn, isPress }: Beat = { now: 0, gap: 0, isOn: false }): boolean {
    // So long a hand that turns at this pace may be silent and still go on.
    const silent = isOn ? clamp(gap * 1.5 + 20, 50, 280) : gap < 560 ? 300 : 0;
    this.#through = THROUGH + (TRAVEL / (PACE * this.#quick(this.#count(this.at)))) * (silent / 1000);
    const next = this.next(by, isOn, isPress);
    if (next === undefined) return false;
    if (this.calm || !this.isAway) {
      if (next !== this.to) this.go(next);
      return true;
    }
    [this.to, this.#from, this.#isRide, this.isPinched, this.isFree] = [next, this.at, true, false, false];
    [this.#until, this.#brake] = [now + silent, 0];
    return true;
  }
  /** The hand moves the place itself, a part of a level each time. */
  push(by: 1 | -1, beat: Beat) {
    if (beat.isPress && this.isAway) return void this.step(by, beat);
    const { now, gap, isOn } = beat;
    const { stops } = this;
    const at = this.#count(this.at);
    this.#turned = this.#isEven && this.#goes(-by as 1 | -1) ? this.#left(by) : null;
    if (!isOn || by !== this.#by) this.#least = this.#settles(by) ? this.#count(this.to) + by : null;
    this.#by = by;
    const from = this.isFree && (this.to - this.at) * by > 0 ? this.#count(this.to) : at;
    const quick = this.#quick(from);
    const ahead = AHEAD / quick;
    const [low, high] = [Math.max(0, at - ahead, by < 0 ? (this.#turned ?? 0) : 0), Math.min(stops.length - 1, at + ahead, by > 0 ? (this.#turned ?? Infinity) : Infinity)];
    this.to = this.#place(clamp(from + by * Math.max(PART / quick, ALONE), low, high));
    [this.#from, this.#isRide, this.isPinched, this.isFree] = [this.at, true, false, true];
    [this.#until, this.#brake] = [now + (isOn ? clamp(gap * 1.6 + 40, 160, 300) : 300), 0];
  }
  /** `long` is for ways that lead past other places. */
  go(to: number, long = 1) {
    const { stops, at } = this;
    this.to = clamp(to, stops[0]!, stops.at(-1)!);
    const wasAway = this.isAway || this.#isRide;
    long *= this.#quickTo(this.to);
    [this.#long, this.#from, this.isPinched, this.isFree, this.#isRide] = [long, at, false, false, false];
    // It goes on as fast as it was, also when it turns round.
    if (wasAway && Math.abs(this.speed) > 0.05 && Math.abs(this.#count(this.to) - this.#count(at)) < 1.2) return void ([this.#isRide, this.#until, this.#brake, this.#aim] = [true, -1, 0, at]);
    if (Math.abs(this.#aim - at) > Math.abs(this.to - at) || (this.#aim - at) * (this.to - at) < 0) this.#aim = at;
    // It answers in the first picture.
    const kick = ((this.to - at) * 0.42) / (PACE * long);
    if (Math.abs(kick) > Math.abs(this.speed) && kick * this.speed >= 0) this.speed = kick;
  }
  /** Only a sign that it has noticed. */
  lean(by: number) {
    if (!this.isMoving || (this.to - this.at) * by < 0) this.speed += clamp(by * 0.02, -0.25, 0.25);
  }
  pinch(by: number) {
    const { stops } = this;
    const more = Math.log(by) / Math.log(this.#grows);
    if (this.#isEven) {
      if (!this.isPinched) this.#pinchedFrom = this.level;
      this.to = this.#place(clamp(this.#count(this.to) + more, Math.max(0, this.#pinchedFrom - 1), Math.min(stops.length - 1, this.#pinchedFrom + 1)));
    } else this.to = clamp(this.to + more, stops[0]!, stops.at(-1)!);
    [this.isPinched, this.#pinchedAt, this.#isRide, this.isFree] = [true, performance.now(), false, false];
  }
  /** To the nearest one, or the next one in the direction in which it still goes. */
  rest() {
    if (!this.isPinched) return;
    const wish = this.to + clamp(this.speed * 0.12, -0.6, 0.6);
    this.go(this.stops.reduce((best, stop) => (Math.abs(stop - wish) < Math.abs(best - wish) ? stop : best)), 0.7);
  }
  /** Goes along with a finger, from where it was to where it goes. `part` is from 0 to 1. */
  follow(part: number) {
    this.#held ??= this.at;
    this.at = this.#aim = this.#held + (this.to - this.#held) * clamp(part, 0, 1);
    [this.speed, this.#isRide, this.isFree] = [0, false, false];
  }
  /** Whether it goes evenly, because somebody went on or turned round. */
  get isRiding() {
    return this.#isRide;
  }
  get isFollowed() {
    return this.#held !== null;
  }
  /** The finger lets go: it goes on, or back to where it was. */
  loose(isOn: boolean) {
    const from = this.#held;
    this.#held = null;
    if (from !== null) this.go(isOn ? this.to : from, 0.62);
  }
  put(at: number) {
    [this.at, this.to, this.#aim, this.#from, this.speed, this.isPinched, this.#isRide, this.isFree] = [at, at, at, at, 0, false, false, false];
  }
  tick(now: number, since: number, isHeld = false) {
    if (this.#reached !== this.to) this.#reached = null;
    if (this.#held !== null) return;
    if (this.isPinched && !isHeld && now - this.#pinchedAt > 170) this.rest();
    if (this.isFree && now > this.#until) {
      // The hand is gone: the nearest place draws it in, softly.
      [this.to, this.isFree, this.#brake] = [this.stops[this.#due(this.#by)]!, false, 0];
    }
    if (this.calm && !this.isPinched && !this.isFree) return void ([this.at, this.#aim, this.speed] = [this.to, this.to, 0]);
    if (this.#isRide) return this.#ride(now, since);
    // It is there, but for a fiftieth, after as many seconds as the pace says.
    const stiff = this.isPinched ? 34 : 7.2 / (PACE * this.#long);
    for (let left = Math.min(since, 60) / 1000; left > 0; left -= 0.008) {
      const s = Math.min(left, 0.008);
      this.#aim = this.isPinched ? this.to : this.#aim + (this.to - this.#aim) * (1 - Math.exp(-stiff * s));
      const away = this.at - this.#aim;
      const more = (this.speed + stiff * away) * s;
      const fades = Math.exp(-stiff * s);
      this.at = this.#aim + (away + more) * fades;
      this.speed = (this.speed - stiff * more) * fades;
    }
    if (Math.abs(this.at - this.to) < 0.0022 && Math.abs(this.#aim - this.to) < 0.0022) [this.at, this.#aim, this.speed] = [this.to, this.to, 0];
  }
  /** Evenly on, and to a rest at the place that it goes to. Its speed never jumps, whatever the hand does. */
  #ride(now: number, since: number) {
    for (let left = Math.min(since, 60) / 1000; left > 0; left -= 0.008) {
      const s = Math.min(left, 0.008);
      const long = this.#long1(this.at);
      const quick = this.#quick(this.#count(this.at));
      const top = TRAVEL / (PACE * quick);
      const [way, far] = [Math.sign(this.to - this.at), Math.abs(this.#count(this.to) - this.#count(this.at))];
      const isEnd = this.to === this.stops[0] || this.to === this.stops.at(-1);
      const isOn = now < this.#until && !isEnd && !this.isFree;
      if (isOn) this.#brake = 0;
      else if (this.#brake === 0) this.#brake = clamp(Math.abs(this.speed) / long / Math.max(0.02, far), (this.isFree ? 3.4 : 2.1) / quick, 9);
      const want = way * long * (isOn ? top : Math.min(top, this.#brake * far));
      this.speed += (want - this.speed) * (1 - Math.exp(-Math.max(8.4, 4 * this.#brake) * s));
      this.at = clamp(this.at + this.speed * s, this.stops[0]!, this.stops.at(-1)!);
    }
    this.#aim = this.at;
    if (Math.abs(this.at - this.to) < 0.0022 && Math.abs(this.speed) < 0.03) [this.at, this.#aim, this.speed, this.#isRide] = [this.to, this.to, 0, false];
  }
}

/** Something that gives a little and springs back. */
export class Spring {
  at = 0;
  speed = 0;
  readonly #tight: number;
  readonly #fades: number;
  constructor(tight = 420, fades = 24) {
    [this.#tight, this.#fades] = [tight, fades];
  }
  tick(since: number) {
    for (let left = since / 1000; left > 0; left -= 0.004) {
      const s = Math.min(0.004, left);
      this.speed += (-this.#tight * this.at - this.#fades * this.speed) * s;
      this.at += this.speed * s;
    }
    if (Math.abs(this.at) < 0.0005 && Math.abs(this.speed) < 0.01) [this.at, this.speed] = [0, 0];
  }
}
