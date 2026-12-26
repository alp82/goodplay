import { Die } from "./die.ts";
import { colorOf } from "./draw-words.ts";
import { edgeOf } from "./edge.ts";
import { Light } from "./light.ts";
import { WHEELS } from "./groups.ts";
import { Lot } from "./lot.ts";
import type { Color } from "./paint/looks.ts";
import { clamp, type Play, smooth } from "./play.ts";
import { Reel } from "./reel.ts";
import type { Round } from "./round.ts";
import type { Way } from "./seam.ts";
import type { Place } from "./groups.ts";

type Ring = 0 | 1 | 2;
const AREAS = ["mood", "action", "brains", "building", "story", "world"] as const;
const FACE: Record<Place, number> = { mood: 0, action: 1, brains: 2, building: 3, story: 4, world: 5, good: 0 };
/** Seconds after the last wheel until nothing swings any more. */
const REST = 1.25;
/** Seconds after the wheel of the words until its word counts as being there, and how far that one still swings at most, in words. Further would be its neighbor. */
const [LANDS, SWINGS] = [0.1, 0.4];
const WARM: Color = [0.86, 0.78, 1];
/** On the way in from the whole planet it turns at least so much of a round, and its last notch is so many words long. */
const [ROUND, LAST] = [0.45, 1.1];
/** From wall to wall it passes at least and at most so many, and one that runs faster than this, in pixels a second, runs on that way. */
const [LEAST, MOST, RUNS] = [3, 5, 200];
const some = (from: number, to: number) => from + Math.random() * (to - from);

/** A wheel that the die has thrown: where it is, in its own units, how fast, in pixels a second, and where it goes. */
interface Thrown {
  reel: Reel;
  start: number;
  at: number;
  speed: number;
  aim: number;
  hasTurned: boolean;
  isRested: boolean;
}
/** How long a wheel runs, how long its last notch is, and how far it should go. */
interface Plan {
  end: number;
  notch: number;
  far: number;
}
/**
 * The die throws all wheels at once. Each has its own speed and way around, and they come to rest one after the other, from the innermost to the outermost.
 *
 *   spin.throw(now)             throws, also in the middle of a throw: every wheel goes on from where it is and as fast as it was
 *   spin.throw(now, { isWall }) the same before a wall, where one word fills the window: a few walls stream past, and the last one is that of the word. Gives the words that are going to be seen
 *   spin.throw(now, { dives })  the same on the way from the whole planet to its columns: `dives` goes there, and both come to rest together
 *   spin.stop(now)              a hand takes the wheels. True if they were running: then this press only catches them
 *   spin.tick(now, since)       after the wheel's own tick, and before that of the round
 */
export class Spin {
  readonly #play: Play;
  readonly #round: Round;
  readonly #lot: Lot;
  readonly light: Light;
  readonly die: Die;
  readonly #thrown: [Thrown, Thrown, Thrown];
  #isOn = false;
  /** The word that it brings, and whether it lies there already. */
  #k = -1;
  #hasLanded = false;
  /** From wall to wall: how many words it is to that of the new one, and whether that one has its place there already. */
  #road: { long: number; isJoined: boolean } | null = null;
  /** From the whole planet to its columns: the place where it began. Words get twenty times as wide on that way, so it counts in parts of it and not in pixels. */
  #dive: number | null = null;
  /** How many places the wheel had left out in the last picture. */
  #skipped = 0;
  #passed = 0;
  /** How bright the light at the top still is from the last word that passed. */
  #ticks = 0;
  /** Light that runs along the edge of a wheel that has come to rest. */
  readonly #glints: { since: number; ring: Ring; color: Color }[] = [];
  /** With less movement the picture goes dark, and comes back somewhere else. */
  #blink: { since: number; then: (() => void) | null } | null = null;

