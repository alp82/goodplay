import { type Beat, Levels, Spring } from "./levels.ts";
import { COLUMNS, OPEN, WALL, WHEELS } from "./groups.ts";
import { STOPS } from "./look.ts";
import type { Play, Point } from "./play.ts";
import type { Round } from "./round.ts";
import type { Side } from "./side.ts";
import type { Spin } from "./spin.ts";
import type { Walls } from "./walls.ts";

/** How long the way to a wall and from it takes, in parts of the way between any other two levels. */
const TO_WALL = 0.68;
/** Whoever travels past other levels takes this much longer for each. */
const PAST = 0.22;
/** The way from the whole planet takes so much longer when the die leads there, so that everything comes to rest at once. */
const DIVES = 1.5;
/** A pointer that hasn't moved further than this still means the same word, in pixels. */
const SAME = 14;
/** Without movement a hand that goes on gets the next level only after so many milliseconds. */
const PAUSE = 420;
/** On a phone: how long each way takes, in parts of the pace, and by how much two fingers go apart for one of them. */
const PHONE = { ways: [1.2, 1, 1, TO_WALL], grows: 1.65, isEven: true };

/** Coming nearer and going away: what stays under the hand, what stood where before, and the way straight in and straight out. Nothing here waits or is refused, and every new wish takes over from where everything is. */
export class Approach {
  readonly zoom: Levels;
  /** How far a hint leans towards the next level, or away from it. */
  lean = 0;
  /** Nearer than near: it only gives a little. */
  readonly give = new Spring();
  readonly #play: Play;
  readonly #round: Round;
  /** The same, on a phone. There each step knows itself what comes to stand where (`phone/seats.ts`). */
  readonly #side: Side | null;
  readonly #spin: Spin;
  readonly #walls: Walls;
  /** The word that somebody went towards. It stays meant for as long as the pointer stays where it is. */
  #aimed: { k: number; point: Point } | null = null;
  /** What stood where on each level before one went nearer. Whoever goes out again finds it there, unless a hand turned something. */
  readonly #stood = new Map<number, ReturnType<Round["stands"]>>();
  /** From where somebody went straight to the wall. Going back leads there. */
  #jumped: number | null = null;
  /** Between which levels and which way the wheel holds the planet. */
  #band = "";
  #asked = { now: -9999, by: 0 };
  #restedAt = 0;
  /** The level that everybody knows of. */
  #told: number;

