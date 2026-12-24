import type { Color } from "./paint/looks.ts";
import { Rings } from "./paint/ring.ts";
import type { Parts } from "./parts.ts";
import { isSpoilerWall } from "./place-die.ts";
import { clamp, type Play, smooth } from "./play.ts";

/** How far it is from the middle of the die to that of the eye, and how large the eye and its glass are, in sizes of the die. */
const [ASIDE, LONG, AROUND] = [2.24, 1.22, 0.94];
/** A finger needs that much room, in pixels. */
const FINGER = 48;
/** So long it stays after the last cover that gives something away has gone, in milliseconds. So it doesn't flicker while somebody turns. */
const STAYS = 2000;
const [LILAC, WHITE]: [Color, Color] = [[0.86, 0.8, 1], [1, 1, 1]];

/** The eye to the right of the die: closed while spoilers are covered, and open when they are shown. It is there only where there are any. It is drawn with everything else, and `button` lies where one presses it. */
export class SpoilerEye {
  readonly #play: Play;
  readonly #button: HTMLButtonElement;
  readonly #ring: Rings;
  /** How far it is open. It swings a little. */
  readonly #lid = { at: 0, speed: 0 };
  readonly #stop: () => void;
  #isOver = false;
  #lastAt = -STAYS;
  /** From 0 to 1, how much of it is there. */
  seen = 0;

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
    // What only comes past on the way to another level doesn't bring it.
    if (isInSight(parts) && (this.seen > 0.5 || !isOnWay(parts))) this.#lastAt = now;
    const aim = now - this.#lastAt < STAYS ? 1 : 0;
    this.seen = veil.calm ? aim : this.seen + (aim - this.seen) * (1 - Math.exp(-since / 150));
    this.#opens(since);
    const { die } = parts.spin;
    const alpha = this.seen * die.alpha * roomFor(parts);
    if (alpha < 0.01) return this.#hide();
    const [x, y, size] = [die.x + die.r * ASIDE, die.y, die.r * LONG];
    const big = die.r * AROUND * (this.#isOver ? 1.08 : 1);
    glass.shape(x, y, big * 2, big * 2, { color: [0.075, 0.055, 0.11], alpha: 0.78 * alpha, round: 999 });
    this.#ring.begin();
    this.#ring.put({ x, y, r: big, half: die.r * 0.026, part: 1, tint: LILAC, alpha: (this.#isOver ? 0.9 : 0.42) * alpha });
    veil.eyes.put({ x, y, size, color: this.#isOver ? WHITE : LILAC, alpha, open: this.#lid.at, gaze: veil.gaze({ x, y }) });
    if (alpha > 0.5) this.#place(x, y, Math.max(FINGER, big * 2));
    else this.#hide();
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
      button.title = button.ariaLabel = isAllSeen ? "Hide spoilers" : "Show spoilers";
    }
    const place = `translate(${Math.round(x - long / 2)}px, ${Math.round(y - long / 2)}px)`;
    if (button.style.transform !== place) Object.assign(button.style, { transform: place, width: `${long}px`, height: `${long}px` });
  }
}

/** Whether anything gives something away here: a cover, or a moon. */
function isInSight({ play, sky }: Parts): boolean {
  return play.hasSecret || sky.moons.list.some(({ word, up }) => up > 0.3 && play.secrets.ofWord(word) !== 0);
}
const isOnWay = ({ approach: { zoom }, sky: { opened } }: Parts): boolean => zoom.isAway || (opened.is && opened.way.isAway);
/** Before a wall of harmless words the die of a phone has gone to the edge of the window, and nothing there is covered. */
function roomFor(parts: Parts): number {
  const { side, sky: { opened } } = parts;
  if (!side || isSpoilerWall(parts)) return 1;
  return 1 - smooth(0.05, 0.4, clamp(Math.max(side.tower.full, opened.m / 2), 0, 1));
}
