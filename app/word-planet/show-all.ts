import { colorOf } from "./draw-words.ts";
import { OPEN } from "./groups.ts";
import type { Foot } from "./moons/opened.ts";
import type { Parts } from "./parts.ts";
import type { Color } from "./paint/looks.ts";
import { clamp, type Play, type Point, smooth } from "./play.ts";
import type { Side } from "./side.ts";
import type { Word } from "./words.ts";

/** Where the sign stands: its middle, how it is turned there, and 1 / radius of the arc that it stands on. */
interface Stand extends Point {
  turn: number;
  bend: number;
  size: number;
  color: Color;
  alpha: number;
}
const [SHOW, HIDE] = ["Show all", "Hide all"];
/** Its letters, and the room between them and the eye, in lengths of the eye. */
const [LETTERS, APART] = [0.74, 0.32];
/** So much of the word's size it has beside it, and so much of its color goes over into white, because it is far from the word's own brightness otherwise. */
const [PART, LIGHTER] = [0.74, 0.5];
/** A finger needs that much room, in pixels. */
const FINGER = 48;

/** The eye with "Show all" beside a word that gives a story away, and "Hide all" once nothing is hidden any more. It is drawn with everything else, and `button` lies where one presses it. */
export class ShowAll {
  readonly #play: Play;
  readonly #button: HTMLButtonElement;
  /** How far the eye is open. It swings a little. */
  readonly #lid = { at: 0, speed: 0 };
  #isOver = false;
  #isSeen = false;
  readonly #stops: () => void;
  /** Where it ends on the right, for the die that stands beside it. 0 while it isn't there. */
  end = 0;

  constructor(play: Play, button: HTMLButtonElement) {
    [this.#play, this.#button, this.#lid.at] = [play, button, play.veil.isAllSeen ? 1 : 0];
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
    this.#stops = () => {
      for (const [what, then] of Object.entries(all)) button.removeEventListener(what, then);
      button.hidden = true;
    };
  }
  leave(): void {
    this.#stops();
  }

