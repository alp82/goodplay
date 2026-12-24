import { Approach } from "./approach.ts";
import { colorOf } from "./draw-words.ts";
import { bandsOf, linesOf, lineStrength, wedgesOf } from "./ground.ts";
import { Grip, Keys } from "./hands.ts";
import { COLUMNS, OPEN, WALL, WHEELS } from "./groups.ts";
import { type Look } from "./look.ts";
import type { Color } from "./paint/looks.ts";
import { clamp, type Hit, type Play, type Point, smooth } from "./play.ts";
import { Round, type Under } from "./round.ts";
import { Side } from "./side.ts";
import { Spin } from "./spin.ts";
import { Swipe } from "./swipe.ts";
import { Turns } from "./turns.ts";
import { Walls } from "./walls.ts";
import { type Land, type Word, wordAt } from "./words.ts";

/** Where somebody was, so that they find it again. */
export interface Place {
  word: string;
  z: number;
  rolled: number;
}
/** What the page hears. */
export interface Heard {
  /** The word whose tower or wall is open, or null. */
  onOpen(word: Word | null): void;
  /** A cover was pressed. */
  onGame(hit: Hit): void;
  /** For whoever listens instead of looking. */
  onTell(text: string): void;
  onCursor(cursor: string): void;
  /** Somebody turns or comes nearer. */
  onSteer(): void;
  /** On a phone: which level one is on, counted from the outside. */
  onLevel(level: number): void;
}

const NIGHT: Color = [0.33, 0.23, 0.5];
/** Where a planet begins that nobody asked for a word. */
const START = "feel.calm";
/** Milliseconds until it comes nearer by itself. */
const WAITS = 900;
/** A press that moves further than this many pixels turns something. */
const MOVES = 7;
/** From so many pixels on a drag or a swipe is a turn, which leads out of an open tower. */
const TURN = 14;

const middleOf = ({ from, to }: Land): number => Math.floor((from + to - 1) / 2);

/** One press, from the moment it begins. */
interface Held {
  what: "words" | "wall" | "die" | "swipe";
  from: Point;
  /** Where the hand is now. */
  at: Point;
  now: number;
  grip: Grip | null;
  swipe?: Swipe;
  ring: 0 | 1 | 2;
  /** It stopped something that ran, so it presses nothing. */
  isCatch: boolean;
  hasMoved: boolean;
  hit: Hit | null;
}

/** The planet of words with everything that hands can do to it. */
export class Scene {
  readonly #play: Play;
  readonly #heard: Heard;
  readonly #round: Round;
  /** The same, on a phone. */
  readonly #side: Side | null;
  readonly #spin: Spin;
  readonly #walls: Walls;
  readonly #approach: Approach;
  readonly #keys: Keys;
  readonly #turns = new Turns();
  #held: Held | null = null;
  #isPinching = false;
  /** The place that a hand holds while the open tower closes, or null. */
  #pin: number | null = null;
  /** How far two fingers went aside on the open tower. A little of it isn't a turn yet. */
  #swiped = { now: 0, by: 0 };
  /** The keyboard is what somebody uses now. */
  #isKeys = false;
  /** Which row of the wall the keys are on, from above. */
  #line = 1;
  /** The cover that the keys would open. */
  #lit: Hit | null = null;
  /** When it goes nearer by itself, or 0. Nobody has touched it yet for as long as it is idle. */
  #begins = 0;
  #isIdle = false;
  #wasMoving = false;
  #tint: [number, number, number] = [...NIGHT];
  #open: Word | null = null;
  #told = "";
  #level = -1;