  constructor(parts: { play: Play; round: Round; side: Side | null; spin: Spin; walls: Walls }, z: number) {
    [this.#play, this.#round, this.#side, this.#spin, this.#walls] = [parts.play, parts.round, parts.side, parts.spin, parts.walls];
    this.zoom = new Levels(z, { stops: STOPS, calm: this.#play.calm, ways: [1, 1, 1, TO_WALL], ...(this.#side ? PHONE : {}) });
    this.#told = this.zoom.level;
  }
  /** It rests where nobody can go further out. */
  get isWhole(): boolean {
    return this.zoom.to === 0 && !this.zoom.isMoving;
  }
  /** A hand up there has the games of the wall. */
  get isOnWall(): boolean {
    return this.zoom.to === WALL ? this.zoom.at > OPEN - 0.7 : this.zoom.at > OPEN + 0.7;
  }

  /** The pointer has moved, so whatever it meant may be something else now. */
  moved(at: Point | null): void {
    if (!at || (this.#aimed && Math.hypot(at.x - this.#aimed.point.x, at.y - this.#aimed.point.y) >= SAME)) this.#aimed = null;
  }
  /** A hand turned something, so nothing comes back to where it was. */
  turned(): void {
    this.#stood.clear();
    this.#jumped = null;
    this.#round.loose();
  }
  /** Whether a turn leads out first, because a tower is open or opens. */
  get isOnTower(): boolean {
    return this.zoom.to > WHEELS + 0.05 && Math.min(this.zoom.to, this.zoom.due) < OPEN + 1;
  }
  /** Every turn on the open tower leads out of it first and goes on there as one movement. Only the tower that one leaves closes on the way. */
  turnsOut(now: number): void {
    if (this.#play.calm) this.#play.blink();
    this.turned();
    this.#walls.comesBack(now);
    this.#round.tower.leaves(this.#round.center);
    this.zoom.go(WHEELS, 1);
  }
  #pointed(at: Point | null): number {
    const round = this.#round;
    if (!at || this.zoom.to > OPEN || round.isOnOpen(at)) return round.goal;
    if (this.#aimed && Math.hypot(at.x - this.#aimed.point.x, at.y - this.#aimed.point.y) < SAME) return this.#aimed.k;
    const below = round.under(at);
    return below?.what === "word" ? below.k : round.byTurn(at);
  }

  /** What stays where it is, or comes to the middle, while one goes nearer or further. */
  #hold(at: Point | null, isIn: boolean): void {
    const round = this.#round;
    const { zoom } = this;
    if (this.#side) return this.#follows(this.#side, at, isIn);
    const stands = (k: number | null) => isIn && this.#stood.set(zoom.to, round.stands(k));
    const whole = () => {
      stands(null);
      round.hold({ x: round.edge.x, y: round.edge.y + 10 });
    };
    if (!at) {
      if (zoom.at < 2) return whole();
      const k = zoom.to < 4 && isIn ? round.first(round.blocks[round.landAt[round.goal]!]!.land) : round.goal;
      stands(k);
      return round.bring(k);
    }
    if (zoom.to > 4 && isIn) {
      const k = this.#pointed(at);
      this.#aimed = { k, point: at };
      stands(k);
      return round.bring(k);
    }
    this.#aimed = null;
    // The middle of the planet belongs to the group that is named there.
    if (zoom.at < 2 && isIn && Math.hypot(at.x - round.look.x, at.y - round.look.y) < round.look.r * 0.4) return whole();
    const below = zoom.at > 2 ? round.under(at) : null;
    const k = below?.what === "word" ? below.k : null;
    if (k !== null) this.#aimed = { k, point: at };
    stands(k);
    round.hold(at, k);
  }

  /** On a phone what somebody points at comes to stand on the next step, and out again everything goes back to where it came from. */
  #follows(side: Side, at: Point | null, isIn: boolean): void {
    const { zoom } = this;
    const own = this.#stood.get(zoom.stops[Math.max(0, side.leaves(-1) - 1)]!);
    if (!isIn) return own ? side.bringBack(own) : side.turnsBack();
    const aimed = this.#aimed;
    const isSame = at && aimed && Math.hypot(at.x - aimed.point.x, at.y - aimed.point.y) < SAME;
    // Whoever goes on without a rest goes on to the same thing. After one they mean what lies there now.
    const k = isSame && (zoom.isAway || side.count > 1.5) ? aimed.k : side.meantAt(at, side.goal);
    this.#aimed = at && { k, point: at };
    this.#stood.set(zoom.stops[side.leaves(1)]!, side.stands(null));
    side.leads(k, 1);
  }
  /** On a phone: to a place of the wheel and a height, from wherever one is. */
  leads(at: number, z: number, long = 1): void {
    if (this.#play.calm) this.#play.blink();
    this.turned();
    this.#side?.leads(at, z >= this.zoom.at ? 1 : -1);
    this.zoom.go(z, long);
  }
  /** And to one of its areas, with all groups of it. */
  toArea(side: Side, area: number, now: number): void {
    const { zoom } = this;
    const at = side.middleOfArea(area);
    this.#play.hints.did("nearer");
    if (zoom.to !== COLUMNS || zoom.isAway) return this.leads(at, COLUMNS);
    this.turned();
    side.wheel.fly(side.short(at), now);
  }

  /** Straight to the games of a word: to its wall, or to its open tower. */
  visit(k: number, now: number, to: typeof OPEN | typeof WALL = WALL): void {
    const round = this.#round;
    const { zoom } = this;
    this.#play.hints.did("nearer");
    this.#spin.stop(now, false);
    if (zoom.to >= to) {
      this.turned();
      return round.wheel.fly(round.short(k), now);
    }
    const levels = zoom.stops.filter((stop) => stop > zoom.to && stop <= to).length;
    if (!zoom.isAway) this.#stood.set(zoom.to, round.stands(k));
    this.#jumped = levels > 1 ? zoom.to : null;
    if (this.#play.calm) this.#play.blink();
    round.bring(k);
    this.zoom.go(to, 1 + PAST * (levels - 1));
  }
  /** To a group: from the whole planet to its columns, and from there to its words on the wheels. */
  enter(land: number, now: number): void {
    const round = this.#round;
    const block = round.blocks[land]!;
    this.#stood.clear();
    this.#play.hints.did("nearer");
    if (round.look.z > 4.4) return round.wheel.fly(round.short(round.first(block.land)), now);
    round.bringTo(round.meantIn(block));
    this.#jumped = null;
    this.zoom.step(1, { now, gap: 0, isOn: false });
  }

  /** To the columns of the group that has this word, from wherever one is. A phone has its words one step further in. */
  toColumns(k: number): void {
    const round = this.#round;
    if (this.#side) return this.leads(this.#side.first(round.blocks[round.landAt[k]!]!.land), WHEELS);
    this.turned();
    if (this.#play.calm) this.#play.blink();
    round.bringTo(round.middleOf(round.blocks[round.landAt[k]!]!));
    this.zoom.go(COLUMNS, 1);
  }
  /** The die leads from the whole planet one level nearer, while it turns. Null where one is nearer than that already. */
  get dives(): (() => void) | null {
    const { zoom } = this;
    // Thrown again on the way there, it still comes there and goes on from where it is.
    const isOnWay = zoom.to === COLUMNS && zoom.at < COLUMNS - 0.6;
    if (zoom.due !== 0 && !isOnWay) return null;
    return () => {
      if (this.#play.calm) this.put(COLUMNS);
      else if (!isOnWay) zoom.go(COLUMNS, this.#side ? DIVES / PHONE.ways[0]! : DIVES);
    };
  }
  /** Back to where whoever comes finds the planet: before all of it. */
  /** Other words have games now. */
  changes(goes: (k: number) => number): void {
    if (this.#aimed) this.#aimed = { ...this.#aimed, k: goes(this.#aimed.k) };
    for (const own of this.#stood.values()) [own.k, own.at] = [own.k === null ? null : goes(own.k), goes(this.#round.wrap(Math.round(own.at)))];
  }
  startOver(k: number, now: number): void {
    this.#spin.stop(now, false);
    if (this.#side) return this.leads(k, 0);
    this.toColumns(k);
    this.zoom.go(0, 1);
  }
  /** It stands on another level already, without a way there, because everything looks the same from both. */
  put(level: number): void {
    this.turned();
    this.zoom.put(level);
    this.#round.jumps(level);
    this.#told = this.zoom.level;
  }
  /** Out of the tower or the wall that is open, to the wheels. */
  leaves(): void {
    const round = this.#round;
    this.turned();
    if (this.#play.calm) this.#play.blink();
    if (this.#side) this.#side.leads(round.center, -1);
    else round.bring(round.center);
    this.zoom.go(WHEELS, 1);
  }

  /** One movement of a hand or a key. `isOn` says that it only goes on. */
  asks(by: 1 | -1, isOn: boolean, at: Point | null, now: number, isPress = false): void {
    const gap = this.#asked.by === by ? now - this.#asked.now : 9999;
    this.#asked = { now, by };
    this.#play.hints.did(by > 0 ? "nearer" : "further");
    if (this.#play.calm && isOn && now - this.#restedAt < PAUSE) return;
    this.#restedAt = now;
    const beat = { now, gap, isOn, isPress };
    // Without movement one gesture is one level. Otherwise the wheel holds the planet itself.
    if (!this.#play.calm) this.#push(by, at, beat);
    else this.#steps(by, at, beat);
  }
  /** A thumb goes across, or presses beside everything: one level, wherever that is. */
  steps(by: 1 | -1, at: Point | null, now: number): void {
    this.#play.hints.did(by > 0 ? "nearer" : "further");
    this.#steps(by, at, { now, gap: 9999, isOn: false });
  }
  #steps(by: 1 | -1, at: Point | null, beat: Beat): void {
    if (by > 0) this.#nearer(at, beat);
    else this.#further(at, beat);
  }

  #push(by: 1 | -1, at: Point | null, beat: Beat): void {
    const round = this.#round;
    const { zoom, give } = this;
    if (by > 0 && !beat.isOn && zoom.next(1, false) === undefined) give.speed = Math.max(give.speed, 11);
    // What stays under the pointer is chosen anew in every level.
    const level = by > 0 ? zoom.stops.findLastIndex((stop) => stop <= zoom.at + 0.02) : zoom.stops.findIndex((stop) => stop >= zoom.at - 0.02);
    const band = `${by}/${level}`;
    // Whoever throws and comes nearer or goes away meanwhile does both: nothing holds the wheels then.
    if (this.#spin.isRunning) this.#stood.clear();
    else if (band !== this.#band || !round.isHolding) {
      this.#band = band;
      this.#takes(by, at);
    }
    this.#jumped = null;
    if (by < 0) this.#walls.comesBack(beat.now);
    zoom.push(by, beat);
  }

  #takes(by: 1 | -1, at: Point | null): void {
    const round = this.#round;
    if (this.#side) return this.#hold(at, by > 0);
    if (by < 0 && this.zoom.at >= OPEN) round.bring(round.goal);
    else if (this.zoom.at > WHEELS - 0.1 && by > 0) round.bring(this.#pointed(at));
    else this.#hold(at, by > 0);
    this.#stood.clear();
  }

  #nearer(at: Point | null, beat: Beat): void {
    const { zoom, give } = this;
    const next = zoom.next(1, beat.isOn, beat.isPress);
    if (next === undefined) return void (beat.isOn || (give.speed = Math.max(give.speed, 11)));
    if (next !== zoom.to) {
      if (this.#play.calm) this.#play.blink();
      if (!this.#spin.isRunning) this.#hold(at, true);
      this.#jumped = null;
    }
    this.zoom.step(1, beat);
  }
  #further(at: Point | null, beat: Beat): void {
    const round = this.#round;
    const { zoom } = this;
    const next = zoom.next(-1, beat.isOn, beat.isPress);
    if (next === undefined) return;
    if (next !== zoom.to) {
      if (this.#play.calm) this.#play.blink();
      const own = this.#stood.get(next);
      if (this.#spin.isRunning) this.#stood.clear();
      else if (this.#side) this.#hold(at, false);
      // The wall becomes the tower of its own word again.
      else if (own && zoom.to < WALL) round.bringBack(own);
      else if (zoom.to >= OPEN) round.bring(round.goal);
      else this.#hold(at, false);
      this.#stood.delete(next);
      this.#jumped = null;
      this.#walls.comesBack(beat.now);
    }
    this.zoom.step(-1, beat);
  }

  /** One level out. Straight in is straight out. */
  back(now: number): void {
    const { zoom } = this;
    this.#play.hints.did("further");
    const [to, own] = [this.#jumped, this.#jumped === null ? undefined : this.#stood.get(this.#jumped)];
    if (to === null || !own || zoom.to !== WALL) {
      if (this.#play.calm) this.#restedAt = -9999;
      return this.#further(null, { now, gap: 0, isOn: false, isPress: true });
    }
    if (this.#play.calm) this.#play.blink();
    this.#walls.comesBack(now);
    this.#round.bringBack(own);
    this.zoom.go(to, 1 + PAST * (zoom.stops.filter((stop) => stop > to).length - 1));
    this.#jumped = null;
    this.#stood.clear();
  }

  /** Two fingers hold a place. */
  pinch(by: number, around: Point): void {
    const round = this.#round;
    if (this.#side) return this.#pinches(this.#side, by, around);
    this.#aimed = null;
    if (!round.isHolding && !this.#spin.isRunning) {
      if (this.zoom.to < WHEELS - 0.1) round.hold(around);
      else round.bring(this.#pointed(around));
    }
    this.zoom.pinch(by);
  }
  /** Between two steps nothing changes when the fingers turn round, because both keep what they show. */
  #pinches(side: Side, by: number, around: Point): void {
    const from = by > 1 ? side.leaves(1) : side.leaves(-1) - 1;
    const isOn = from >= 0 && from < STOPS.length - 1;
    if (isOn && !this.#spin.isRunning && (this.#band !== `pinch/${from}` || !side.isHolding)) {
      this.#band = `pinch/${from}`;
      this.#hold(around, by > 1);
    }
    this.zoom.pinch(by);
  }
  /** They leave it at a resting place, and where words have places of their own the nearest one comes to stand. */
  pinched(now: number): void {
    const round = this.#round;
    this.zoom.rest();
    if (this.#side || this.zoom.to < WHEELS) return;
    if (Math.abs(this.zoom.to - this.zoom.at) > 0.9) return round.bring(round.center);
    this.turned();
    round.wheel.fly(Math.round(round.wheel.at), now);
  }

  tick(now: number, since: number, isPinching: boolean): void {
    const { zoom } = this;
    zoom.tick(now, since, isPinching);
    // Under a finger it may still go back.
    if (zoom.level !== this.#told && !zoom.isFollowed) {
      this.#play.moments.tell({ what: "level", from: zoom.stops[this.#told]!, to: zoom.stops[zoom.level]! });
      this.#told = zoom.level;
    }
    if (zoom.to > WHEELS + 0.05) this.#round.tower.returns();
    this.give.tick(since);
  }
}
