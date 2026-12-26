import { OPEN, WALL } from "./groups.ts";
import { Arrow } from "./paint/arrow.ts";
import type { Color } from "./paint/looks.ts";
import type { Parts } from "./parts.ts";
import { arrowAt, type Curve, curveOf, footCurve, type Room, roomBefore } from "./place-arrows.ts";
import { clamp, type Play, smooth } from "./play.ts";
import { GAP } from "./sizes.ts";
import type { Wall } from "./walls.ts";
import type { Wheel } from "./wheel.ts";

type Way = 1 | -1;
/** One press goes on by such a part of what a window shows, as one flick of a hand does, and by at least so many columns. */
const [PART, LEAST] = [0.6, 2];
/** Held, it begins with so many windows a second and comes to so many, after so many seconds. */
const [SLOW, FAST, TAKES] = [0.2, 1.35, 2.8];
/** A finger needs that much room, in pixels. */
const FINGER = 46;
/** So far its head reaches down, in pixels. */
const HEAD = 17;
/** How much of an arrow is there where the list ends. */
const QUIET = 0.16;
/** How much longer it gets under a pointer and while it is held, in parts of its length. */
const [REACHES, PULLS] = [0.1, 0.12];
const [LILAC, WHITE]: [Color, Color] = [[0.86, 0.8, 1], [1, 1, 1]];

/** A press on one of them, from the moment it begins. */
interface Held {
  way: Way;
  wheel: Wheel;
  /** So far it goes at least, and never further than that. */
  to: number;
  end: number;
}
/** One arrow: its button, how much somebody means it, and how much of the list lies there. */
interface One {
  way: Way;
  button: HTMLButtonElement;
  isOver: boolean;
  over: number;
  held: number;
  rest: number;
}

/** The two arrows below a wall of games. They lie on the curve on which its word stands. A press goes on as one flick does, and held they run faster and faster. Everything else that somebody does takes the wall over at once. */
export class Arrows {
  readonly #parts: Parts;
  readonly #ones: One[];
  readonly #pass: Arrow;
  readonly #stops: (() => void)[];
  /** Somebody steers with them now. */
  readonly #onTouch: () => void;
  #held: Held | null = null;
  /** From 0 to 1: whether there is anything to roll, and nothing else goes past. */
  #room = 0;

