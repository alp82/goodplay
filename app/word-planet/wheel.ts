/**
 * Rings that a hand turns, as heavy, well oiled wheels. Physics only: it draws nothing and knows no words, no pages and no pointer events.
 *
 * All rings sit on one shaft. The shaft's place `at` is counted in words: 12 is the thirteenth word at the top, 12.5 lies between two.
 * Each ring says how its own rim lies on the shaft, in units that it is free to choose (words, landmarks, areas), and how long one unit is in pixels.
 * Turning any ring turns the shaft, and with it all the others, each in its own ratio.
 *
 *   const wheel = new Wheel(start, [words, landmarks, areas], { calm });
 *   words.size = 520;                       pixels along the rim for one unit; may change (zoom), but never on the ring that `held` names
 *   const was = wheel.grab(1, along, time)  a hand takes ring 1. True if it was running: then this press only catches it and must press nothing
 *   wheel.drag(along, time)                 the point it took stays under it
 *   wheel.release(time)                     it goes on with exactly the hand's speed. `rest` names the word where it will stop
 *   wheel.nudge(0, pixels, time)            a trackpad: one to one, nothing on top
 *   wheel.notch(1, 1, time)                 a mouse wheel: one notch, one unit of that ring
 *   wheel.fly(40, time)                     to a word, the short way that the caller chose
 *   wheel.push(-1..1)                       keys and sticks, in every picture, 0 when nothing is pushed
 *   wheel.push(1, pace)                     the same with a pace of its own
 *   wheel.coast({ to, way }, time)          lets go of that: it runs out as after a throw, at least as far as `to`
 *   wheel.tick(time)                        once in every picture, before reading `at`
 *
 * `along` is the pointer's angle around the middle of the wheels times the radius of the ring, in pixels, and grows to the right.
 * `time` is in milliseconds on the clock of `event.timeStamp` and requestAnimationFrame.
 */
export interface Ring {
  /** How long one unit is on the rim, in pixels. */
  size: number;
  /** Which unit is at the top when the shaft stands there. It rises steadily, also past the end of a round. */
  of(at: number): number;
  /** The other way around. */
  back(unit: number): number;
  /** It has only one place, 0, and comes back there from wherever something moves it. */
  isStill?: boolean;
}
/** The ring that carries the words themselves. */
export const plain = (size: number): Ring => ({ size, of: (at) => at, back: (unit) => unit });
/** A ring whose units hold different numbers of words. `ends[k]` is the word after the last of unit k, and `lengths[k]` how long the unit is on the rim, 1 by default. */
export function uneven(ends: number[], size: number, lengths: number[] = ends.map(() => 1)): Ring {
  const words = [0, ...ends];
  const rim = [0];
  for (const length of lengths) rim.push(rim.at(-1)! + length);
  const map = (from: number[], to: number[]) => (value: number, by: number, back: number) => {
    const [all, allTo] = [from.at(-1)!, to.at(-1)!];
    const own = value + by;
    const rounds = Math.floor(own / all);
    const rest = own - rounds * all;
    let [low, high] = [0, from.length - 1];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (from[middle]! <= rest) low = middle;
      else high = middle;
    }
    return rounds * allTo + to[low]! + ((rest - from[low]!) / (from[high]! - from[low]!)) * (to[high]! - to[low]!) - back;
  };
  const [forth, home] = [map(words, rim), map(rim, words)];
  // A word covers the shaft from half a word before it to half a word after it.
  return { size, of: (at) => forth(at, 0.5, 0), back: (unit) => home(unit, 0, 0.5) };
}

/** How long a throw carries, in seconds of its first speed. A run lasts four times as long, and most of it is over after two. */
const CARRY = 0.72;
/** The same after a key or stick is let go: it brakes. */
const BRAKE = 0.17;
/** Seconds that a push of a button takes at least until it has run out. */
const COASTS = 0.9;
/** Seconds until a ring that has only one place is back there. */
const COMES_BACK = 0.6;
/** Below this many pixels a second nobody threw anything. */
const STILL = 26;
/** Below this a word that lies just behind may still catch. */
const SLOW = 150;