  #long(size: number): number {
    return size * (1 + APART) + this.#play.glass.measure(SHOW, size * LETTERS);
  }
  draw(parts: Parts, since: number): void {
    const { veil } = this.#play;
    const [lid, s] = [this.#lid, Math.min(since / 1000, 0.05)];
    const aim = veil.isAllSeen ? 1 : this.#isOver ? 0.42 : 0;
    lid.speed += (190 * (aim - lid.at) - 19 * lid.speed) * s;
    lid.at = veil.calm ? aim : lid.at + lid.speed * s;
    [this.#isSeen, this.end] = [false, 0];
    const own = wordsOf(parts);
    if (own && this.#play.secrets.of(own.words) !== 0) this.#puts(parts, own);
    if (!this.#isSeen && !this.#button.hidden) this.#hide();
  }
  /** Whoever was on it with the keyboard stays on the planet. */
  #hide(): void {
    if (document.activeElement === this.#button) this.#button.parentElement?.focus({ preventScroll: true });
    this.#button.hidden = true;
  }
  #puts(parts: Parts, { words, seen, isMoon }: Shown): void {
    const { side, sky: { opened } } = parts;
    const own = colorOf(words.at(-1)!.area);
    const color: Color = side ? own : [own[0] + (1 - own[0]) * LIGHTER, own[1] + (1 - own[1]) * LIGHTER, own[2] + (1 - own[2]) * LIGHTER];
    if (side) this.#put({ ...atSide(side, words, { isMoon, long: this.#long(22 * side.scale) }), turn: 0, bend: 0, color, alpha: seen });
    else if (isMoon) opened.foot && this.#put({ ...this.#behind(opened.foot, 0), color, alpha: seen });
    else this.#put({ ...this.#atWord(parts), color, alpha: seen });
  }
  /** Under the word while its tower is open, and behind it before the wall. */
  #atWord({ round, approach: { zoom: { at: z } } }: Parts): Pick<Stand, "x" | "y" | "turn" | "bend" | "size"> {
    const { look: { x, y } } = round;
    const { x: wx, y: wy, size } = round.wordSpot(round.center);
    const r = Math.hypot(wx - x, wy - y);
    const half = this.#play.glass.measure(round.words[round.center]!.text, size) / 2;
    return this.#behind({ x, y, r, half, size, turn: Math.atan2(wx - x, y - wy) }, 1 - smooth(6.7, 7.6, z), smooth(6.1, 7.1, z));
  }
  /** Behind a line of words on an arc. `below` leads it under them, and `aside` from their middle to their end. */
  #behind({ x, y, r, half, size, turn = 0 }: Foot, below: number, aside = 1): Pick<Stand, "x" | "y" | "turn" | "bend" | "size"> {
    const own = clamp(size * PART, 22, 96);
    const deep = r - below * (size * 0.5 + own * 0.72);
    const all = turn + (aside * (half + size * 0.5 + this.#long(own) / 2)) / deep;
    return { x: x + Math.sin(all) * deep, y: y - Math.cos(all) * deep, turn: all, bend: 1 / deep, size: own };
  }

  #put({ x, y, turn, bend, size, color, alpha }: Stand): void {
    if (alpha < 0.01) return;
    const { glass, veil, wide } = this.#play;
    const long = this.#long(size);
    const at = (along: number) => {
      const angle = along * bend;
      const [dx, dy] = bend === 0 ? [along, 0] : [Math.sin(angle) / bend, (1 - Math.cos(angle)) / bend];
      return { x: x + dx * Math.cos(turn) - dy * Math.sin(turn), y: y + dx * Math.sin(turn) + dy * Math.cos(turn), turn: turn + angle };
    };
    const lit: Color = this.#isOver ? [1, 1, 1] : color;
    const eye = at((size - long) / 2);
    veil.eyes.put({ ...eye, size, color: lit, alpha, open: this.#lid.at, gaze: veil.gaze(eye) });
    const letters = at(size * (1 + APART) - long / 2);
    glass.say(veil.isAllSeen ? HIDE : SHOW, letters.x, letters.y, size * LETTERS, { turn: letters.turn, bend, align: "left", color: lit, alpha, halo: 0.9 });
    this.end = Math.min(wide, x + long / 2) * (alpha > 0.1 ? 1 : 0);
    if (alpha > 0.5) this.#place({ x, y }, long + size * 0.6, Math.max(FINGER, size * 1.4));
  }
  #place({ x, y }: Point, long: number, high: number): void {
    const button = this.#button;
    this.#isSeen = true;
    button.hidden = false;
    const says = this.#play.veil.isAllSeen ? HIDE : SHOW;
    if (button.textContent !== says) button.textContent = says;
    const place = `translate(${Math.round(x - long / 2)}px, ${Math.round(y - high / 2)}px)`;
    if (button.style.transform !== place) Object.assign(button.style, { transform: place, width: `${long}px`, height: `${high}px` });
  }
}

interface Shown {
  words: Word[];
  seen: number;
  isMoon: boolean;
}
/** The words whose games fill the sky or stand in the open tower, and how much of a sign is there beside them. */
function wordsOf({ round, spin, approach: { zoom }, sky: { opened } }: Parts): Shown | null {
  if (opened.m > 1) return { words: opened.list.map(({ word }) => word), seen: smooth(1.3, 1.9, opened.m), isMoon: true };
  if (zoom.at < OPEN - 0.5 || spin.isRunning) return null;
  return { words: [round.words[round.center]!], seen: smooth(OPEN - 0.4, OPEN, zoom.at) * (1 - smooth(0, 0.6, opened.m)) * smooth(0.6, 0.95, round.tower.openAt(round.near(round.center - round.wrap(round.wheel.at)))), isMoon: false };
}
/** On a phone under the word on the rows, and above it on the ground before the wall. */
function atSide(side: Side, words: Word[], { isMoon, long }: { isMoon: boolean; long: number }): Point & { size: number } {
  const { scale: s, look: { z } } = side;
  const [first] = side.text.foot(words);
  const foot = { x: 20 * s + long / 2, y: first!.y - first!.size * 0.5 - 17 * s };
  const end = isMoon ? null : side.text.endOf(side.center);
  const e = isMoon ? 1 : smooth(6.2, 7.5, z);
  const from = end ? { x: end.x + end.w / 2 - long / 2, y: end.y + end.size * 0.5 + 18 * s } : foot;
  return { x: from.x + (foot.x - from.x) * e, y: from.y + (foot.y - from.y) * e, size: 22 * s };
}