  constructor(play: Play, element: HTMLElement, heard: Heard, { place, at, group, isStill }: { place: Place | null; at: Word | null; group: Land | null; isStill: boolean }) {
    [this.#play, this.#heard] = [play, heard];
    const word = at ?? wordAt(place?.word ?? START) ?? wordAt(START);
    const start = group ? middleOf(group) : (word?.at ?? 0);
    this.#side = play.isPhone ? new Side(play, start) : null;
    this.#round = this.#side ?? new Round(play, start);
    this.#round.settle(this.#round.at(0));
    this.#spin = new Spin(play, this.#round);
    this.#walls = new Walls(play, this.#round);
    const isNew = !at && !place && !group;
    this.#approach = new Approach({ play, round: this.#round, spin: this.#spin, walls: this.#walls }, at ? OPEN : group ? COLUMNS : (place?.z ?? (play.calm && !play.isPhone ? COLUMNS : 0)));
    if (isNew && !play.calm && !play.isPhone && !isStill) this.#begins = performance.now() + WAITS;
    this.#isIdle = isNew;
    if (place && place.z > OPEN && !at) this.#walls.of(this.#round.center).wheel.put(place.rolled);
    play.moments.hear((moment) => {
      if (moment.what === "landed" && moment.word !== undefined && this.#zoom.to > 2 && this.#zoom.to <= OPEN) this.#round.point(moment.word, performance.now());
    });
    this.#keys = new Keys(element, (way) => this.#steps(way), (key) => this.#key(key));
  }
  get #zoom() {
    return this.#approach.zoom;
  }
  get place(): Place {
    const round = this.#round;
    return { word: round.words[round.center]!.address, z: this.#zoom.to, rolled: this.#walls.center.wheel.at };
  }
  /** These words stand in the sentence, so they shine. */
  set lit(words: Word[]) {
    this.#round.lit = new Set(words.map(({ at }) => at));
  }
  /** Opens the tower of a word, from wherever one is. */
  show(word: Word): void {
    this.#touched();
    this.#approach.visit(word.at, performance.now(), OPEN);
  }
  /** Goes to the columns of a group. */
  showGroup(land: Land): void {
    this.#touched();
    this.#approach.toColumns(middleOf(land));
  }
  /** From a word that is open to the wheels, as when somebody goes back to where nothing was open. */
  goOut(): void {
    if (this.#zoom.to < OPEN) return;
    this.#touched();
    this.#approach.leaves();
  }

  #touched(): void {
    [this.#isIdle, this.#begins] = [false, 0];
    this.#heard.onSteer();
  }

  // --- Keys.
  #steps(way: 1 | -1): boolean {
    this.#touched();
    this.#approach.moved(null);
    this.#isKeys = true;
    const now = performance.now();
    this.#spin.stop(now, false);
    this.#turn(way, now);
    return true;
  }
  /** A turn belongs to the wheels. On the open tower it goes out to them first, and goes on there. */
  #lowers(now: number): void {
    if (!this.#approach.isOnTower) return;
    const round = this.#round;
    const held = this.#held?.what === "words" && this.#held.ring === 0 ? this.#held : null;
    // What a hand holds goes on being under it.
    const turn = held ? this.#turnOf(held.at) : 0;
    this.#pin = held ? round.placeBy(turn) : null;
    this.#approach.turnsOut(now);
    held?.grip?.takes(turn);
  }
  /** How far a hand is around the planet. A thumb that goes across the whole of it turns it as it would turn a wheel: above its middle with it, and below the other way. */
  #turnOf(at: Point): number {
    const { look } = this.#round;
    if (!this.#side || this.#zoom.at >= 0.5) return this.#round.polar(at).turn;
    return ((this.#held?.from ?? at).y < look.y ? 1 : -1) * (at.x / look.r);
  }
  /** Where a hand is along a wall, in thousands of pixels. On a phone it goes on upwards and downwards. */
  #onWall(at: Point): number {
    return (this.#side ? at.y : at.x) / 1000;
  }
  /** How many units of a ring lie between the front and a turn. */
  #farOn(ring: 0 | 1 | 2): (turn: number) => number {
    const round = this.#round;
    return (turn) => (ring === 0 && this.#pin !== null ? this.#pin - round.standsAt(this.#pin, turn) : (turn * round.radius(ring)) / (ring === 0 ? round.pitch : round.wheel.rings[ring]!.size));
  }
  /** One step to the side: a column of a wall, a word, a group or an area, whatever this level is made of. */
  #turn(by: 1 | -1, now: number): void {
    const round = this.#round;
    if (this.#approach.isOnWall) return this.#walls.center.wheel.notch(0, by, now);
    this.#lowers(now);
    this.#approach.turned();
    const { to } = this.#zoom;
    if (to > 4) return round.wheel.notch(0, by, now);
    const all = to > 2 ? round.blocks : round.areas;
    const rest = round.wrap(Math.round(round.wheel.rest));
    const at = to > 2 ? round.landAt[rest]! : round.areas.findIndex((area) => rest < area.to);
    round.wheel.fly(round.short(Math.round(round.middleOf(all[(at + by + all.length) % all.length]!))), now);
  }
  #key(key: string): boolean {
    const now = performance.now();
    const wasKeys = this.#isKeys;
    if (!["ArrowUp", "ArrowDown", "Enter", "Escape", " ", "+", "-"].includes(key)) return false;
    // At the very outside there is nothing to leave.
    if (key === "Escape" && this.#zoom.to === 0) return false;
    this.#touched();
    if (key === " ") {
      if (!this.#held) this.#throw(now);
      return true;
    }
    this.#approach.moved(null);
    this.#isKeys = true;
    if (key === "Escape") this.#approach.back(now);
    else if (key === "Enter") this.#enter(now, wasKeys);
    // The whole wall is there, so it leads through the three rows.
    else if (key === "ArrowUp" && this.#zoom.to === WALL && !this.#zoom.isAway) this.#line = (this.#line + 2) % 3;
    else this.#approach.asks(key === "ArrowUp" || key === "+" ? 1 : -1, false, null, now);
    return true;
  }
  #enter(now: number, wasKeys: boolean): void {
    if (this.#zoom.to > 7.5) {
      // Whoever comes from the mouse first sees what is lit.
      if (wasKeys && this.#lit) this.#heard.onGame(this.#lit);
    } else if (this.#zoom.to > 4.4) this.#approach.visit(this.#round.center, now);
    else this.#approach.asks(1, false, null, now);
  }
  focused(isByKey: boolean): void {
    this.#isKeys = isByKey;
  }

  /** The die turns the wheels that are there, wherever one is. How near one is stays as it is, except on the open tower. */
  #throw(now: number): void {
    this.#approach.moved(null);
    if (this.#approach.isOnWall) {
      const { wheel, reach } = this.#walls.center;
      return this.#spin.roll(now, wheel, this.#round.words[this.#round.center]!.area, reach);
    }
    this.#lowers(now);
    this.#approach.turned();
    this.#spin.throw(now);
  }

  // --- The mouse wheel, a trackpad and two fingers.
  wheel(event: WheelEvent, at: Point): void {
    const asked = this.#turns.read(event);
    this.#touched();
    this.#isKeys = false;
    if (!asked) return;
    const zoom = this.#zoom;
    if (asked.what === "step") return this.#approach.asks(asked.by, asked.isOn, at, event.timeStamp);
    if (asked.what === "pinch") return this.#approach.pinch(asked.by, at);
    if (asked.what === "lean") {
      const isGoing = zoom.isAway && Math.sign(zoom.to - zoom.at) === Math.sign(asked.by);
      if (!isGoing && !(asked.by > 0 && zoom.isLast)) zoom.lean(asked.by);
      return;
    }
    this.#approach.moved(null);
    this.#spin.stop(event.timeStamp);
    if (this.#approach.isOnWall && at.y < this.#horizon(at.x)) return this.#walls.center.wheel.nudge(0, asked.by, event.timeStamp);
    const { wheel, pitch } = this.#round;
    const { now: before, by } = this.#swiped;
    this.#swiped = { now: event.timeStamp, by: (event.timeStamp - before > 200 ? 0 : by) + asked.by };
    if (Math.abs(this.#swiped.by) > TURN) this.#lowers(event.timeStamp);
    this.#approach.turned();
    // Beside an open tower words lie further apart, and still go as far as the hand.
    wheel.nudge(0, (asked.by * wheel.rings[0]!.size) / pitch, event.timeStamp);
  }
  pinch(by: number, around: Point): void {
    this.#touched();
    this.#isKeys = false;
    this.#approach.pinch(by, around);
  }
  pinched(isBegin: boolean): void {
    this.#isPinching = isBegin;
    if (!isBegin) this.#approach.pinched(performance.now());
  }

  // --- A pointer.
  down(at: Point, event: PointerEvent): void {
    this.#touched();
    const now = event.timeStamp;
    const round = this.#round;
    const base = { from: at, at, now, hasMoved: false };
    if (this.#spin.die.isAt(at, event.pointerType === "mouse" ? 6 : 16)) {
      this.#held = { ...base, what: "die", grip: null, ring: 0, isCatch: false, hit: null };
      return;
    }
    const wasRunning = this.#spin.stop(now);
    this.#approach.moved(null);
    this.#isKeys = false;
    const hit = this.#play.hit(at);
    const { under } = round.polar(at);
    if (this.#approach.isOnWall && under < -4) {
      const grip = new Grip(this.#walls.center.wheel, { ring: 0, turn: this.#onWall(at), now, far: (x) => (x * 1000) / this.#round.across });
      this.#held = { ...base, what: "wall", grip, ring: 0, isCatch: grip.isCatch, hit };
    } else {
      round.loose();
      const ring = round.ringAt(under);
      this.#pin = null;
      const grip = new Grip(round.wheel, { ring, turn: this.#turnOf(at), now, far: this.#farOn(ring) });
      this.#held = { ...base, what: "words", grip, ring, isCatch: grip.isCatch || wasRunning, hit };
    }
    round.point(-1, now);
    this.#heard.onCursor("grabbing");
  }
  move(at: Point, event: PointerEvent): void {
    const held = this.#held;
    const now = event.timeStamp;
    if (!held) {
      this.#isKeys = false;
      return this.#hover(at, now);
    }
    held.at = at;
    if (!held.hasMoved && Math.hypot(at.x - held.from.x, at.y - held.from.y) > MOVES) {
      held.hasMoved = true;
      if (this.#swipes(held, now)) return;
      if (held.what === "words") this.#approach.turned();
    }
    if (held.what === "swipe") return held.swipe?.move(at.x, now);
    if (held.what === "wall") return held.grip?.drag(this.#onWall(at), now);
    if (held.what !== "words") return;
    if (Math.abs(this.#side ? at.y - held.from.y : at.x - held.from.x) > TURN) this.#lowers(now);
    held.grip?.drag(this.#turnOf(at), now);
  }
  /** On a phone a thumb that goes to the right leads out, and one that goes to the left nearer. Up and down it turns what is under it. */
  #swipes(held: Held, now: number): boolean {
    const { at, from, grip, what } = held;
    const [dx, dy] = [at.x - from.x, at.y - from.y];
    const zoom = this.#zoom;
    if (!this.#side || !grip || zoom.to === 0 || Math.abs(dx) < Math.abs(dy) * 1.2) return false;
    // Before the wall the ground turns sideways, and leads to the next word.
    if (what === "words" && zoom.at > 7) return false;
    grip.release(now, false);
    const by = dx > 0 ? -1 : 1;
    Object.assign(held, { what: "swipe", grip: null });
    this.#approach.asks(by, false, by > 0 ? at : null, now);
    if (zoom.at !== zoom.to) held.swipe = new Swipe(zoom, { x: at.x, by, wide: this.#play.wide, now });
    return true;
  }
  up(at: Point, event: PointerEvent, wasTap: boolean): void {
    const held = this.#held;
    if (!held) return;
    this.#held = null;
    const now = event.timeStamp;
    if (held.what === "die") {
      // Pressed, or flicked away: both throw it. A finger that scrolls the page only came past it.
      if (event.type !== "pointercancel" && (wasTap || Math.hypot(at.x - held.from.x, at.y - held.from.y) > 24)) this.#throw(now);
      return;
    }
    this.#heard.onCursor("grab");
    if (held.what === "swipe") return void held.swipe?.release(at.x, now, event.type === "pointercancel");
    held.grip?.release(now, held.hasMoved);
    if (wasTap && !held.isCatch) this.#press(at, held.hit, now);
  }
  #press(at: Point, hit: Hit | null, now: number): void {
    const round = this.#round;
    const below = round.under(at);
    if (this.#side && !below && this.#pressesSide(this.#side, at, now)) return;
    if (!below) return hit && this.#zoom.at > 1.9 ? this.#heard.onGame(hit) : undefined;
    if (below.what === "word") {
      if (this.#zoom.to < WALL || below.k !== round.center) this.#approach.visit(below.k, now);
    } else if (below.what === "land") {
      if (round.look.z > 4.4) this.#lowers(now);
      this.#approach.enter(below.land, now, at);
    } else {
      this.#lowers(now);
      this.#approach.turned();
      round.wheel.fly(round.short(round.first(round.areas[below.area]!)), now);
    }
  }
  /** The ground before the wall leads back to its rows, and the small covers of a group to the group. */
  #pressesSide(side: Side, at: Point, now: number): boolean {
    const { to, at: z } = this.#zoom;
    if (to === WALL && side.isGround(at)) this.#approach.asks(-1, false, null, now);
    else if (z > 1.9 && to < 4 && this.#play.hit(at)) this.#approach.asks(1, false, { x: side.edge.x - 60, y: at.y }, now);
    else return false;
    return true;
  }
  #hover(at: Point, now: number): void {
    const round = this.#round;
    const { die } = this.#spin;
    this.#approach.moved(at);
    die.isOver = die.isAt(at, 6);
    round.over = -1;
    const below = die.isOver ? null : round.under(at);
    this.#marks(below);
    round.point(below?.what === "word" ? below.k : -1, now);
    this.#heard.onCursor(die.isOver || below || (this.#zoom.at > 1.9 && this.#play.hit(at)) ? "pointer" : "grab");
  }
  #marks(below: Under): void {
    const round = this.#round;
    if (!below || below.what === "word") return;
    if (round.look.z > 4.4) round.over = below.what === "land" ? 1 : 2;
    if (below.what === "land") round.overLand = below.land;
  }
  left(): void {
    this.#round.point(-1, performance.now());
    this.#spin.die.isOver = false;
  }

  /** The cover that is meant and comes closer, under a mouse or for the keys. */
  meant(): Hit | null {
    const isStill = !this.#zoom.isMoving && !this.#spin.isRunning && !this.#held;
    if (this.#isKeys) return isStill || this.#zoom.at > this.#nearWall ? this.#lit : null;
    const { pointer } = this.#play;
    if (!isStill || !pointer || this.#spin.die.isAt(pointer) || this.#zoom.at < 1.9) return null;
    const isFast = (speed: number, size: number) => Math.abs(speed) * size > 90;
    const { wheel } = this.#round;
    if (isFast(wheel.speed, wheel.rings[0]!.size) || (this.#approach.isOnWall && isFast(this.#walls.center.wheel.speed, this.#round.across))) return null;
    return this.#round.under(pointer) ? null : this.#play.hit(pointer);
  }
  /** From where on the game in the middle is the one that is meant: on the way to the wall already as soon as its tower is open. */
  get #nearWall(): number {
    return this.#zoom.to > 7 ? 5.8 : 7.5;
  }

  // --- Drawing.
  /** How high the edge stands there. */
  #horizon(x: number): number {
    const { x: cx, y, r } = this.#round.look;
    return y - Math.sqrt(Math.max(0, r ** 2 - (x - cx) ** 2));
  }
  draw(now: number, since: number): void {
    const round = this.#round;
    const play = this.#play;
    this.#moves(now, since);
    this.#sky(since);
    this.#ground(now, since);
    this.#spin.draw(now, 1);
    this.#findsLit();
    this.#placeDie(round.look);
    this.#spin.die.draw(play.pointer, play.calm);
    const dark = this.#spin.dark(now);
    if (dark > 0) play.glass.shape(play.wide / 2, play.deep / 2, play.wide + 20, play.deep + 20, { color: [0.0902, 0.0667, 0.1216], alpha: dark });
    this.#tells();
  }

  /** Everything goes on by one picture. */
  #moves(now: number, since: number): void {
    const round = this.#round;
    const { pointer } = this.#play;
    if (this.#begins && now > this.#begins) {
      this.#begins = 0;
      this.#approach.begin(round.center);
    }
    if (this.#keys.goes !== 0 && !this.#held) this.#approach.asks(this.#keys.goes, true, null, now);
    this.#approach.tick(now, since, this.#isPinching);
    const zoom = this.#zoom;
    this.#spin.light.begin();
    if (this.#wasMoving && !zoom.isMoving && pointer && !this.#held && !this.#isKeys) this.#hover(pointer, now);
    this.#wasMoving = zoom.isMoving;
    round.give = this.#approach.give.at;
    round.settle(round.at(Math.max(0, zoom.at)));
    if (zoom.isMoving) round.keep();
    else if (round.isHolding) round.loose();
    // What a hand holds stays under it, however small it becomes.
    const held = this.#held;
    if (zoom.isMoving && held?.what === "words" && !round.isHolding) held.grip?.follow(this.#turnOf(held.at), now);
    if (this.#isIdle && zoom.at === 0 && !this.#play.calm) round.wheel.put(round.wheel.at + since * 0.012);
    // A key that is held runs on where a drag would, and leads out of the open tower as one does.
    if (this.#keys.tick(this.#approach.isOnWall ? this.#walls.center.wheel : round.wheel, since)) {
      this.#heard.onSteer();
      if (!this.#approach.isOnWall) this.#lowers(now);
    }
    const isLit = this.#isKeys && !this.#spin.isRunning;
    round.litArea = isLit && zoom.to < 1 ? round.areas.findIndex(({ to }) => round.center < to) : -1;
    round.litLand = isLit && zoom.level === 1 ? round.landAt[round.center]! : -1;
    round.litWord = isLit && zoom.level > 1 ? round.center : -1;
    const before = Math.round(round.wheel.at);
    round.wheel.tick(now);
    this.#spin.tick(now, since);
    const passed = Math.round(round.wheel.at);
    if (passed !== before && zoom.at > 4.6 && !zoom.isMoving) this.#play.moments.tell({ what: "notch", at: round.edge, ring: 0 });
    round.sees();
    round.tick();
    const isSlow = !this.#spin.isRunning && Math.abs(round.wheel.speed) < 5;
    this.#walls.tick(now, since, { brings: isSlow && zoom.to >= OPEN ? (zoom.at > 6.3 ? [0, 1, -1] : [0]) : [], isOpen: zoom.at > OPEN + 0.01 });
  }

  /** The night takes a little of the color of what one looks at. */
  #sky(since: number): void {
    const { glass } = this.#play;
    const round = this.#round;
    const { look } = round;
    const color = colorOf(round.words[round.center]!.area);
    const slow = 1 - Math.exp(-since / 220);
    for (const k of [0, 1, 2] as const) this.#tint[k] += (color[k] * 0.55 + NIGHT[k] * 0.45 - this.#tint[k]) * slow;
    glass.tint = this.#tint;
    glass.ground = [look.x, look.y, look.r, 1];
    glass.stars = 1 - smooth(2, 5, look.z);
    glass.turn = (round.wheel.at / round.n) * 6;
  }

  #ground(now: number, since: number): void {
    const round = this.#round;
    const { look, u } = round;
    const { glass, pointer } = this.#play;
    const at = pointer && !this.#held && !this.#isKeys && look.z < 0.05 ? round.under(pointer) : null;
    // On the way what was pointed at stays the one that is meant.
    if (look.z < 0.05 || u === 1) round.overLand = at?.what === "land" ? at.land : round.over === 1 ? round.overLand : -1;
    const world = () => {
      glass.world({ x: look.x, y: look.y, r: look.r, tint: this.#tint, alpha: 1, reach: look.s * clamp(look.r / 900, 0.4, 1), bands: bandsOf(round, this.#tint), pointer, wedges: wedgesOf(round), soil: 1 - smooth(4.6, 6.2, look.z) });
      const deep = 600 * look.s * Math.min(1, look.long / look.s / 20000);
      const seen = lineStrength(round);
      if (seen < 0.01) return;
      for (const turn of linesOf(round)) {
        const { x, y, turn: all } = round.spotAt(turn, -deep / 2);
        glass.shape(x, y, 1.2, deep, { turn: all, alpha: 0.2 * seen, color: [0.85, 0.75, 1], foot: 0 });
      }
    };
    // While the covers still rise through the ground they lie on it. Then they stand behind its edge.
    if (u < 1) world();
    round.drawCovers(now, since);
    if (u === 1) world();
    round.drawNames(since);
  }

  #findsLit(): void {
    const round = this.#round;
    this.#lit = null;
    if (this.#zoom.at <= Math.max(OPEN + 0.2, this.#nearWall)) return;
    if (this.#side) return void (this.#lit = this.#play.hit(round.spotOf(1, this.#line - 1)));
    const rows = round.rowsOf(round.center);
    this.#lit = this.#play.hit(round.spotOf(0, rows - 1 - Math.min(this.#line, rows - 1)));
  }

  /** In the middle of the planet, and when that has gone down below the window, at its lower edge. Before a wall it lies beside the word. */
  #placeDie({ y, s }: Look): void {
    const { die } = this.#spin;
    const { wide, tall } = this.#play;
    if (this.#side) return this.#placeAtThumb(this.#side);
    // The rings of an open tower reach furthest down. In a low window it makes itself small below them.
    const low = smooth(WHEELS, OPEN, this.#zoom.at) * (1 - smooth(OPEN, 7.6, this.#zoom.at)) * (1 - smooth(0.85, 1.2, s));
    die.r = (25 - 6 * low) * s;
    die.x = wide / 2 + wide * 0.225 * smooth(OPEN, 7.6, this.#zoom.at);
    die.y = Math.min(tall - (40 - 15 * low) * s, y + 78 * s);
  }
  /** On a phone in the middle of the planet, then where a left thumb is, and before the wall where a right one is. */
  #placeAtThumb({ look: { y, s }, u, tower: { full } }: Side): void {
    const { die } = this.#spin;
    const { wide, tall } = this.#play;
    const e = smooth(0.1, 0.8, u);
    const to = { x: 44 * s + (wide - 86 * s) * smooth(0.05, 0.6, full), y: tall - 40 * s };
    const from = { x: wide / 2, y: Math.min(y + 78, tall - 120) };
    [die.r, die.x, die.y] = [25 * s, from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e];
  }

  /** One level nearer or further, for whoever asks from outside of it. */
  step(by: 1 | -1): void {
    this.#touched();
    if (by < 0) this.#approach.back(performance.now());
    else this.#approach.asks(1, false, null, performance.now());
  }
  /** Tells the page what is open, and whoever listens where they are. */
  #tells(): void {
    // While a thumb still holds it, it hasn't gone anywhere.
    if (this.#side && !this.#isPinching && !this.#held && this.#zoom.level !== this.#level) this.#heard.onLevel((this.#level = this.#zoom.level));
    const round = this.#round;
    const { to, at, level } = this.#zoom;
    const word = round.words[round.wrap(Math.round(round.wheel.rest))]!;
    const open = to >= OPEN && !this.#spin.isRunning ? word : null;
    if (open !== this.#open) this.#heard.onOpen((this.#open = open));
    const land = round.blocks[round.landAt[round.center]!]!.land.name;
    const text = this.#spin.isRunning ? this.#told : level < 2 && at < WHEELS ? land : word.text;
    if (text !== this.#told) this.#heard.onTell((this.#told = text));
  }
  /** Where a word stands now, for something else that lies on the planet. */
  spotOf(word: Word): Point & { size: number } {
    return this.#round.wordSpot(word.at);
  }

  leave(): void {
    this.#keys.leave();
  }
}