/** How something pushes: how many units a second it begins with, how many it comes to, and after how many seconds. */
export interface Pace {
  from: number;
  to: number;
  takes: number;
}

/** From a place and a speed to another place and rest, in one movement whose speed never jumps and that arrives without a jolt. */
interface Run {
  ring: number;
  from: number;
  way: number;
  bend: number;
  start: number;
  takes: number;
  to: number;
}

export class Wheel {
  at: number;
  /** In words a second, as it is seen. */
  speed = 0;
  /** Which ring a hand holds, or -1. */
  held = -1;
  rings: Ring[];
  readonly calm: boolean;
  /** Pushed keys run up to so many words a second. */
  fastest = 46;
  #run: Run | null = null;
  #hand: { along: number; unit: number; size: number; since: number; carry: number; seen: [time: number, unit: number][] } | null = null;
  #nudgedAt = -1;
  #push = 0;
  #pushed = 0;
  #pace: Pace | null = null;
  /** So fast it ran already when somebody with a pace of their own pushed it on. It gets no slower for that. */
  #had = 0;
  #last = -1;
  #lastAt: number;
  constructor(at: number, rings: Ring[], { calm = false } = {}) {
    [this.at, this.#lastAt, this.rings, this.calm] = [at, at, rings, calm];
  }
  /** The word where it stops, known from the moment it is let go. */
  get rest(): number {
    return this.#run ? this.#run.to : Math.round(this.at);
  }
  get isRunning(): boolean {
    return this.#run !== null || this.#push !== 0;
  }
  /** A key or a stick turns it, so nobody knows yet where it will stop. */
  get isPushed(): boolean {
    return this.#push !== 0 || this.#drive !== 0;
  }
  /** Seconds until it stands. */
  left(now: number): number {
    return this.#run ? Math.max(0, this.#run.start / 1000 + this.#run.takes - now / 1000) : 0;
  }

  grab(ring: number, along: number, now: number): boolean {
    const { size } = this.rings[ring]!;
    this.#follow(now);
    const wasFast = this.#run !== null && Math.abs(this.#speedAt(now)) * this.rings[0]!.size > 60;
    const unit = this.rings[ring]!.of(this.at);
    this.#hand = { along, unit, size, since: now, carry: this.#speedOn(ring, now), seen: [[now, unit]] };
    [this.held, this.#run, this.#push, this.#drive, this.#nudgedAt] = [ring, null, 0, 0, -1];
    return wasFast;
  }
  drag(along: number, now: number) {
    const hand = this.#hand;
    if (!hand) return;
    const unit = hand.unit - (along - hand.along) / hand.size;
    this.at = this.rings[this.held]!.back(unit);
    hand.seen.push([now, unit]);
    while (hand.seen.length > 3 && now - hand.seen[0]![0] > 100) hand.seen.shift();
  }
  release(now: number, throws = true) {
    const hand = this.#hand;
    if (!hand) return;
    const ring = this.held;
    let speed = throws ? speedOf(hand.seen, now) : 0;
    [this.#hand, this.held] = [null, -1];
    // Whoever throws again right after catching it adds to the first throw: it starts with the hand's speed, too, and carries further.
    const more = now - hand.since < 420 && hand.carry * speed > 0 ? hand.carry * 0.85 : 0;
    if (Math.abs(speed) * hand.size < STILL * 0.2) speed = 0;
    this.#letGo(ring, speed, CARRY, more, now);
  }
  nudge(ring: number, pixels: number, now: number) {
    if (this.#hand) return;
    this.#follow(now);
    const own = this.rings[ring]!;
    this.at = own.back(own.of(this.at) + pixels / own.size);
    [this.#run, this.#nudgedAt] = [null, now];
  }
  notch(ring: number, by: number, now: number) {
    if (this.#hand) return;
    const own = this.rings[ring]!;
    const next = ring === 0 ? this.rest + by : Math.round(own.back(Math.floor(own.of(this.rest)) + by + 0.5));
    this.#go(0, next, now, 0.3 + 0.13 * Math.sqrt(Math.min(40, Math.abs(next - this.at))));
  }
  fly(to: number, now: number) {
    if (this.#hand) return;
    this.#go(0, Math.round(to), now, 0.42 + 0.2 * Math.log2(1 + Math.abs(to - this.at)));
  }
  push(by: number, pace: Pace | null = null) {
    if (this.#hand) return;
    if (by !== 0 && this.#push === 0) [this.#pushed, this.#pace, this.#had] = [0, pace, 0];
    this.#push = by;
  }
  coast({ to, way }: { to: number; way: 1 | -1 }, now: number) {
    if (this.#hand) return;
    this.#follow(now);
    const speed = this.#speedAt(now);
    [this.#push, this.#drive] = [0, 0];
    if ((this.at + speed * CARRY - to) * way > 0) return this.#letGo(0, speed, CARRY, 0, now);
    this.#go(0, to, now, COASTS + 0.1 * Math.min(12, Math.abs(to - this.at)), speed);
  }
  tick(now: number) {
    const since = this.#last < 0 ? 0 : Math.min(60, Math.max(0, now - this.#last)) / 1000;
    if (this.#push !== 0 || this.#drive !== 0) {
      if (this.#push !== 0) {
        const way = Math.sign(this.#push);
        if (this.#drive === 0) {
          this.#drive = this.#speedAt(now) || way * (this.#pace ? 0.01 : 0.5);
          this.#had = this.#pace ? Math.max(0, this.#drive * way) : 0;
        }
        this.#pushed += since;
        const { from, to, takes } = this.#pace ?? { from: 4.5, to: this.fastest, takes: 2 };
        const strong = Math.abs(this.#push) ** 1.7;
        const goal = way * Math.max(this.#had, strong * (from + (to - from) * Math.min(1, this.#pushed / takes) ** 2));
        this.#drive += (goal - this.#drive) * (1 - Math.exp(-since / 0.11));
        this.at = this.rings[0]!.back(this.rings[0]!.of(this.at) + this.#drive * since);
        this.#run = null;
      } else {
        const speed = this.#drive;
        this.#drive = 0;
        this.#letGo(0, speed, BRAKE, 0, now);
      }
    } else {
      this.#follow(now);
      // A trackpad already sends its own momentum. When nothing more comes, the nearest word draws it in.
      if (this.#nudgedAt >= 0 && now - this.#nudgedAt > 130) {
        this.#nudgedAt = -1;
        this.#go(0, Math.round(this.at), now, this.#settles(0, Math.round(this.at)) * 1.25);
      }
    }
    if (since > 0) this.speed = (this.at - this.#lastAt) / since;
    [this.#last, this.#lastAt] = [now, this.at];
  }
  /** Moves the shaft without turning it, when other words were put on it. */
  put(at: number) {
    [this.at, this.#lastAt, this.#run, this.#drive, this.#nudgedAt] = [at, at, null, 0, -1];
    if (this.#hand) this.#hand.unit = this.rings[this.held]!.of(at);
  }

  /** The shaft goes on from another word as if it had always been there: whatever it does, and what a hand does to it, stays the same. */
  skip(by: number) {
    const [hand, run] = [this.#hand, this.#run];
    const at = this.at;
    [this.at, this.#lastAt] = [at + by, this.#lastAt + by];
    const further = (ring: number) => this.rings[ring]!.of(at + by) - this.rings[ring]!.of(at);
    if (run) {
      run.from += further(run.ring);
      run.to += by;
      run.way = this.rings[run.ring]!.of(run.to) - run.from;
    }
    if (!hand) return;
    for (const one of hand.seen) one[1] += further(this.held);
    // It counts from there now, as after `put`.
    hand.unit = this.rings[this.held]!.of(this.at);
  }

  #drive = 0;
  #follow(now: number) {
    const run = this.#run;
    if (!run) return;
    const t = Math.min(1, Math.max(0, (now - run.start) / 1000 / run.takes));
    if (t === 1) [this.at, this.#run] = [run.to, null];
    else this.at = this.rings[run.ring]!.back(run.from + run.way * (1 - place(1 - t, run.bend)));
  }
  /** In units of that ring a second. */
  #speedOn(ring: number, now: number): number {
    if (this.#drive !== 0) return this.#across(0, ring, this.#drive);
    const run = this.#run;
    if (!run) return 0;
    const left = 1 - Math.min(1, Math.max(0, (now - run.start) / 1000 / run.takes));
    return this.#across(run.ring, ring, ((run.way * left * left) / run.takes) * (3 * (1 - run.bend) + 4 * run.bend * left));
  }
  #speedAt(now: number): number {
    const own = this.rings[0]!;
    return this.#speedOn(0, now) * (own.back(own.of(this.at) + 0.01) - own.back(own.of(this.at) - 0.01)) * 50;
  }
  #across(from: number, to: number, speed: number): number {
    if (from === to) return speed;
    const [a, b] = [this.rings[from]!, this.rings[to]!];
    const unit = a.of(this.at);
    return ((b.of(a.back(unit + 0.005)) - b.of(a.back(unit - 0.005))) / 0.01) * speed;
  }
  /** How long a wheel that almost stands needs to the next word. */
  #settles(ring: number, to: number): number {
    const own = this.rings[ring]!;
    return 0.45 + 0.7 * Math.sqrt(Math.min(1, (Math.abs(own.of(to) - own.of(this.at)) * own.size) / 260));
  }
  #letGo(ring: number, speed: number, carry: number, more: number, now: number) {
    const own = this.rings[ring]!;
    const unit = own.of(this.at);
    const fast = Math.abs(speed) * own.size;
    const natural = Math.round(own.back(unit + (speed + more) * carry));
    const way = Math.sign(speed);
    if (fast < STILL) return this.#go(ring, Math.round(this.at), now, this.#settles(ring, Math.round(this.at)), speed);
    const wayTo = (to: number) => (own.of(to) - unit) * way;
    let to = natural;
    if (fast > SLOW || wayTo(to) > 0) {
      // Always onwards, and far enough to run out instead of being stopped.
      while (wayTo(to) <= 0 || (4 * wayTo(to)) / Math.abs(speed) < 0.3) to += way;
    } else return this.#go(ring, to, now, this.#settles(ring, to), speed);
    const longest = Math.min(3.4, 1.5 + 0.7 * Math.abs(to - this.at)) + (more ? 1.2 : 0);
    this.#go(ring, to, now, Math.min((4 * wayTo(to)) / Math.abs(speed), longest), speed);
  }
  #go(ring: number, to: number, now: number, takes: number, speed = this.#speedOn(ring, now)) {
    this.#follow(now);
    const own = this.rings[ring]!;
    if (own.isStill) [to, takes] = [0, Math.min(takes, COMES_BACK)];
    const from = own.of(this.at);
    const way = own.of(to) - from;
    [this.#nudgedAt, this.#push, this.#drive] = [-1, 0, 0];
    if (this.calm || Math.abs(way) * own.size < 0.05) {
      [this.at, this.#run] = [to, null];
      return;
    }
    // Faster than this it would overshoot.
    if (speed * way > 0) takes = Math.min(takes, (4 * way) / speed);
    this.#run = { ring, from, way, bend: (speed * takes) / way - 3, start: now, takes, to };
  }
}
/** What is left of the way, with `left` of the time. At 1 it falls as the fourth power, as a wheel that runs out does. */
const place = (left: number, bend: number) => left ** 3 * (1 - bend + bend * left);

/** The hand's speed at the moment it lets go: a line through what it did last. */
function speedOf(seen: [time: number, unit: number][], now: number): number {
  const last = seen.at(-1)!;
  if (now - last[0] > 70) return 0;
  // Events may come in bunches, so it takes at least three moments and 36 milliseconds.
  let from = seen.length - 1;
  while (from > 0 && (last[0] - seen[from]![0] < 36 || seen.length - from < 3) && last[0] - seen[from - 1]![0] < 90) from -= 1;
  const own = seen.slice(from);
  if (own.length < 2) return 0;
  const middle = (k: 0 | 1) => own.reduce((sum, one) => sum + one[k], 0) / own.length;
  const [t, u] = [middle(0), middle(1)];
  const [up, down] = [own.reduce((sum, [time, unit]) => sum + (time - t) * (unit - u), 0), own.reduce((sum, [time]) => sum + (time - t) ** 2, 0)];
  return down < 1 ? 0 : (up / down) * 1000;
}
