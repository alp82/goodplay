import type { Color } from "./paint/looks.ts";
import { Rings } from "./paint/ring.ts";
import type { Parts } from "./parts.ts";
import { COLUMNS, WHEELS } from "./groups.ts";
import { besideDie, isSpoilerWall } from "./place-die.ts";
import { clamp, type Play, smooth } from "./play.ts";
import * as say from "../texts/spoilers.ts";

/** How large the eye and its glass are, in sizes of the die. */
const [LONG, AROUND] = [1.22, 0.94];
/** A finger needs that much room, in pixels. */
const FINGER = 48;
/** So long it stays after the last cover that gives something away has gone, in milliseconds. So it doesn't flicker while somebody turns. */
const STAYS = 2000;
/** Between these heights it comes. Further away a cover on the edge says only which group it belongs to, so nobody can tell what is hidden there. */
const [FROM, TO] = [COLUMNS + 0.9, WHEELS - 0.2];
/** Nearer to the die than so many of its sizes it isn't there, because it goes past it. */
const [TOUCHES, FREE] = [1.7, 2.2];
const [LILAC, WHITE]: [Color, Color] = [[0.86, 0.8, 1], [1, 1, 1]];

/** The eye beside the die: closed while spoilers are covered, and open when they are shown. It is there only where one can see which word hides something. It is drawn with everything else, and `button` lies where one presses it. */
export class SpoilerEye {
  readonly #play: Play;
  readonly #button: HTMLButtonElement;
  readonly #ring: Rings;
  /** How far it is open. It swings a little. */
  readonly #lid = { at: 0, speed: 0 };
  readonly #stop: () => void;
  #isOver = false;
  #lastAt = -STAYS;
  /** From 0 to 1: how much of it is there for what is in sight, and how much room it has. */
  #seen = 0;
  #room = 1;

  constructor(play: Play, button: HTMLButtonElement) {
    [this.#play, this.#button, this.#ring, this.#lid.at] = [play, button, new Rings(play.glass), play.veil.isAllSeen ? 1 : 0];
    const press = () => {
      const { left, top, width, height } = button.getBoundingClientRect();
      play.veil.all({ x: left + width / 2, y: top + height / 2 });
      navigator.vibrate?.(8);
    };
    const [on, off] = [() => void (this.#isOver = true), () => void (this.#isOver = false)];
    // What is pressed here isn't meant for the planet below it.
    const stop = (event: Event) => event.stopPropagation();
    const all = { click: press, pointerenter: on, pointerleave: off, focus: () => void (this.#isOver = button.matches(":focus-visible")), blur: off, pointerdown: stop };
    for (const [what, then] of Object.entries(all)) button.addEventListener(what, then);
    this.#stop = () => {
      for (const [what, then] of Object.entries(all)) button.removeEventListener(what, then);
      button.hidden = true;
    };
  }
  leave(): void {
    this.#stop();
  }

  draw(parts: Parts, now: number, since: number): void {
    const { veil, glass } = this.#play;
    this.#opens(since);
    const near = nearness(parts);
    if (near === 0) [this.#seen, this.#lastAt] = [0, -STAYS];
    else this.#follows(parts, now, since);
    const { die } = parts.spin;
    const aside = besideDie(parts);
    const alpha = this.#seen * this.#room * near * die.alpha * smooth(TOUCHES, FREE, Math.abs(aside));
    if (alpha < 0.01) return this.#hide();
    const [x, y, size] = [die.x + die.r * aside, die.y, die.r * LONG];
    const big = die.r * AROUND * (this.#isOver ? 1.08 : 1);
    glass.shape(x, y, big * 2, big * 2, { color: [0.075, 0.055, 0.11], alpha: 0.78 * alpha, round: 999 });
    this.#ring.begin();
    this.#ring.put({ x, y, r: big, half: die.r * 0.026, part: 1, tint: LILAC, alpha: (this.#isOver ? 0.9 : 0.42) * alpha });
    veil.eyes.put({ x, y: y + glass.comes.down, size, color: this.#isOver ? WHITE : LILAC, alpha: alpha * glass.comes.seen, open: this.#lid.at, gaze: veil.gaze({ x, y }) });
    if (alpha > 0.5) this.#place(x, y, Math.max(FINGER, big * 2));
    else this.#hide();
  }
  #follows(parts: Parts, now: number, since: number): void {
    // What only comes past on the way to another level doesn't bring it.
    if (isInSight(parts) && (this.#seen > 0.5 || !isOnWay(parts) || isMeant(parts))) this.#lastAt = now;
    const [aim, room] = [now - this.#lastAt < STAYS ? 1 : 0, roomFor(parts)];
    const by = this.#play.veil.calm ? 1 : 1 - Math.exp(-since / 150);
    this.#seen += (aim - this.#seen) * by;
    this.#room += (room - this.#room) * by;
  }
  #opens(since: number): void {
    const { veil } = this.#play;
    const [lid, s] = [this.#lid, Math.min(since / 1000, 0.05)];
    const aim = veil.isAllSeen ? (this.#isOver ? 0.8 : 1) : this.#isOver ? 0.42 : 0;
    lid.speed += (190 * (aim - lid.at) - 19 * lid.speed) * s;
    lid.at = veil.calm ? aim : lid.at + lid.speed * s;
  }
  /** Whoever was on it with the keyboard stays on the planet. */
  #hide(): void {
    const button = this.#button;
    if (button.hidden) return;
    if (document.activeElement === button) button.parentElement?.focus({ preventScroll: true });
    [button.hidden, this.#isOver] = [true, false];
  }
  #place(x: number, y: number, long: number): void {
    const button = this.#button;
    const { isAllSeen } = this.#play.veil;
    button.hidden = false;
    if (button.ariaPressed !== String(isAllSeen)) {
      button.ariaPressed = String(isAllSeen);
      button.title = button.ariaLabel = isAllSeen ? say.hideSpoilers : say.showSpoilers;
    }
    const place = `translate(${Math.round(x - long / 2)}px, ${Math.round(y - long / 2)}px)`;
    if (button.style.transform !== place) Object.assign(button.style, { transform: place, width: `${long}px`, height: `${long}px` });
  }
}

/** Whether anything gives something away here: a cover, or a moon. */
function isInSight({ play, sky }: Parts): boolean {
  return play.hasSecret || sky.moons.list.some(({ word, up }) => up > 0.3 && play.secrets.ofWord(word) !== 0);
}
/** How near one is, from 0, where no single word can be made out, to 1. Its own wall is as near as any other one. */
export const nearness = ({ approach: { zoom }, sky: { opened } }: Pick<Parts, "approach" | "sky">): number => Math.max(smooth(FROM, TO, zoom.at), smooth(0.9, 1.7, opened.m));
/** Whether somebody comes nearer to what hides something. */
function isMeant(parts: Parts): boolean {
  const { play: { secrets }, round, approach: { zoom }, sky: { opened } } = parts;
  if (opened.is) return opened.isIn && isSpoilerWall(parts);
  return zoom.to > zoom.at && (zoom.to <= WHEELS || secrets.ofWord(round.words[round.goal]!) !== 0);
}
const isOnWay = ({ approach: { zoom }, sky: { opened } }: Parts): boolean => zoom.isAway || (opened.is && opened.way.isAway);
/** Before a wall of harmless words the die of a phone has gone to the edge of the window, and nothing there is covered. */
function roomFor(parts: Parts): number {
  const { side, sky: { opened } } = parts;
  if (!side || isSpoilerWall(parts)) return 1;
  return 1 - smooth(0.05, 0.4, clamp(Math.max(side.tower.full, opened.m / 2), 0, 1));
}
