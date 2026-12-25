import { Grip } from "./hands.ts";
import { OPEN, WALL } from "./groups.ts";
import type { Parts } from "./parts.ts";
import type { Thumb } from "./phone/thumb.ts";
import type { Hit, Point } from "./play.ts";
import type { Under } from "./round.ts";
import type { Side } from "./side.ts";
import { Swipe } from "./swipe.ts";
import type { Turning } from "./turning.ts";

/** A press that moves further than this many pixels turns something. */
const MOVES = 7;

/** One press, from the moment it begins. */
interface Held {
  what: "words" | "wall" | "die" | "swipe" | "sky" | "marks";
  from: Point;
  grip: Grip | null;
  /** Which of the wheels it has. */
  ring: 0 | 1 | 2;
  swipe?: Swipe;
  /** It stopped something that ran, so it presses nothing. */
  isCatch: boolean;
  hasMoved: boolean;
  hit: Hit | null;
  /** The cover lay over everything else there. */
  isRaised?: boolean;
}

/** A mouse or a finger on the planet of words. */
export class Hand {
  readonly #parts: Parts;
  readonly #turning: Turning;
  readonly #thumb: Thumb | null;
  #held: Held | null = null;
  constructor(parts: Parts, turning: Turning, thumb: Thumb | null) {
    [this.#parts, this.#turning, this.#thumb] = [parts, turning, thumb];
  }
  get isHeld(): boolean {
    return this.#held !== null;
  }

  down(at: Point, event: PointerEvent): void {
    const { play, heard, round, spin, walls, approach, sky } = this.#parts;
    const now = event.timeStamp;
    const base = { from: at, grip: null, ring: 0 as const, isCatch: false, hasMoved: false, hit: null };
    if (spin.die.isAt(at, event.pointerType === "mouse" ? 6 : 16)) return void (this.#held = { ...base, what: "die" });
    const wasRunning = spin.stop(now);
    approach.moved(null);
    const raised = play.raised(at);
    const [hit, isRaised] = [raised ?? play.hit(at), raised !== null];
    const { under } = round.polar(at);
    if (sky.down(at, now)) this.#held = { ...base, what: "sky" };
    else if (this.#thumb?.down(at, now)) this.#held = { ...base, what: "marks" };
    else if (approach.isOnWall && under < -4) {
      const grip = new Grip(walls.center.wheel, { ring: 0, turn: this.#turning.onWall(at), now, far: (x) => (x * 1000) / round.across });
      this.#held = { ...base, what: "wall", grip, isCatch: grip.isCatch, hit, isRaised };
    } else {
      round.loose();
      const ring = round.ringAt(under);
      const grip = new Grip(round.wheel, { ring, turn: this.#turning.turnOf(at, at), now, far: this.#turning.farOn(ring) });
      if (ring === 0) this.#turning.held = { grip, from: at, at };
      this.#held = { ...base, what: "words", grip, ring, isCatch: grip.isCatch || wasRunning, hit, isRaised };
    }
    round.point(-1, now);
    heard.onCursor("grabbing");
  }

  move(at: Point, event: PointerEvent): void {
    const held = this.#held;
    const now = event.timeStamp;
    if (!held) return this.hover(at, now);
    if (held.what === "sky") return void this.#parts.sky.move(at, now);
    if (held.what === "marks" && this.#thumb?.move(at, now) !== "across") return;
    if (this.#turning.held) this.#turning.held.at = at;
    if (!held.hasMoved && Math.hypot(at.x - held.from.x, at.y - held.from.y) > MOVES) {
      held.hasMoved = true;
      if (this.#swipes(held, at, now)) return;
      this.#parts.play.hints.did(held.what === "wall" ? "wall" : (["words", "lands", "areas"] as const)[held.ring]);
      if (held.what === "words") this.#parts.approach.turned();
    }
    if (held.what === "swipe") return held.swipe?.move(at.x, now);
    if (held.what === "wall") return held.grip?.drag(this.#turning.onWall(at), now);
    if (held.what !== "words") return;
    if (this.#turning.isTurn(at, held.from)) this.#turning.lowers(now);
    held.grip?.drag(this.#turning.turnOf(at, held.from), now);
  }
  /** On a phone a thumb that goes to the right leads out, and one that goes to the left nearer. Up and down it turns what is under it. */
  #swipes(held: Held, at: Point, now: number): boolean {
    const { side, play, approach } = this.#parts;
    const { from, grip, what } = held;
    const [dx, dy] = [at.x - from.x, at.y - from.y];
    const { zoom } = approach;
    if (!side || !(grip || what === "marks") || zoom.to === 0 || Math.abs(dx) < Math.abs(dy) * 1.2) return false;
    // Before the wall the ground turns sideways, and leads to the next word.
    if (what === "words" && zoom.at > 7) return false;
    grip?.release(now, false);
    this.#turning.held = null;
    const by = dx > 0 ? -1 : 1;
    Object.assign(held, { what: "swipe", grip: null });
    approach.steps(by, by > 0 && grip ? at : null, now);
    if (zoom.at !== zoom.to) held.swipe = new Swipe(zoom, { x: at.x, by, wide: play.wide, now });
    return true;
  }

  up(at: Point, event: PointerEvent, wasTap: boolean): void {
    const { heard, sky } = this.#parts;
    const held = this.#held;
    if (!held) return;
    [this.#held, this.#turning.held] = [null, null];
    const [now, isLost] = [event.timeStamp, event.type === "pointercancel"];
    if (held.what === "die") {
      // Pressed, or flicked away: both throw it. A finger that scrolls the page only came past it.
      if (!isLost && (wasTap || Math.hypot(at.x - held.from.x, at.y - held.from.y) > 24)) this.#turning.throw(now);
      return;
    }
    heard.onCursor("grab");
    if (held.what === "swipe") return void held.swipe?.release(at.x, now, isLost);
    if (held.what === "marks") return this.#thumb?.up(now, { isLost, wasTap });
    if (held.what === "sky") {
      const hit = sky.up(at, now, { wasTap, isLost });
      return typeof hit === "object" ? heard.onGame(hit) : undefined;
    }
    held.grip?.release(now, held.hasMoved);
    if (wasTap && !held.isCatch) this.#press(at, held, now);
  }
  #press(at: Point, { hit, isRaised = false }: Held, now: number): void {
    const { round, side, heard, approach } = this.#parts;
    const { zoom } = approach;
    const below = isRaised ? null : round.under(at);
    if (side && this.#pressesSide(side, { at, below, hit, isRaised }, now)) return;
    if (!below) return hit && zoom.at > 1.9 ? heard.onGame(hit) : undefined;
    if (below.what === "word") {
      if (zoom.to < WALL || below.k !== round.center) approach.visit(below.k, now);
    } else if (below.what === "land") {
      if (round.look.z > 4.4) this.#turning.lowers(now);
      approach.enter(below.land, now);
    } else {
      this.#turning.lowers(now);
      approach.turned();
      round.wheel.fly(round.short(round.first(round.areas[below.area]!)), now);
    }
  }
  /** On a phone a press leads one step on, to what lies there: from a group to its words, from a word to its games, and from that word itself to its wall. The ground before the wall leads out again. */
  #pressesSide(side: Side, { at, below, hit, isRaised }: { at: Point; below: Under; hit: Hit | null; isRaised: boolean }, now: number): boolean {
    const { approach } = this.#parts;
    const { to } = approach.zoom;
    if (below?.what === "area") approach.toArea(side, below.area, now);
    else if (to === WALL) {
      if (isRaised || !side.isGround(at) || (below?.what === "word" && below.k !== side.center)) return false;
      approach.steps(-1, null, now);
    } else if (below?.what === "word") approach.visit(below.k, now, to < OPEN || below.k !== side.goal ? OPEN : WALL);
    else if (!below && !hit && to === OPEN) approach.steps(1, null, now);
    else return false;
    return true;
  }

  hover(at: Point, now: number): void {
    const { play, heard, round, spin: { die }, approach, sky } = this.#parts;
    approach.moved(at);
    die.isOver = die.isAt(at, 6);
    round.over = -1;
    if (!die.isOver && sky.hover(at)) {
      round.point(-1, now);
      return heard.onCursor("pointer");
    }
    const below = die.isOver || sky.opened.hasHand || play.raised(at) ? null : round.under(at);
    this.#marks(below);
    round.point(below?.what === "word" ? below.k : -1, now);
    heard.onCursor(die.isOver || below || (approach.zoom.at > 1.9 || sky.opened.hasHand) && (play.raised(at) ?? play.hit(at)) ? "pointer" : "grab");
  }
  #marks(below: Under): void {
    const { round } = this.#parts;
    if (!below || below.what === "word") return;
    if (round.look.z > 4.4) round.over = below.what === "land" ? 1 : 2;
    if (below.what === "land") round.overLand = below.land;
  }
  left(): void {
    const { round, spin, sky } = this.#parts;
    round.point(-1, performance.now());
    spin.die.isOver = false;
    sky.left();
  }

  /** What a hand holds stays under it, however small it becomes. */
  follows(now: number): void {
    const { held } = this.#turning;
    if (held && this.#held?.what === "words") held.grip.follow(this.#turning.turnOf(held.at, held.from), now);
  }
  /** The cover under a mouse, unless something runs past it or lies on it. */
  meant(): Hit | null {
    const { play: { pointer }, play, round, walls, approach, spin, sky } = this.#parts;
    if (!pointer || spin.die.isAt(pointer) || sky.isMeant) return null;
    const isFast = (speed: number, size: number) => Math.abs(speed) * size > 90;
    if (sky.opened.hasHand) return sky.opened.m > 1.8 && !isFast(sky.opened.wall.wheel.speed, round.across) ? (play.raised(pointer) ?? play.hit(pointer)) : null;
    const { wheel } = round;
    if (approach.zoom.at < 1.9 || isFast(wheel.speed, wheel.rings[0]!.size) || (approach.isOnWall && isFast(walls.center.wheel.speed, round.across))) return null;
    return play.raised(pointer) ?? (round.under(pointer) ? null : play.hit(pointer));
  }
}
