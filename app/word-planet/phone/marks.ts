import { colorOf } from "../draw-words.ts";
import { LOOK } from "../groups.ts";
import type { Glass } from "../paint/glass.ts";
import { clamp, mix, type Point, smooth } from "../play.ts";
import type { Frame } from "./frame.ts";
import { type Place, RIGHT } from "./place.ts";

/** Pixels from the right edge, in a window that is 390 wide: where the marks end, the middle of the names of areas, where a thumb takes hold of them, and where it does beside covers. */
const [ENDS, NAMES, HOLDS, SLIM] = [20, 43, 60, 38];
/** How far one name is from the next beside the thumb. */
const APART = 47;
/** Pixels a millisecond: a thumb slower than this goes from name to name, and one faster than that along the marks. */
const [SLOW, FAST] = [0.16, 0.6];
/** So many groups the names may stand beside the mark at the thumb. */
const BESIDE = 7;
/** How many names have to run past in the last so many milliseconds until nobody has read one, and until some may have. */
const [LATELY, FLUNG, READ] = [120, 1.5, 0.75];
/** So many milliseconds the names take to come and to go, but for a third. */
const [COMES, GOES] = [58, 90];

/** All groups as marks at the right edge, in the colors of their areas. A thumb that runs along them has their names beside it. */
export class Marks {
  readonly #frame: Frame;
  #laidFor = "";
  readonly #ys: number[] = [];
  #parts: { from: number; to: number }[] = [];
  /** How much of the names is out, and how much will be. */
  pop = 0;
  #popTo = 0;
  /** Where the thumb is. */
  y = 0;
  /** The group that lies at the thumb, with parts of one, and the one that is chosen. */
  at = 0;
  chosen = 0;
  #speed = 0;
  #movedAt = 0;
  #seen: { now: number; at: number; y: number }[] = [];
  /** How bright each mark is, and the name of each area. */
  readonly #lit: Float32Array;
  readonly #litArea: Float32Array;

