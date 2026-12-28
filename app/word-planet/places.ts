import { type Block, type Column, type Laid, layColumns, type OnFace } from "./columns.ts";
import { COLUMNS, LOOK, OPEN, type Place } from "./groups.ts";
import { type Headroom, headroomOf } from "./headroom.ts";
import type { Look } from "./look.ts";
import { Opening } from "./opening.ts";
import { clamp, type Play, type Point, smooth } from "./play.ts";
import { Seam } from "./seam.ts";
import { plain, type Ring, uneven, Wheel } from "./wheel.ts";
import { LANDS, ROUND_OF_WORDS, type Word } from "./words.ts";

/** So much of what covers are smaller by also goes from between the columns below moons. */
const CLOSER = 0.42;

export interface Spot extends Point {
  turn: number;
}
/** One of the parts of a wheel: where its middle is along the wheel, and how long it is. */
export interface Part {
  middle: number;
  long: number;
}

/** Where everything stands: the round of all words, how long it is, and what lies where on it from the height that one sees it from. */
export class Places {
  readonly play: Play;
  /** Only those that have a game. A word is known by its place here, and by its number among all of them (`Word.at`), which stays the same whatever a filter leaves. */
  words: Word[] = [];
  n = 0;
  blocks: Block[] = [];
  /** The group of each word. */
  landAt = new Uint8Array(0);
  areas: { what: Place; from: number; to: number; start: number; long: number }[] = [];
  /** The place of each of all words, or of the closest one. */
  #places: Int16Array = new Int16Array(0);
  readonly wheel: Wheel;
  /** While the die brings a word from far away to a wall. */
  readonly seam = new Seam(ROUND_OF_WORDS.length);
  /** How many places the wheel has left out that way in all. */
  skipped = 0;
  /** The place of each word in its column. */
  cells: Column[] = [];
  /** How long all columns are together. */
  #span = 1;
  /** Which games of each word stand on the edge of its group, a bit for each. */
  onEdge: Uint16Array = new Uint16Array(0);
  /** Where covers lie on the face of the whole planet. */
  face: OnFace[] = [];
  #laidFor = "";
  look: Look;
  /** What it does for the signs in the sky, in the window that it was laid out for. */
  headroom: Headroom = { covers: 1, towers: 1, groups: 0, wheels: 0, moons: 0, column: 0 };
  landParts: Part[] = [];
  areaParts: Part[] = [];
  readonly #ranked: (number[] | undefined)[] = [];
  readonly #games: (number[] | undefined)[] = [];
  readonly tower = new Opening();

  constructor(play: Play, start = 0) {
    this.play = play;
    this.wheel = new Wheel(start, [plain(1), plain(1), plain(1)], { calm: play.calm });
    this.#lines(play.book.left());
    // Before anything has a place, everything stands on the wheels.
    this.look = { z: OPEN, x: 0, y: 0, r: 1, front: 0, long: 1, row: 1, s: 1, word: { deep: 0, size: 0 }, lands: [0, 0], areas: [0, 0] };
  }