  constructor(parts: Parts, buttons: readonly [left: HTMLButtonElement, right: HTMLButtonElement], onTouch: () => void) {
    [this.#parts, this.#onTouch, this.#pass] = [parts, onTouch, new Arrow(parts.play.glass)];
    this.#ones = buttons.map((button, k) => ({ way: k === 0 ? -1 : 1, button, isOver: false, over: 0, held: 0, rest: 1 }));
    this.#stops = this.#ones.map((one) => this.#hears(one));
  }
  leave(): void {
    for (const stop of this.#stops) stop();
  }
  get isHeld(): boolean {
    return this.#held !== null;
  }

  #hears(one: One): () => void {
    const { button, way } = one;
    /** A press with a hand or a key has its own beginning and end. A click without one comes from a program that reads the page. */
    let isDone = false;
    const begins = (event: Event) => {
      [isDone, one.isOver] = [true, true];
      event.stopPropagation();
      this.#press(way);
    };
    // The one that somebody leaves loses the focus only once the other one is pressed already.
    const ends = () => {
      if (this.#held?.way === way) this.#lets();
    };
    const isPress = ({ key }: KeyboardEvent) => key === "Enter" || key === " ";
    const all: { [K in keyof HTMLElementEventMap]?: (event: HTMLElementEventMap[K]) => void } = {
      pointerdown(event) {
        if (event.button !== 0) return;
        button.setPointerCapture(event.pointerId);
        begins(event);
      },
      pointerup: ends,
      pointercancel: ends,
      keydown(event) {
        if (!isPress(event) || event.altKey || event.ctrlKey || event.metaKey) return;
        event.preventDefault();
        if (!event.repeat) begins(event);
      },
      keyup(event) {
        if (!isPress(event)) return;
        event.preventDefault();
        ends();
      },
      click: () => {
        if (!isDone) {
          this.#press(way);
          this.#lets();
        }
        isDone = false;
      },
      contextmenu: (event) => event.preventDefault(),
      pointerenter: ({ pointerType }) => void (one.isOver = pointerType === "mouse"),
      pointerleave: () => void (one.isOver = false),
      focus: () => void (one.isOver ||= button.matches(":focus-visible")),
      blur: () => {
        one.isOver = false;
        ends();
      },
    };
    for (const [what, then] of Object.entries(all)) button.addEventListener(what, then as (event: Event) => void);
    return () => {
      for (const [what, then] of Object.entries(all)) button.removeEventListener(what, then as (event: Event) => void);
      button.hidden = true;
    };
  }

  /** The wall that is there, of a word or of a moon. */
  get #wall(): Wall {
    const { sky: { opened }, walls } = this.#parts;
    return opened.is ? opened.wall : walls.center;
  }
  /** How many of its columns a window shows. */
  get #shows(): number {
    const { play, round } = this.#parts;
    return play.wide / (round.wallTile * (1 + GAP));
  }
  #press(way: Way): void {
    this.#onTouch();
    const { wheel, reach } = this.#wall;
    // Whoever presses again while it still runs goes on from where that would have ended.
    const from = wheel.isRunning && (wheel.rest - wheel.at) * way > 0 ? wheel.rest : Math.round(wheel.at);
    const end = way * reach;
    const by = Math.max(LEAST, Math.round(this.#shows * PART));
    this.#held = { way, wheel, end, to: clamp(from + way * by, -reach, reach) };
    this.#parts.play.hints.did("wall");
    navigator.vibrate?.(8);
  }
  /** The hand has let go. */
  #lets(): void {
    const { play } = this.#parts;
    if (!this.#held) return;
    if (play.calm) play.blink();
    this.#held.wheel.coast(this.#held, performance.now());
    this.#held = null;
  }
  /** Something else takes over: a hand on the wall, the mouse wheel or a key. */
  drops(): void {
    this.#held?.wheel.push(0);
    this.#held = null;
  }

  /** Once in every picture, before the walls go on. */
  tick(): void {
    const held = this.#held;
    if (!held) return;
    const { way, wheel, end } = held;
    if (wheel !== this.#wall.wheel || wheel.held >= 0) return this.drops();
    if (this.#parts.play.calm) return;
    // It runs out before the last ones, as it does everywhere else.
    if ((end - wheel.at) * way <= Math.max(0.6, Math.abs(wheel.speed) * 0.5)) return this.#lets();
    const shows = this.#shows;
    wheel.push(way, { from: SLOW * shows, to: FAST * shows, takes: TAKES });
  }

  /** On which curve they lie now, and how near the wall is. */
  #stands(): { curve: Curve; near: number } {
    const { round, sky: { opened }, approach: { zoom } } = this.#parts;
    if (opened.is && opened.foot) return { curve: footCurve(opened.foot), near: smooth(1.5, 1.95, opened.m) };
    return { curve: curveOf(round.look), near: opened.is ? 0 : smooth(OPEN + 1.1, OPEN + 1.9, zoom.at) };
  }
  /** Whether more games lie there than the window shows, and no other word goes past with its own. */
  #hasMore(): boolean {
    const { round, spin, sky: { opened } } = this.#parts;
    const { isFew, reach, count, rows } = this.#wall;
    if (reach === 0 || (isFew && Math.ceil((count ?? 0) / rows) <= this.#shows - 0.5)) return false;
    return opened.is || (!spin.isOnWay && Math.abs(round.wheel.at - Math.round(round.wheel.at)) < 0.04);
  }
  draw(since: number): void {
    const { play, round } = this.#parts;
    const { curve, near } = this.#stands();
    const room = near > 0 ? roomBefore(play, round.at(WALL)) : null;
    // A sentence of two rows reaches up over them.
    if (!room || arrowAt(curve, room, 1).y + HEAD > play.free) {
      this.#room = 0;
      for (const { button } of this.#ones) this.#hide(button);
      return;
    }
    this.#room += ((this.#hasMore() ? 1 : 0) - this.#room) * soon(play, since, 110);
    this.#pass.begin();
    for (const one of this.#ones) this.#one(one, { curve, room, since, seen: near * this.#room });
  }
  #one(one: One, { curve, room, since, seen }: { curve: Curve; room: Room; since: number; seen: number }): void {
    const { play, round: { look: { s } } } = this.#parts;
    const { way, button } = one;
    const { wheel, reach } = this.#wall;
    const isEnd = way * wheel.at > reach - 0.5;
    const isHeld = this.#held?.way === way;
    one.over += ((one.isOver && !isEnd ? 1 : 0) - one.over) * soon(play, since, 70);
    one.held += ((isHeld ? 1 : 0) - one.held) * soon(play, since, isHeld ? 60 : 240);
    one.rest += ((isEnd ? QUIET : 1) - one.rest) * soon(play, since, 130);
    const { x, y, turn } = arrowAt(curve, room, way);
    const { down, seen: there } = play.glass.comes;
    // Its foot stays where it is, and its head reaches out.
    const longer = room.half * ((play.calm ? 0 : REACHES) * one.over + (play.calm ? 0 : PULLS) * one.held);
    const [bright, half] = [Math.min(1, one.over + one.held), room.half + longer];
    this.#pass.put({
      x: x + Math.cos(turn) * way * longer, y: y + down + Math.sin(turn) * way * longer, turn, way, half, thick: Math.max(1.4, 1.75 * s),
      tint: [LILAC[0] + (WHITE[0] - LILAC[0]) * bright, LILAC[1] + (WHITE[1] - LILAC[1]) * bright, 1], alpha: seen * there * one.rest * (0.78 + 0.22 * bright), glow: bright,
    });
    if (seen < 0.5) return this.#hide(button);
    this.#place(button, { x, y, turn, long: Math.max(FINGER, room.half * 2 + 16) });
    if (button.ariaDisabled !== String(isEnd)) button.ariaDisabled = String(isEnd);
  }
  /** Whoever was on it with the keyboard stays on the planet. */
  #hide(button: HTMLButtonElement): void {
    if (button.hidden) return;
    if (document.activeElement === button) button.parentElement?.focus({ preventScroll: true });
    button.hidden = true;
  }
  #place(button: HTMLButtonElement, { x, y, turn, long }: { x: number; y: number; turn: number; long: number }): void {
    button.hidden = false;
    const place = `translate(${Math.round(x - long / 2)}px, ${Math.round(y - FINGER / 2)}px) rotate(${turn.toFixed(3)}rad)`;
    if (button.style.transform !== place) Object.assign(button.style, { transform: place, width: `${long}px`, height: `${FINGER}px` });
  }
}
/** How much of a way is gone after one picture. */
const soon = ({ calm }: Play, since: number, takes: number): number => (calm ? 1 : 1 - Math.exp(-since / takes));