  constructor(play: Play, round: Round) {
    [this.#play, this.#round, this.#lot, this.light] = [play, round, new Lot(round), new Light(play.glass)];
    this.die = new Die(play.glass, AREAS.map(colorOf), 5);
    const rest = (): Thrown => ({ reel: new Reel(), start: 0, at: 0, speed: 0, aim: 0, hasTurned: false, isRested: false });
    this.#thrown = [rest(), rest(), rest()];
  }
  get isRunning(): boolean {
    return this.#isOn || this.#blink !== null;
  }
  /** It is on the way, and the word that it brings isn't there yet. */
  get isOnWay(): boolean {
    return (this.#isOn || this.#blink !== null) && !this.#hasLanded;
  }

  throw(now: number, { isWall = false, dives = null }: { isWall?: boolean; dives?: (() => void) | null } = {}): number[] {
    const round = this.#round;
    const { look, wheel, words } = round;
    const k = this.#lot.draw();
    const { area } = words[k]!;
    [this.#k, this.#hasLanded] = [k, false];
    round.thrown = k;
    round.loose();
    round.point(-1, now);
    if (this.#play.calm) {
      this.die.throw(FACE[area], colorOf(area), 0, true);
      const land = () => {
        dives?.();
        wheel.put(this.#k);
        this.#lands(now);
        round.thrown = null;
      };
      this.#blink = { since: now, then: land };
      return [k];
    }
    const isFar = look.z < WHEELS - 0.6;
    const more = isFar ? 0.5 : 0;
    const { s } = look;
    const plans = [
      this.#planned(isFar),
      { end: some(1.56, 1.76) + more, notch: 170 * s, far: some(3600, 4600) * s },
      { end: some(1, 1.2) + more, notch: 190 * s, far: some(2100, 2700) * s },
    ] as const;
    const way = isWall ? this.#wallWay() : Math.random() < 0.5 ? 1 : -1;
    for (const ring of [0, 1, 2] as const) {
      const { end, notch, far } = plans[ring];
      this.#throwOne(ring, now, { way: ring === 1 ? (-way as Way) : way, end, notch, far, isFar });
    }
    [this.#road, this.#dive] = [null, null];
    if (dives) this.#divesTo(k, way, now);
    dives?.();
    const seen = isWall ? this.#goesTo(way, now) : [k];
    [this.#isOn, this.#skipped] = [true, round.skipped];
    this.#passed = Math.round(wheel.at);
    this.#tell("thrown", area);
    this.die.throw(FACE[area], colorOf(area), plans[2].end, false);
    return seen;
  }
  /** Other words have games now. What the die was bringing comes by the short way, or the closest that is left. */
  changes(now: number, change: () => (k: number) => number): void {
    const { isOnWay } = this;
    if (this.#isOn) this.stop(now, false);
    this.#k = change()(this.#k);
    if (isOnWay && this.#blink) this.#round.thrown = this.#k;
    else if (isOnWay) this.#round.wheel.fly(this.#round.short(this.#k), now);
  }
  /** The way of the words themselves. */
  #planned(isFar: boolean): Plan {
    const { pitch, look: { s } } = this.#round;
    return { end: some(2.12, 2.42) + (isFar ? 0.5 : 0), notch: isFar ? 128 * s : Math.min(pitch, 330 * s), far: some(6200, 7600) * s };
  }

  /** The whole planet turns that way until the word is before one, however near one is by then. */
  #divesTo(k: number, way: Way, now: number): void {
    const { wheel, n } = this.#round;
    const [thrown] = this.#thrown;
    const { size } = wheel.rings[0]!;
    const rest = (((way * (k - wheel.at)) % n) + n) % n;
    const long = rest < n * ROUND ? rest + n : rest;
    [this.#dive, thrown.at] = [wheel.at, wheel.at];
    thrown.reel.set(way, { speed: thrown.speed, far: long * size, end: this.#planned(true).end, notch: LAST * size, up: 0.4, turns: 0 });
    Object.assign(thrown, { start: now, aim: Math.round(wheel.at + way * long), hasTurned: true });
  }

  // --- From wall to wall.
  /** On as it runs, or to the side where more games stream past. */
  #wallWay(): Way {
    const round = this.#round;
    const { size } = round.wheel.rings[0]!;
    const speed = this.#isOn ? this.#thrown[0].speed : round.wheel.speed * size;
    if (Math.abs(speed) > RUNS * round.look.s) return speed > 0 ? 1 : -1;
    // The word where one is would be a poor thing to pass.
    const least = (way: Way) => Math.min(...[1, 2, 3].map((far) => (round.wrap(this.#k - way * far) === round.center ? 0 : round.countOf(round.wrap(this.#k - way * far)))));
    const [on, back] = [Math.min(60, least(1)), Math.min(60, least(-1))];
    return on === back ? (Math.random() < 0.5 ? 1 : -1) : on > back ? 1 : -1;
  }
  /** The new word stands a few walls further on that way. Gives those that pass, and that one. */
  #goesTo(way: Way, now: number): number[] {
    const round = this.#round;
    const { wheel, seam } = round;
    const [thrown] = this.#thrown;
    const walls = clamp(Math.round(this.#planned(false).far / wheel.rings[0]!.size), LEAST, MOST);
    // What another throw has joined may still be in sight. It goes first.
    seam.isMeant = false;
    round.mends();
    thrown.at = wheel.at;
    const road = this.#runsTo(Math.round(wheel.at) + way * walls, way, now);
    this.#joins(now);
    return Array.from({ length: MOST }, (_, back) => (road.isJoined ? round.wordAt(thrown.aim - way * back) : round.wrap(this.#k - way * back)));
  }
  /** From where the words are and as fast as they run to that place. */
  #runsTo(aim: number, way: Way, now: number): { long: number; isJoined: boolean } {
    const { wheel, look: { s } } = this.#round;
    const [thrown] = this.#thrown;
    const { size } = wheel.rings[0]!;
    const long = Math.abs(aim - thrown.at);
    // The last notch is a small one, however wide a wall is.
    thrown.reel.set(way, { speed: thrown.speed, far: long * size, end: this.#planned(false).end, notch: Math.min(size, 150 * s), up: 0.24, turns: 0 });
    Object.assign(thrown, { start: now, aim, hasTurned: true });
    return (this.#road = { long, isJoined: false });
  }
  /** Behind a seam that nobody sees, that part of the round begins where the new word stands. */
  #joins(now: number): void {
    const round = this.#round;
    const [thrown] = this.#thrown;
    if (!this.#road || this.#road.isJoined || round.seam.isOn) return;
    const { way } = thrown.reel;
    const seam = round.seamAt(way);
    // On the way to the wall many words are still in sight. The new one stands behind all of them, with one of its own neighbors before it.
    if ((thrown.aim - seam) * way < 1) this.#runsTo(seam + way * 1.5, way, now);
    const by = round.short(this.#k, thrown.aim) - thrown.aim;
    // It may stand just there by itself.
    if (by !== 0) round.seam.join(seam, way, by);
    this.#road.isJoined = true;
  }
  /** Somebody goes away from the wall meanwhile. If the new word isn't there yet, the wheels go to it as they do from anywhere else. */
  #leavesWall(now: number, { isJoined }: { isJoined: boolean }): void {
    const round = this.#round;
    const { seam, wheel, tower } = round;
    const isPassed = isJoined && (!seam.isOn || seam.offAt(wheel.at) !== 0);
    seam.isMeant = false;
    // One that is in sight goes on for as long as the wall fills the sky. Then more words come into sight than belong together there.
    round.mends(tower.full < 0.9);
    if (isPassed || seam.isOn) return;
    this.#road = null;
    this.#throwOne(0, now, { way: this.#thrown[0].reel.way, ...this.#planned(false), isFar: false });
    // It has just begun from where the wheel stands now.
    [this.#skipped, this.#passed] = [round.skipped, Math.round(wheel.at)];
  }

  /** The one in the middle goes the other way around. */
  #throwOne(ring: Ring, now: number, { way, end, notch, far, isFar }: Plan & { way: Way; isFar: boolean }): void {
    const round = this.#round;
    const own = round.wheel.rings[ring]!;
    const thrown = this.#thrown[ring];
    const at = ring === 0 ? round.wheel.at : own.of(round.wheel.at) + round.slip[ring - 1]!;
    const speed = this.#isOn ? thrown.speed : ring === 0 ? round.wheel.speed * own.size : 0;
    const aim = ring === 0 ? this.#k : own.of(this.#k);
    const up = isFar ? 0.4 : 0.24;
    far *= this.#play.isPhone ? 0.72 : 1;
    const plan = { speed, far, end, notch, up, turns: isFar ? 0.62 : up + 0.05 };
    if (ring > 0) {
      // Around as often as it takes, if that comes close to what it should be.
      const all = round.round(ring);
      const rest = (((way * (aim - at)) % all) + all) % all;
      const whole = (rest + Math.max(0, Math.round((far / own.size - rest) / all)) * all) * own.size;
      if (whole > far * 0.7 && whole < far * 1.5) [plan.far, plan.turns] = [whole, 0];
    }
    thrown.reel.set(way, plan);
    Object.assign(thrown, { start: now, at, speed, aim, isRested: false, hasTurned: false });
  }

  #tell(what: "thrown" | "landed", area: Place, word?: number): void {
    const { x, y } = this.die;
    this.#play.moments.tell({ what, at: { x, y }, area, ...(word === undefined ? {} : { word }) });
  }

  /** Lets go of the wheels. The two inner ones find back to the shaft by themselves. */
  stop(now: number, isHand = true): boolean {
    if (!this.#isOn) return false;
    [this.#isOn, this.#road, this.#dive, this.#round.thrown] = [false, null, null, null];
    this.#round.seam.isMeant = false;
    const { wheel } = this.#round;
    const [words] = this.#thrown;
    // The word that lies there already only swings a little. That is nothing to catch: whoever presses it means it.
    if (!isHand) wheel.fly(Math.round(this.#hasLanded ? words.aim : wheel.at + (words.speed / wheel.rings[0]!.size) * 0.12), now);
    return !this.#hasLanded;
  }

  #lands(now: number): void {
    const round = this.#round;
    const { area } = round.words[this.#k]!;
    this.#hasLanded = true;
    this.#glint(0, now);
    this.#tell("landed", area, this.#k);
    // Its pictures are on their way before they are seen.
    for (const game of round.games(this.#k)) this.#play.glass.soon(game, 150);
  }
  #glint(ring: Ring, now: number): void {
    this.#glints.push({ since: now, ring, color: colorOf(this.#round.words[this.#k]!.area) });
  }

  tick(now: number, since: number, isWall = false): void {
    const s = since / 1000;
    if (this.#blink) {
      const t = now - this.#blink.since;
      if (t > 160) {
        this.#blink.then?.();
        this.#blink.then = null;
      }
      if (t > 420) this.#blink = null;
    }
    if (this.#isOn) {
      if (this.#road && !isWall) this.#leavesWall(now, this.#road);
      this.#follows(now);
      this.#turns(now, s);
    } else this.#findsBack(s);
    this.#ticks *= Math.exp(-s / 0.09);
    this.die.tick(since);
  }

  #turns(now: number, s: number): void {
    const round = this.#round;
    const { wheel, slip } = round;
    for (const ring of [2, 1, 0] as const) {
      const thrown = this.#thrown[ring];
      const t = (now - thrown.start) / 1000;
      this.#moves(ring, thrown, t, s);
      if (thrown.isRested || t <= thrown.reel.end + 0.05) continue;
      thrown.isRested = true;
      if (ring > 0) {
        this.#glint(ring, now);
        this.#play.moments.tell({ what: "rested", at: round.spotAt(0, round.radius(ring) - round.look.r), ring });
      }
      if (ring === 2) this.die.flash();
    }
    const [words, lands, areas] = this.#thrown;
    wheel.put(words.at);
    slip[0] = lands.at - wheel.rings[1]!.of(wheel.at);
    slip[1] = areas.at - wheel.rings[2]!.of(wheel.at);
    const t = (now - words.start) / 1000;
    const here = Math.round(wheel.at);
    if (here !== this.#passed && t > 0.5) this.#ticks = 1;
    this.#passed = here;
    if (!this.#hasLanded && t > words.reel.end + LANDS) this.#lands(now);
    if (t <= words.reel.end + REST) return;
    [this.#isOn, this.#road, this.#dive, round.thrown] = [false, null, null, null];
    wheel.put(words.aim);
    [slip[0], slip[1]] = [0, 0];
  }
  /** The wheel stands in another part of the round now, once the seam has gone. */
  #follows(now: number): void {
    const by = this.#round.skipped - this.#skipped;
    if (by !== 0) {
      const [words] = this.#thrown;
      words.at += by;
      words.aim += by;
      if (this.#dive !== null) this.#dive += by;
      this.#passed += by;
      this.#skipped += by;
    }
    this.#joins(now);
    // The seam of another throw is still in sight. Until it has gone this one runs on, or it would stop at a neighbor of its word.
    const [{ reel, start }] = this.#thrown;
    if (this.#road && !this.#road.isJoined && now - start > reel.end * 600) this.#runsTo(Math.round(this.#round.wheel.at) + reel.way * LEAST, reel.way, now);
  }

  #moves(ring: Ring, thrown: Thrown, t: number, s: number): void {
    const round = this.#round;
    const { size } = round.wheel.rings[ring]!;
    const { reel } = thrown;
    const gone = reel.gone(t);
    const by = gone - reel.gone(t - s);
    if (ring === 0 && this.#road) {
      // It counts in walls, so that it comes there whatever becomes of their size meanwhile.
      const at = thrown.aim - reel.way * this.#road.long * (1 - gone / reel.far);
      [thrown.speed, thrown.at] = [s > 0 ? ((at - thrown.at) * size) / s : 0, at];
      return;
    }
    if (ring === 0 && this.#dive !== null) {
      const [from, to] = [round.unit(this.#dive), round.unit(thrown.aim)];
      const at = round.back(to - (to - from) * (1 - gone / reel.far));
      [thrown.speed, thrown.at] = [s > 0 ? ((at - thrown.at) * size) / s : 0, at];
      return;
    }
    thrown.speed = s > 0 ? (reel.way * by) / s : 0;
    if (t < reel.turns) {
      // It only runs. Far away the whole planet turns, and never so fast that one loses it.
      thrown.at += (reel.way * (ring === 0 ? Math.min(by, round.look.long * 1.15 * s) : by)) / size;
      return;
    }
    const left = (reel.way * (reel.far - gone)) / size;
    // Where words are close together, as on the way from the columns, a swing would lead past more than one.
    let at = thrown.aim - (ring === 0 && t > reel.end + LANDS ? clamp(left, -SWINGS, SWINGS) : left);
    // At its fastest nobody can say which word flies by. That is when it goes over to the way that ends where it should.
    if (!thrown.hasTurned) {
      const all = round.round(ring);
      const rounds = Math.round((thrown.at - at) / all) * all;
      thrown.aim += rounds;
      at += rounds;
      thrown.hasTurned = true;
    }
    thrown.at = at;
  }

  /** What a hand stopped in the middle finds together again. */
  #findsBack(s: number): void {
    const { slip } = this.#round;
    for (const ring of [1, 2] as const) {
      const own = slip[ring - 1]!;
      if (own === 0) continue;
      const all = this.#round.round(ring);
      const left = (own - Math.round(own / all) * all) * Math.exp(-s / 0.09);
      slip[ring - 1] = Math.abs(left) < 0.02 ? 0 : left;
    }
  }

  /** The light on the wheels, after the names of the planet. */
  draw(now: number, alpha: number): void {
    const { look: { s } } = this.#round;
    const { light } = this;
    // A flash at the top for each word that passes, and light that runs along the edge of a wheel that has come to rest.
    if (this.#ticks > 0.02) {
      const slow = 1 - smooth(2600 * s, 6200 * s, Math.abs(this.#thrown[0].speed));
      for (const way of [1, -1]) light.line(edgeOf(this.#round, 0, way), 0.12, 0, { color: WARM, alpha: this.#ticks * (0.25 + 0.75 * slow) * alpha, wide: 34 * s, core: 2.2 * s });
    }
    while (this.#glints.length > 0 && now - this.#glints[0]!.since > 1200) this.#glints.shift();
    const runs = (v: number) => 1 - (1 - clamp(v, 0, 1)) ** 2.6;
    for (const { since, ring, color } of this.#glints) {
      const isWord = ring === 0;
      const t = (now - since) / (isWord ? 900 : 620);
      const reach = isWord ? 1.15 : 0.62;
      for (const way of [1, -1]) light.line(edgeOf(this.#round, ring, way), runs((t - 0.24) / 1.05) * reach, runs(t) * reach, { color, alpha: alpha * (1 - smooth(0.55, 1.2, t)), wide: (isWord ? 46 : 26) * s, core: (isWord ? 2.6 : 1.8) * s });
    }
    light.put();
  }
  /** How dark the picture is, for whoever wants less movement. */
  dark(now: number): number {
    if (!this.#blink) return 0;
    const t = now - this.#blink.since;
    return t < 160 ? smooth(0, 160, t) : 1 - smooth(160, 420, t);
  }
}