  constructor(frame: Frame) {
    this.#frame = frame;
    this.#lit = new Float32Array(frame.many);
    this.#litArea = new Float32Array(frame.areas.length);
  }
  /** In place of others, for the groups that are left. A thumb that held those holds these. */
  goesOn({ pop, y, isOn }: Marks): void {
    this.lay();
    if (!isOn) return;
    this.take(y, performance.now());
    this.pop = pop;
  }
  get isOn(): boolean {
    return this.#popTo === 1;
  }
  get #last(): number {
    return this.#frame.many - 1;
  }

  /** Each area as long as it has groups, and at least as long as its name. */
  lay(): void {
    const { s, wide, ceil, high, areas } = this.#frame;
    const key = `${wide} ${Math.round(ceil)} ${Math.round(high)}`;
    if (this.#laidFor === key) return;
    this.#laidFor = key;
    const gap = 10 * s;
    const longs = this.#longs(high - gap * areas.length);
    let y = ceil + 4 * s;
    this.#parts = areas.map(({ from, to }, i) => {
      const part = { from: y, to: y + longs[i]! };
      for (let g = from; g < to; g += 1) this.#ys[g] = y + ((g - from + 0.5) / (to - from)) * longs[i]!;
      y = part.to + gap;
      return part;
    });
  }
  #longs(free: number): number[] {
    const { s, areas, side } = this.#frame;
    const needs = side.areas.map(({ what }) => this.#frame.measure(LOOK[what].name, 15 * s) + 7 * s);
    const many = areas.map(({ from, to }) => to - from);
    const isShort = many.map(() => false);
    // Whoever gets as much as its name needs takes it from the others, and then one of those may be too short.
    for (;;) {
      const sum = (own: number[], isTold: boolean) => own.reduce((all, one, i) => all + (isShort[i] === isTold ? one : 0), 0);
      const pitch = (free - sum(needs, true)) / sum(many, false);
      const own = many.map((n, i) => (isShort[i] ? needs[i]! : n * pitch));
      const next = own.findIndex((long, i) => !isShort[i] && long < needs[i]!);
      if (next < 0 || !isShort.includes(false)) return own;
      isShort[next] = true;
    }
  }
  yOf(g: number): number {
    const k = clamp(Math.floor(g), 0, this.#last - 1);
    return mix(this.#ys[k]!, this.#ys[k + 1]!, g - k);
  }
  /** The group at a height, with parts of one. */
  #groupAt(y: number): number {
    if (y <= this.#ys[0]!) return 0;
    const k = this.#ys.findIndex((own) => own > y);
    return k < 0 ? this.#last : k - 1 + (y - this.#ys[k - 1]!) / (this.#ys[k]! - this.#ys[k - 1]!);
  }
  areaAt(y: number): number {
    const i = this.#parts.findIndex(({ to }) => y < to + 5 * this.#frame.s);
    return i < 0 ? this.#parts.length - 1 : i;
  }
  /** Whether a thumb takes hold of them there. Beside covers only the marks themselves are meant. */
  holds({ x, y }: Point, isSlim: boolean): boolean {
    const { wide, s, ceil, floor } = this.#frame;
    return x > wide - (isSlim ? SLIM : HOLDS) * s && y > ceil - 6 && y < floor + 6;
  }

  // --- The thumb.
  take(y: number, now: number): void {
    [this.#popTo, this.y, this.#speed, this.#movedAt] = [1, y, 0, now];
    this.at = this.#groupAt(y);
    this.chosen = Math.round(this.at);
    this.#seen = [{ now, at: this.at, y }];
  }
  /** Whoever goes slowly has the names standing still and goes over them, and whoever goes fast has them running past. So each can be hit, though its mark is thin. */
  move(y: number, now: number): void {
    const gap = clamp(now - this.#movedAt, 1, 60);
    const by = y - this.y;
    this.#speed = mix(Math.abs(by) / gap, this.#speed, Math.exp(-gap / 45));
    const fast = smooth(SLOW, FAST, this.#speed);
    const [there, slow] = [this.#groupAt(y), this.at + by / (APART * this.#frame.s)];
    this.at = mix(slow, slow + (there - slow) * (1 - Math.exp(-gap / 26)), fast);
    // The further the names are from their marks, the more they are drawn there.
    const off = this.at - there;
    if (Math.abs(off) > BESIDE) this.at = there + Math.sign(off) * (BESIDE + (Math.abs(off) - BESIDE) * 0.86);
    [this.y, this.#movedAt] = [y, now];
    this.#seen.push({ now, at: this.at, y });
    while (this.#seen.length > 2 && now - this.#seen[0]!.now > LATELY) this.#seen.shift();
    this.#chooses();
  }
  #chooses(): void {
    this.at = clamp(this.at, 0, this.#last);
    // It stays with one until the next is clearly meant.
    if (Math.abs(this.at - this.chosen) > 0.6) this.chosen = Math.round(this.at);
  }
  /** The thumb goes. After a quick swipe the names are still on their way to it, so that means the mark where it leaves. A thumb that is lifted rolls a little, and that chooses nothing else. */
  leave(now: number): number {
    const lately = this.#seen.find((one) => now - one.now <= LATELY);
    const past = lately ? Math.abs(this.y - lately.y) / (APART * this.#frame.s) : 0;
    this.at = mix(this.at, this.#groupAt(this.y), smooth(READ, FLUNG, past));
    this.#chooses();
    const before = this.#seen.findLast((one) => now - one.now > 50);
    if (before && Math.abs(before.y - this.y) < 9 && Math.abs(before.at - this.chosen) < 1) this.chosen = clamp(Math.round(before.at), 0, this.#last);
    this.#popTo = 0;
    return this.chosen;
  }
  drop(): void {
    this.#popTo = 0;
  }

  /** `lit` is the group in sight, or null where a whole area is. */
  tick(now: number, since: number, { lit, area }: { lit: number | null; area: number }): void {
    this.pop += (this.#popTo - this.pop) * (1 - Math.exp(-since / (this.#popTo ? COMES : GOES)));
    if (Math.abs(this.pop - this.#popTo) < 0.004) this.pop = this.#popTo;
    if (this.isOn) {
      if (now - this.#movedAt > 30) this.#speed *= Math.exp(-since / 60);
      // At its ends the last names come to the thumb by themselves.
      const { ceil, floor, s } = this.#frame;
      this.at -= ((smooth(ceil + 46 * s, ceil + 10 * s, this.y) - smooth(floor - 46 * s, floor - 10 * s, this.y)) * since) / 95;
      this.#chooses();
    }
    const [own, ownArea] = this.isOn ? [this.chosen, this.#frame.areaOf[this.chosen]!] : [lit, area];
    const quick = 1 - Math.exp(-since / 70);
    for (const g of this.#lit.keys()) this.#lit[g]! += ((g === own ? 1 : 0) - this.#lit[g]!) * quick;
    for (const i of this.#litArea.keys()) this.#litArea[i]! += ((i === ownArea ? 1 : 0) - this.#litArea[i]!) * quick;
  }

  // --- How it looks.
  /** The name of an area beside its marks, by its middle. */
  area(i: number): Place {
    const { s, wide } = this.#frame;
    const { from, to } = this.#parts[i]!;
    return { x: wide - NAMES * s, y: (from + to) / 2, size: 15 * s, turn: RIGHT, seen: mix(0.72, 1, this.#litArea[i]!) };
  }
  /** The names beside the thumb. Each comes out of its mark. */
  names(): { g: number; place: Place }[] {
    if (this.pop < 0.01) return [];
    const from = Math.max(0, Math.ceil(this.at - 6));
    return Array.from({ length: Math.min(this.#last, Math.floor(this.at + 6)) - from + 1 }, (_, k) => ({ g: from + k, place: this.name(from + k) }));
  }
  name(g: number): Place {
    const { s, wide, ceil, floor } = this.#frame;
    const [o, f, e] = [g - this.at, this.#lit[g]!, this.pop];
    const { name } = this.#frame.land(g);
    const [x, y] = [wide - (63 + 11 * f) * s, this.y + o * APART * s];
    const size = mix(5 * s, this.#frame.fitName(name, 196 * s, mix(20, 28, f) * s), e);
    const seen = e * e * smooth(5.7, 4.5, Math.abs(o)) * smooth(ceil - 4, ceil + 14 * s, y) * smooth(floor + 2, floor - 14 * s, y) * mix(0.86, 1, f);
    return { x: mix(wide - 26 * s, x, e) - this.#frame.measure(name, size), y: mix(this.#ys[g]!, y, e), size, turn: 0, seen };
  }
  draw(glass: Glass, seen: number): void {
    const { s, wide, areaOf, side } = this.#frame;
    const hint = side.play.hints.of("marks");
    const [top, foot] = [this.#ys[0]!, this.#ys[this.#last]!];
    for (const [g, y] of this.#ys.entries()) {
      const [lit, area] = [this.#lit[g]!, Math.max(this.#litArea[areaOf[g]!]!, hint)];
      // Those at both ends make room for the arrows of a hint.
      const gives = 1 - hint * smooth(34 * s, 24 * s, Math.min(y - top, foot - y));
      const wave = this.pop * smooth(1, 0, Math.abs(y - this.y) / (62 * s));
      const w = (7.5 + 2.5 * area + 5 * Math.max(lit, wave * 0.8)) * s;
      glass.shape(wide - ENDS * s - w / 2, y, w, (2.6 + 1.9 * lit) * s, { color: colorOf(this.#frame.land(g).area), alpha: seen * gives * Math.min(1, 0.56 + 0.26 * area + 0.4 * lit), round: 2.2 * s });
    }
  }
}
