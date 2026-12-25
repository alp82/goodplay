import type { Ball } from "../look.ts";
import { clamp, type Point, smooth } from "../play.ts";
import type { Side } from "../side.ts";
import type { Fit, Frame } from "./frame.ts";
import { below, keyOf, nearest, on, type Place, RIGHT, type Spoke, type Step } from "./place.ts";
import { gapped, type Units } from "./units.ts";

/** Where its turning point and its edge are, where words begin, and where somebody turns it. In a window that is 390 wide. */
const [CENTER, RIM, LEFT, HAND] = [-1500, 338, 20, 150];
/** So many covers a word has. */
const MANY = 2;
/** Room between two groups, in words: the name of the next one stands there, on a spoke of its own, so far before its first word. */
const [GAP, BEFORE] = [1.4, 1.12];
/** So far below the page's head the name of the group stays where one is. It leaves when its last word has only so much more room below it. */
const [STICKS, LAST] = [20, 28];

/** How large its name is, and how small it becomes at most so that its sign has room beside it: so wide is one, from the name to the covers of the first word. */
const [NAME, SMALLEST, SIGN] = [25, 19.5, 82];

/** The words of a group: the same wheel as the fan, only nearer. Each word has a spoke, and its covers stand at the end of it, inside the edge. */
export class Near implements Step {
  at = 0;
  readonly units: Units;
  readonly #side: Side;
  readonly #frame: Frame;
  constructor(side: Side, frame: Frame) {
    [this.#side, this.#frame] = [side, frame];
    this.units = gapped(side.blocks.map(({ land }) => land.from), side.n, GAP);
  }
  ball(): Ball {
    const { s, mid } = this.#frame;
    return { x: CENTER * s, y: mid, r: (RIM - CENTER) * s, front: RIGHT };
  }
  get #far(): number {
    return (HAND - CENTER) * this.#frame.s;
  }
  /** From the turning point to where names begin. */
  get #left(): number {
    return (LEFT - CENTER) * this.#frame.s;
  }
  /** How many words stand above the middle when a group has just begun, below its name. */
  get #lead(): number {
    const { s, mid, ceil, high } = this.#frame;
    return Math.max(3, Math.round((mid - ceil - 64 * s) / clamp(high / 12.6, 41 * s, 53 * s)));
  }
  /** How far one word is from the next. The name of a group that has just begun stands just where it stays then. */
  get pitch(): number {
    const { s, mid, ceil } = this.#frame;
    return (Math.atan((mid - ceil - STICKS * s) / this.#left) * this.#far) / (this.#lead + BEFORE);
  }
  #off(unit: number): number {
    return nearest(unit - this.units.of(this.at), this.units.all);
  }
  #a(unit: number): number {
    return clamp((this.#off(unit) * this.pitch) / this.#far, -0.8, 0.8);
  }
  get front(): number {
    return this.#side.wrap(Math.round(this.at));
  }
  /** The word in the middle when a group has just begun at the top. */
  startOf(g: number): number {
    const { from, to } = this.#frame.land(g);
    return from + Math.min(this.#lead, to - from - 1);
  }
  /** How many pixels it is from here to the beginning of a group. */
  away(g: number): number {
    return this.#off(this.units.of(this.startOf(g))) * this.pitch;
  }
  /** Which place of the wheel is so many pixels from here. */
  placeFrom(pixels: number): number {
    return this.units.back(this.units.of(this.at) + pixels / this.pitch);
  }

  words(): number[] {
    const { n } = this.#side;
    const many = Math.min(Math.ceil(this.#frame.high / 2 / this.pitch) + 2, Math.floor((n - 1) / 2));
    return Array.from({ length: many * 2 + 1 }, (_, k) => this.#side.wrap(this.front + k - many));
  }
  covers(): number[] {
    return this.words().flatMap((k) => this.#side.games(k).slice(0, MANY).map((_, j) => keyOf(k, j)));
  }
  names(): number[] {
    const here = this.#frame.g(this.front);
    return [-2, -1, 0, 1, 2].map((by) => this.#frame.wrapLand(here + by));
  }
  get #tile(): number {
    return this.pitch * 0.86 * 0.75;
  }
  /** From where to where the covers go, from the turning point. */
  get #ring(): { from: number; to: number } {
    const { s } = this.#frame;
    const to = (RIM - CENTER - 7) * s;
    return { from: to - MANY * (this.#tile + 4 * s) + 4 * s, to };
  }
  /** Where one of the covers of a word stands in the middle of the window, and how wide it is. */
  column(j: number): { x: number; size: number } {
    const { s } = this.#frame;
    const size = this.#tile;
    return { x: CENTER * s + this.#ring.from + size / 2 + j * (size + 4 * s), size };
  }
  /** What goes up leaves below the name of its group. */
  #air(y: number): number {
    const { ceil, floor, s } = this.#frame;
    return smooth(ceil + 42 * s, ceil + 60 * s, y) * smooth(floor + 14, floor - 10, y);
  }
  /** So far away that it leaves with the wheel and needs no fading. */
  #isOutside(y: number): boolean {
    const { high, mid, s } = this.#frame;
    return Math.abs(y - mid) > Math.max(high * 0.72, this.#side.play.deep - mid + 50 * s);
  }
  cover(k: number, j: number): Place {
    const a = this.#a(this.units.of(k));
    const { y } = this.#leftAt(a);
    const { x, size } = this.column(Math.min(j, this.#side.games(k).length - 1) % MANY);
    const place = { ...on(this.ball(), a, x - RIM * this.#frame.s), size, turn: a, seen: this.#isOutside(y) ? 1 : this.#air(y), light: 0.98 };
    return j < MANY ? place : below(place);
  }
  /** Names begin in one line, although they stand on spokes. */
  #leftAt(a: number): Point {
    return on(this.ball(), a, this.#left / Math.cos(clamp(a, -0.35, 0.35)) - this.ball().r);
  }
  /** How large a word can be so that it has room wherever it goes. */
  #fit(k: number): Fit {
    const { s, high, share } = this.#frame;
    const most = Math.asin(clamp((high / 2 - 40 * s) / this.#far, 0, 0.9));
    const room = this.#ring.from - 9 * s - this.#left / Math.cos(most);
    return this.#frame.fit(this.#frame.text(k), room, { most: (share[k]! < 0.12 ? 20 : share[k]! < 0.4 ? 18.5 : 17.5) * s, least: 15.2 * s });
  }
  word(k: number): Place {
    const a = this.#a(this.units.of(k));
    const at = this.#leftAt(a);
    const { size, stack } = this.#fit(k);
    return { ...at, size, stack, turn: a, seen: this.#air(at.y) * (this.#frame.share[k]! < 0.4 ? 1 : 0.9) };
  }
  /** The name of a group has the spoke before its words. Up at the top it stays as long as they do, and stands level there. */
  name(g: number): Place {
    const { s, ceil, floor, mid } = this.#frame;
    const { name, from, to } = this.#frame.land(g);
    const size = Math.max(SMALLEST * s, this.#frame.fitName(name, this.column(0).x - this.column(0).size / 2 - (18 + SIGN) * s, NAME * s));
    const level = (unit: number) => {
      const a = this.#a(unit);
      return { a, y: mid + this.#left * (Math.abs(a) < 0.35 ? Math.tan(a) : Math.sign(a) * (Math.tan(0.35) + Math.abs(a) - 0.35)) };
    };
    const own = level(this.units.of(from) - BEFORE);
    const top = ceil + STICKS * s;
    const next = level(this.units.of(to - 1) + 1 + GAP - BEFORE).y;
    const y = Math.max(own.y, Math.min(top, next - LAST * s - (1 + GAP - BEFORE) * this.pitch));
    const seen = this.#isOutside(y) ? 1 : smooth(ceil - 10 * s, ceil + 8 * s, y) * smooth(floor + 6, floor - 16, y);
    return { x: 18 * s, y, size, turn: own.a * smooth(top + 4 * s, top + 60 * s, own.y), seen };
  }
  wedge(i: number): number {
    const off = this.#off(this.units.of(this.#frame.land(this.#frame.areas[i]!.from).from) - 1.7);
    return clamp((off * this.pitch) / this.#far, -2.4, 1.5) + (off / this.units.all) * 0.1;
  }
  spokes(): number[] {
    return [...this.words(), ...this.names().map((g) => this.#side.n + g)];
  }
  spoke(id: number): Spoke {
    const { s } = this.#frame;
    const { n } = this.#side;
    const unit = id < n ? this.units.of(id) + 0.5 : this.units.of(this.#frame.land(id - n).from) - 0.55;
    return { a: this.#a(unit), from: (6 - CENTER) * s, to: this.ball().r - 3 * s, seen: 0.17 };
  }
}