  /** These words stand on the round, with their groups and areas. The others aren't there at all. */
  #lines(words: Word[]): void {
    const { play, wheel } = this;
    [this.words, this.n, this.landAt, this.blocks, this.areas, this.landParts, this.areaParts] = [words, words.length, new Uint8Array(words.length), [], [], [], []];
    const add = (parts: Part[], long: number) => parts.push({ middle: endOf(parts) + long / 2, long });
    let from = 0;
    for (const all of LANDS) {
      let to = from;
      while (to < words.length && words[to]!.at < all.to) to += 1;
      if (to === from) continue;
      const land = { ...all, from, to };
      this.landAt.fill(this.blocks.length, from, to);
      this.blocks.push({ land, start: 0, long: 1, lots: [] });
      const last = this.areas.at(-1);
      if (last?.what === land.area) last.to = to;
      else this.areas.push({ what: land.area, from, to, start: 0, long: 0 });
      add(this.landParts, Math.max(play.glass.measure(land.name, 22) + 64, Math.min(560, (to - from) * 7.5)));
      from = to;
    }
    for (const { what } of this.areas) add(this.areaParts, play.glass.measure(LOOK[what].name, 19) + 128);
    const long = ({ long: own }: Part) => own;
    const rings: Omit<Ring, "size">[] = [
      { of: (at) => this.unit(at), back: (unit) => this.back(unit) },
      uneven(this.blocks.map(({ land }) => land.to), 1, this.landParts.map(long)),
      uneven(this.areas.map(({ to }) => to), 1, this.areaParts.map(long)),
    ];
    // A hand that holds one goes on holding it.
    for (const [k, { of, back }] of rings.entries()) Object.assign(wheel.rings[k]!, { of, back });
    this.seam.counts(this.n);
    this.#places = placesOf(words);
    this.#laidFor = "";
  }
  /** Where a word stands here, or the closest one that is here, by its number among all of them. */
  placeOf(word: number): number {
    return this.#places[word]!;
  }
  /** Whether it is here itself. */
  has(word: number): boolean {
    return this.words[this.placeOf(word)]?.at === word;
  }
  /** Other words have games now. The one that stood in the middle stays there, or the closest that is left. Gives where each place went. */
  protected change(): (k: number) => number {
    const [before, { wheel }] = [this.words, this];
    const [at, isHeld] = [Math.round(wheel.at), wheel.held >= 0];
    const middle = before[this.wordAt(at)]!;
    const rest = wheel.isRunning && !isHeld ? before[this.wordAt(Math.round(wheel.rest))]! : null;
    const aside = wheel.at - at;
    this.seam.isOn = false;
    this.#ranked.length = this.#games.length = 0;
    this.#lines(this.play.book.left());
    this.built();
    this.lay();
    wheel.put(this.placeOf(middle.at) + (this.has(middle.at) ? aside : 0));
    if (rest) wheel.fly(this.short(this.placeOf(rest.at)), performance.now());
    return (k) => (before[k] ? this.placeOf(before[k].at) : k);
  }
  /** For whoever knows more about these words. */
  protected built(): void {}

  /** Other games stand on the words from now on. */
  forget(): void {
    this.#ranked.length = this.#games.length = 0;
  }
  /** True order in the open tower, even before the wall arrives. */
  ranked(k: number): number[] {
    return (this.#ranked[k] ??= this.play.book.best(this.words[k]!.at));
  }
  /** The narrow tower and the covers on the way there. */
  games(k: number): number[] {
    return (this.#games[k] ??= this.play.book.best(this.words[k]!.at, true));
  }

  /** Everything that depends on the size of the window. */
  lay(): void {
    const { play } = this;
    const key = `${play.wide} ${play.tall} ${play.glass.ratio}`;
    if (this.#laidFor === key) return;
    this.#laidFor = key;
    this.headroom = headroomOf(play, this);
    const { span, cells, face, onEdge } = this.laid();
    [this.#span, this.cells, this.face, this.onEdge] = [span, cells, face, onEdge];
    for (const area of this.areas) {
      const [first, last] = [this.blocks[this.landAt[area.from]!]!, this.blocks[this.landAt[area.to - 1]!]!];
      [area.start, area.long] = [first.start, last.start + last.long - first.start];
    }
  }
  protected laid(): Laid {
    return layColumns(this);
  }
  get span(): number {
    return this.#span;
  }
  /** How large everything is, against the window that it was drawn for. */
  get scale(): number {
    const { wide, tall } = this.play;
    return clamp(Math.min(wide / 1650, tall / 800), 0.6, 1.6);
  }
  /** 1 when moons stand above it and need room. */
  crown = 0;
  /** How much closer columns stand below moons where covers are smaller. Their words are smaller there as well, so none comes nearer to the next. The whole planet stays as it is. */
  closerAt(z: number): number {
    return 1 - CLOSER * (1 - this.headroom.covers) * this.crown * smooth(0, COLUMNS, z);
  }
  get closer(): number {
    return this.closerAt(this.look.z);
  }
  /** A window that is so low has room for two games above each other. */
  get isLow(): boolean {
    return this.play.tall < 480;
  }
  /** How much higher the window is than the one that all of this was drawn for. */
  get high(): number {
    return clamp(this.play.tall / 800 / this.scale, 1, 1.45);
  }

  // --- Where on the round something is.
  /** How far one word is from the next along the edge, in pixels. */
  get pitch(): number {
    return this.look.long / this.n;
  }
  /** From a place between words to one along the columns. */
  along(at: number): number {
    const rounds = Math.floor((at + 0.5) / this.n);
    const rest = at + 0.5 - rounds * this.n;
    const { land: { from, to }, start, long } = this.blocks[this.landAt[Math.min(this.n - 1, Math.floor(rest))]!]!;
    return rounds * this.#span + start + ((rest - from) / (to - from)) * long;
  }
  /** And back. */
  atAlong(x: number): number {
    const rounds = Math.floor(x / this.#span);
    const rest = x - rounds * this.#span;
    const { land: { from, to }, start, long } = this.#blockAt(rest, (block) => block.start);
    return rounds * this.n + from + ((rest - start) / long) * (to - from) - 0.5;
  }
  #blockAt(rest: number, begins: (block: Block) => number): Block {
    let [low, high] = [0, this.blocks.length];
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (begins(this.blocks[middle]!) <= rest) low = middle;
      else high = middle;
    }
    return this.blocks[low]!;
  }
  /** In words, but as far apart as they are seen now. */
  unit(at: number): number {
    const { row } = this.look;
    return row === 1 ? at : ((1 - row) * this.n * this.along(at)) / this.#span + row * (at + 0.5) - 0.5;
  }
  back(unit: number): number {
    const { row } = this.look;
    if (row === 1) return unit;
    if (row === 0) return this.atAlong(((unit + 0.5) / this.n) * this.#span);
    const rounds = Math.floor((unit + 0.5) / this.n);
    const rest = unit + 0.5 - rounds * this.n;
    const begins = ({ start, land }: Block) => ((1 - row) * this.n * start) / this.#span + row * land.from;
    const block = this.#blockAt(rest, begins);
    const next = this.blocks[block.land.to === this.n ? -1 : this.landAt[block.land.to]!];
    const [a, b] = [begins(block), next ? begins(next) : this.n];
    return rounds * this.n + block.land.from + ((rest - a) / (b - a)) * (block.land.to - block.land.from) - 0.5;
  }
  /** A word's own place, in the same measure. */
  unitOf(k: number): number {
    const { row } = this.look;
    const own = this.wrap(k);
    return (row === 1 ? own : ((1 - row) * this.n * this.cells[own]!.middle) / this.#span + row * (own + 0.5) - 0.5) + (k - own);
  }
  /** A place in the round of columns, as a unit. */
  inColumns(x: number): number {
    return (this.n * x) / this.#span - 0.5;
  }
  /** The short way around, in units. */
  near(o: number): number {
    return o - Math.round(o / this.n) * this.n;
  }
  /** How far a word is turned from the top, the short way around. */
  turnOf(k: number): number {
    const o = this.seam.isOn ? this.awayOf(k) : this.near(this.unitOf(this.wrap(k)) - this.unit(this.wheel.at));
    return (o * this.pitch + this.tower.aside(o)) / this.look.r;
  }
  turnAt(at: number): number {
    return (this.near(this.unit(at) - this.unit(this.wheel.at)) * this.pitch) / this.look.r;
  }
  wrap(k: number): number {
    return ((k % this.n) + this.n) % this.n;
  }
  /** The word that stands at a place of the wheel. */
  wordAt(place: number): number {
    return this.wrap(place + this.seam.offAt(place));
  }
  /** The same word, on the round where it is closest. */
  short(k: number, from = this.wheel.at): number {
    return this.seam.placeOf(k, from);
  }
  /** How many words lie between the middle and that one, the short way around. */
  awayOf(k: number): number {
    return this.short(k) - this.wheel.at;
  }
  spotAt(turn: number, high: number): Spot {
    const { x, y, r, front } = this.look;
    const all = turn + front;
    return { x: x + Math.sin(all) * (r + high), y: y - Math.cos(all) * (r + high), turn: all };
  }
  /** Where its edge is, at the side that one stands before. */
  get edge(): Point {
    return this.spotAt(0, 0);
  }
  /** Where the word in the middle stands. */
  get front(): Point {
    return this.edge;
  }
  polar({ x, y }: Point): { turn: number; under: number } {
    const [dx, dy] = [x - this.look.x, this.look.y - y];
    const turn = Math.atan2(dx, dy) - this.look.front;
    return { turn: turn - Math.round(turn / (2 * Math.PI)) * 2 * Math.PI, under: this.look.r - Math.hypot(dx, dy) };
  }
  /** How far along the edge a point is from the front. */
  aside({ x, y }: Point): number {
    const { x: cx, y: cy, front } = this.look;
    return (x - cx) * Math.cos(front) + (y - cy) * Math.sin(front);
  }

  /** The word at the top. */
  get center(): number {
    return this.wordAt(Math.round(this.wheel.at));
  }
  /** From which place to which words may be in sight. */
  reach(more = 0): number {
    const { r, front } = this.look;
    const across = ((Math.abs(Math.cos(front)) * this.play.wide + Math.abs(Math.sin(front)) * this.play.deep) / 2 + more) / r;
    const turn = across >= 0.98 ? Math.PI : Math.asin(across);
    return (turn * r) / this.pitch;
  }
  /** As large as a word can be in some room. */
  fit(text: string, room: number, most: number): number {
    const { glass } = this.play;
    const wide = glass.measure(text, most);
    if (wide <= room) return most;
    // Smaller letters are narrower, so the second look is the right one.
    const size = (most * room) / wide;
    return Math.min(most, (size * room) / glass.measure(text, size));
  }
}

/** For each of all words its place among those, or that of the closest one around the round. */
function placesOf(words: Word[]): Int16Array {
  const all = ROUND_OF_WORDS.length;
  let next = 0;
  return Int16Array.from({ length: words.length > 0 ? all : 0 }, (_, word) => {
    while (next < words.length && words[next]!.at < word) next += 1;
    const [after, before] = [next % words.length, (next + words.length - 1) % words.length];
    const far = (k: number, way: number) => (((words[k]!.at - word) * way) % all + all) % all;
    return far(after, 1) <= far(before, -1) ? after : before;
  });
}

export const endOf = (parts: Part[]): number => {
  const last = parts.at(-1);
  return last ? last.middle + last.long / 2 : 0;
};
