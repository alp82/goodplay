import { Die } from "./die.ts";
import { colorOf } from "./draw-words.ts";
import { Light, type Path } from "./light.ts";
import { WHEELS } from "./groups.ts";
import { Lot } from "./lot.ts";
import type { Color } from "./paint/looks.ts";
import { clamp, type Play, smooth } from "./play.ts";
import { Reel } from "./reel.ts";
import type { Round } from "./round.ts";
import type { Wheel } from "./wheel.ts";
import type { Place } from "./groups.ts";

type Ring = 0 | 1 | 2;
const AREAS = ["mood", "action", "brains", "building", "story", "world"] as const;
const FACE: Record<Place, number> = { mood: 0, action: 1, brains: 2, building: 3, story: 4, world: 5, good: 0 };
/** Seconds after the last wheel until nothing swings any more. */
const REST = 1.25;
const WARM: Color = [0.86, 0.78, 1];
const some = (from: number, to: number) => from + Math.random() * (to - from);

/** A wheel that the die has thrown: where it is, in its own units, how fast, in pixels a second, and where it goes. */
interface Thrown {
  reel: Reel;
  at: number;
  speed: number;
  aim: number;
  hasTurned: boolean;
  isRested: boolean;
}
/** A single wheel that is thrown: the games of a wall. Few games have no room to run, so they only rock. */
interface Roll {
  wheel: Wheel;
  area: Place;
  since: number;
  reel: Reel | null;
  aim: number;
  end: number;
  rocks: number;
  at: number;
  hasLanded: boolean;
}

/**
 * The die throws all wheels at once. Each has its own speed and way around, and they come to rest one after the other, from the innermost to the outermost.
 *
 *   spin.throw(now)             throws, also in the middle of a throw: every wheel goes on from where it is and as fast as it was
 *   spin.roll(now, wheel, …)    throws a wall of games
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
  #since = 0;
  #isOn = false;
  /** The word that it brings, and whether it lies there already. */
  #k = -1;
  #hasLanded = false;
  #roll: Roll | null = null;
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
    const rest = (): Thrown => ({ reel: new Reel(), at: 0, speed: 0, aim: 0, hasTurned: false, isRested: false });
    this.#thrown = [rest(), rest(), rest()];
  }
  get isRunning(): boolean {
    return this.#isOn || this.#blink !== null || this.#roll !== null;
  }

  throw(now: number): void {
    const round = this.#round;
    const { look, wheel, words } = round;
    const k = this.#lot.draw();
    const { area } = words[k]!;
    [this.#k, this.#hasLanded, this.#roll] = [k, false, null];
    round.loose();
    round.point(-1, now);
    if (this.#play.calm) {
      this.die.throw(FACE[area], colorOf(area), 0, true);
      const land = () => {
        wheel.put(k);
        this.#lands(now);
      };
      this.#blink = { since: now, then: land };
      return;
    }
    const isFar = look.z < WHEELS - 0.6;
    const more = isFar ? 0.5 : 0;
    const { s } = look;
    // How long each runs, how long its last notch is, and how far it should go.
    const plans = [
      { end: some(2.12, 2.42) + more, notch: isFar ? 128 * s : Math.min(round.pitch, 330 * s), far: some(6200, 7600) * s },
      { end: some(1.56, 1.76) + more, notch: 170 * s, far: some(3600, 4600) * s },
      { end: some(1, 1.2) + more, notch: 190 * s, far: some(2100, 2700) * s },
    ] as const;
    const way = Math.random() < 0.5 ? 1 : -1;
    for (const ring of [0, 1, 2] as const) {
      const { end, notch, far } = plans[ring];
      this.#throwOne(ring, { way: ring === 1 ? (-way as 1 | -1) : way, end, notch, far: far * (this.#play.isPhone ? 0.72 : 1), isFar });
    }
    [this.#isOn, this.#since] = [true, now];
    this.#passed = Math.round(wheel.at);
    this.#tell("thrown", area);
    this.die.throw(FACE[area], colorOf(area), plans[2].end, false);
  }

  /** The one in the middle goes the other way around. */
  #throwOne(ring: Ring, { way, end, notch, far, isFar }: { way: 1 | -1; end: number; notch: number; far: number; isFar: boolean }): void {
    const round = this.#round;
    const own = round.wheel.rings[ring]!;
    const thrown = this.#thrown[ring];
    const at = ring === 0 ? round.wheel.at : own.of(round.wheel.at) + round.slip[ring - 1]!;
    const speed = this.#isOn ? thrown.speed : ring === 0 ? round.wheel.speed * own.size : 0;
    const aim = ring === 0 ? this.#k : own.of(this.#k);
    const up = isFar ? 0.4 : 0.24;
    const plan = { speed, far, end, notch, up, turns: isFar ? 0.62 : up + 0.05 };
    if (ring > 0) {
      // Around as often as it takes, if that comes close to what it should be.
      const all = round.round(ring);
      const rest = (((way * (aim - at)) % all) + all) % all;
      const whole = (rest + Math.max(0, Math.round((far / own.size - rest) / all)) * all) * own.size;
      if (whole > far * 0.7 && whole < far * 1.5) [plan.far, plan.turns] = [whole, 0];
    }
    thrown.reel.set(way, plan);
    Object.assign(thrown, { at, speed, aim, isRested: false, hasTurned: false });
  }

  /** Throws one wheel that isn't the planet's own. `reach` is how far it can be rolled to each side. */
  roll(now: number, wheel: Wheel, area: Place, reach = Infinity): void {
    const { calm, isPhone } = this.#play;
    if (this.#isOn) this.stop(now, false);
    const { size } = wheel.rings[0]!;
    const { s } = this.#round.look;
    const { at } = wheel;
    let way: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
    let aim = Math.round(at + (way * some(5600, 7200) * s * (isPhone ? 0.72 : 1)) / size);
    if (reach < Infinity) {
      const free = Array.from({ length: 2 * reach + 1 }, (_, k) => k - reach).filter((k) => Math.abs(k - at) > 0.6);
      aim = free[Math.floor(Math.random() * free.length)] ?? 0;
      way = aim < at ? -1 : 1;
    }
    const far = Math.abs(aim - at) * size;
    const reel = far > 1400 * s && !calm ? new Reel() : null;
    const end = calm ? 0.16 : reel ? some(1.7, 2) : 0.75;
    // Its last notch is a small one, however wide a step of it is.
    reel?.set(way, { speed: wheel.speed * size, far, end, notch: Math.min(size, 150 * s), up: 0.24, turns: 0 });
    this.#roll = { wheel, area, since: now, reel, aim, end, rocks: far === 0 ? 0.32 * way : 0, at, hasLanded: false };
    if (calm) this.#blink = { since: now, then: () => wheel.put(aim) };
    else if (!reel && far > 0) wheel.fly(aim, now);
    this.#tell("thrown", area);
    this.die.throw(FACE[area], colorOf(area), calm ? 0 : end, calm);
  }

  #tell(what: "thrown" | "landed", area: Place, word?: number): void {
    const { x, y } = this.die;
    this.#play.moments.tell({ what, at: { x, y }, area, ...(word === undefined ? {} : { word }) });
  }

  #rolls(now: number): void {
    const own = this.#roll;
    if (!own) return;
    const { wheel, reel, aim, at, area, rocks, end } = own;
    const t = (now - own.since) / 1000;
    if (reel) wheel.put(at + ((aim - at) * reel.gone(t)) / reel.far);
    else if (rocks !== 0 && !this.#play.calm) wheel.put(at + rocks * Math.sin(t * 9) * Math.exp(-t * 3.4));
    if (t > end + 0.05 && !own.hasLanded) {
      own.hasLanded = true;
      this.die.flash();
      this.#tell("landed", area);
    }
    if (t < end + (reel ? 0.75 : 0.4)) return;
    if (reel || rocks !== 0) wheel.put(aim);
    this.#roll = null;
  }

  /** Lets go of the wheels. The two inner ones find back to the shaft by themselves. */
  stop(now: number, isHand = true): boolean {
    if (this.#roll) {
      const { wheel, hasLanded, reel, aim } = this.#roll;
      this.#roll = null;
      if (!isHand && reel) wheel.fly(hasLanded ? aim : Math.round(wheel.at + wheel.speed * 0.12), now);
      return !hasLanded;
    }
    if (!this.#isOn) return false;
    this.#isOn = false;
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

  tick(now: number, since: number): void {
    const s = since / 1000;
    this.#rolls(now);
    if (this.#blink) {
      const t = now - this.#blink.since;
      if (t > 160) {
        this.#blink.then?.();
        this.#blink.then = null;
      }
      if (t > 420) this.#blink = null;
    }
    if (this.#isOn) this.#turns(now, s);
    else this.#findsBack(s);
    this.#ticks *= Math.exp(-s / 0.09);
    this.die.tick(since);
  }

  #turns(now: number, s: number): void {
    const round = this.#round;
    const { wheel, slip } = round;
    const t = (now - this.#since) / 1000;
    for (const ring of [2, 1, 0] as const) {
      const thrown = this.#thrown[ring];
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
    const here = Math.round(wheel.at);
    if (here !== this.#passed && t > 0.5) this.#ticks = 1;
    this.#passed = here;
    if (!this.#hasLanded && t > words.reel.end + 0.1) this.#lands(now);
    if (t <= words.reel.end + REST) return;
    this.#isOn = false;
    wheel.put(words.aim);
    [slip[0], slip[1]] = [0, 0];
  }

  #moves(ring: Ring, thrown: Thrown, t: number, s: number): void {
    const round = this.#round;
    const { size } = round.wheel.rings[ring]!;
    const { reel } = thrown;
    const gone = reel.gone(t);
    const by = gone - reel.gone(t - s);
    thrown.speed = s > 0 ? (reel.way * by) / s : 0;
    if (t < reel.turns) {
      // It only runs. Far away the whole planet turns, and never so fast that one loses it.
      thrown.at += (reel.way * (ring === 0 ? Math.min(by, round.look.long * 1.15 * s) : by)) / size;
      return;
    }
    let at = thrown.aim - (reel.way * (reel.far - gone)) / size;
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
      for (const way of [1, -1]) light.line(this.#edge(0, way), 0.12, 0, { color: WARM, alpha: this.#ticks * (0.25 + 0.75 * slow) * alpha, wide: 34 * s, core: 2.2 * s });
    }
    while (this.#glints.length > 0 && now - this.#glints[0]!.since > 1200) this.#glints.shift();
    const runs = (v: number) => 1 - (1 - clamp(v, 0, 1)) ** 2.6;
    for (const { since, ring, color } of this.#glints) {
      const isWord = ring === 0;
      const t = (now - since) / (isWord ? 900 : 620);
      const reach = isWord ? 1.15 : 0.62;
      for (const way of [1, -1]) light.line(this.#edge(ring, way), runs((t - 0.24) / 1.05) * reach, runs(t) * reach, { color, alpha: alpha * (1 - smooth(0.55, 1.2, t)), wide: (isWord ? 46 : 26) * s, core: (isWord ? 2.6 : 1.8) * s });
    }
    light.put();
  }
  /** From the top of a wheel to the side of the window. */
  #edge(ring: Ring, way: number): Path {
    const round = this.#round;
    const { r, lands, areas } = round.look;
    const far = way * Math.min(Math.PI, Math.asin(Math.min(0.98, this.#play.wide / 2 / r)));
    const down = ring === 0 ? 0 : ring === 1 ? lands[0] : areas[0];
    return (t, out) => {
      const { x, y } = round.spotAt(t * far, -down);
      [out.x, out.y] = [x, y];
    };
  }
  /** How dark the picture is, for whoever wants less movement. */
  dark(now: number): number {
    if (!this.#blink) return 0;
    const t = now - this.#blink.since;
    return t < 160 ? smooth(0, 160, t) : 1 - smooth(160, 420, t);
  }
}
