import { type Block, type Column, type Laid, layColumns, type OnFace } from "./columns.ts";
import { drawLots } from "./draw-lots.ts";
import { drawTowers } from "./draw-towers.ts";
import { drawTitles } from "./draw-titles.ts";
import { drawWords, type Told, type WordPlace, wordSpot } from "./draw-words.ts";
import { type Look, lookAt, OPEN_AT, OPEN_AT_LOW } from "./look.ts";
import { Opening, type Room } from "./opening.ts";
import { clamp, type Play, type Point, smooth } from "./play.ts";
import { plain, type Ring, uneven, Wheel } from "./wheel.ts";
import { COLUMNS, LOOK, OPEN, type Place, WALL, WHEELS } from "./groups.ts";
import { type Land, LANDS, ROUND_OF_WORDS, type Word } from "./words.ts";

export interface Spot extends Point {
  turn: number;
}
/** One of the parts of a wheel: where its middle is along the wheel, and how long it is. */
export interface Part {
  middle: number;
  long: number;
}
/** What lies under a hand. */
export type Under = { what: "word"; k: number } | { what: "land"; land: number } | { what: "area"; area: number } | null;
/** The games of a word as far as they are known, and how far somebody has rolled them. */
export type Rolled = { games: number[]; wheel: Wheel } | null;

/** How far one cover of a wall is from the next, in covers. */
export const GAP = 0.075;
/** How wide the open tower is, in covers. */
export const FIVE = 5;
/** How much larger covers are before the wall than in the open tower. */
const LARGER = 1.3;

/**
 * The planet of words as a map: from the whole of it over its groups with columns of words, its three wheels and the open tower of one word to a wall of its games that goes on to both sides, without a jump anywhere.
 * Everything lies on one round. How long that round is and how large the planet are what "near" means (`look.ts`). Whatever is there at two resting places goes from its one place to the other one, a little later the further it is from the pointer (`eye`).
 * One angle, `look.front`, says which side of it one stands before: 0 is its top, and a quarter of a turn its right side.
 */
export class Round {
  /** Whether its groups and areas have wheels of their own. */
  readonly hasWheels: boolean = true;
  readonly play: Play;
  readonly words: Word[] = ROUND_OF_WORDS;
  readonly n = ROUND_OF_WORDS.length;
  readonly blocks: Block[] = [];
  /** The group of each word. */
  readonly landAt: Uint8Array;
  readonly areas: { what: Place; from: number; to: number; start: number; long: number }[] = [];
  readonly wheel: Wheel;
  /** The place of each word in its column. */
  cells: Column[] = [];
  /** How long all columns are together. */
  #span = 1;
  /** Which of the covers on the edge of its group each word has, or -1. */
  lotOf: Int16Array = new Int16Array(0);
  /** Where covers lie on the face of the whole planet. */
  face: OnFace[] = [];
  #laidFor = "";
  look: Look;
  told: Told[] = [];
  /** The word that a mouse points at. Its games stand on the edge of its group, and those of the one before go. */
  hover = -1;
  readonly peeks = new Map<number, { k: number; before: number; since: number }>();
  readonly grown = new Map<number, number>();
  /** 1 when moons stand above it and need room, and by that how much of the upper rows of covers goes and how low its towers are. */
  crown = 0;
  flat = 0;
  low = 0;
  /** Words that shine, because they stand in the sentence, or because they are up there as moons. */
  lit = new Set<number>();
  caught = new Set<number>();
  /** Which wheel a mouse points at, and which group. */
  over = -1;
  overLand = -1;
  /** What the keys would press: an area, a group or a word, or -1. */
  litArea = -1;
  litLand = -1;
  litWord = -1;
  /** How far the two inner wheels are ahead of the shaft while the die turns them, in their own units, and how far they moved in the last picture, in pixels. */
  readonly slip: [lands: number, areas: number] = [0, 0];
  readonly moves: [lands: number, areas: number] = [0, 0];
  readonly #were: [lands: number, areas: number] = [0, 0];
  readonly landParts: Part[];
  readonly areaParts: Part[];
  readonly #games: (number[] | undefined)[] = [];
  /** How far everything has moved along the edge since the last picture, in pixels. */
  moved = 0;
  #last = 0;
  /** The group whose name stands in the middle of the planet, and goes from there to its columns. */
  hub = -1;
  readonly place: WordPlace = { turn: 0, deep: 0, size: 0, seen: 1, own: 0 };

  constructor(play: Play, start = 0) {
    this.play = play;
    this.landAt = new Uint8Array(this.n);
    const landParts: Part[] = [];
    const areaParts: Part[] = [];
    const add = (parts: Part[], long: number) => parts.push({ middle: endOf(parts) + long / 2, long });
    for (const [index, land] of LANDS.entries()) {
      this.blocks.push({ land, start: 0, long: 1, lots: [] });
      this.landAt.fill(index, land.from, land.to);
      const last = this.areas.at(-1);
      if (last?.what === land.area) last.to = land.to;
      else this.areas.push({ what: land.area, from: land.from, to: land.to, start: 0, long: 0 });
      add(landParts, Math.max(play.glass.measure(land.name, 22) + 64, Math.min(560, (land.to - land.from) * 7.5)));
    }
    for (const { what } of this.areas) add(areaParts, play.glass.measure(LOOK[what].name, 19) + 128);
    [this.landParts, this.areaParts] = [landParts, areaParts];
    const long = ({ long: own }: Part) => own;
    const rings: Ring[] = [
      { ...plain(1), of: (at) => this.unit(at), back: (unit) => this.back(unit) },
      uneven(this.blocks.map(({ land }) => land.to), 1, landParts.map(long)),
      uneven(this.areas.map(({ to }) => to), 1, areaParts.map(long)),
    ];
    this.wheel = new Wheel(start, rings, { calm: play.calm });
    // Before anything has a place, everything stands on the wheels.
    this.look = { z: OPEN, x: 0, y: 0, r: 1, front: 0, long: 1, row: 1, s: 1, word: { deep: 0, size: 0 }, lands: [0, 0], areas: [0, 0] };
  }

  isLit(k: number): boolean {
    return this.lit.has(k) || this.caught.has(k);
  }
  /** The best games of a word, by its place here. */
  games(k: number): number[] {
    return (this.#games[k] ??= this.play.book.best(this.words[k]!.at));
  }

  // --- How it looks from each height.
  /** Everything that depends on the size of the window. */
  lay(): void {
    const { play } = this;
    const key = `${play.wide} ${play.tall}`;
    if (this.#laidFor === key) return;
    this.#laidFor = key;
    const { span, cells, face, lotOf } = this.laid();
    [this.#span, this.cells, this.face, this.lotOf] = [span, cells, face, lotOf];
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
  at(z: number): Look {
    this.lay();
    return lookAt(this, z);
  }
  /** Sees it from a height. What was at the top stays there. */
  settle(look: Look): void {
    this.look = look;
    const [words, lands, areas] = this.wheel.rings as [Ring, Ring, Ring];
    this.tower.set(this.room(), this.pitch);
    [words.size, lands.size, areas.size] = [this.pitch + this.tower.more, look.s, look.s];
    // A key that is held passes about one screen in a second.
    this.wheel.fastest = clamp((this.inSight / words.size) * 1.1, 24, 420);
  }

  /** How much of its edge a window shows, in pixels. */
  get inSight(): number {
    return this.play.wide;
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
    const o = this.near(this.unitOf(this.wrap(k)) - this.unit(this.wheel.at));
    return (o * this.pitch + this.tower.aside(o)) / this.look.r;
  }
  turnAt(at: number): number {
    return (this.near(this.unit(at) - this.unit(this.wheel.at)) * this.pitch) / this.look.r;
  }
  wrap(k: number): number {
    return ((k % this.n) + this.n) % this.n;
  }
  /** The same word, on the round where it is closest. */
  short(k: number, from = this.wheel.at): number {
    return k + Math.round((from - k) / this.n) * this.n;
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

  // --- The open tower.
  readonly tower = new Opening();
  rolled: (k: number) => Rolled = () => null;
  /** Games that were rolled far away come back a short way: for a moment each lies over the one that takes its place. */
  readonly swap = { k: -1, by: 0, t: 1 };
  /** At the end of the way nearer it gives a little. */
  give = 0;
  /** A window that is so low has room for two games above each other. */
  get isLow(): boolean {
    return this.play.tall < 480;
  }
  /** How much higher the window is than the one that all of this was drawn for. */
  get high(): number {
    return clamp(this.play.tall / 800 / this.scale, 1, 1.45);
  }
  /** How wide a cover of the open tower is, before anything makes it larger. */
  get #openTile(): number {
    const { play, look, isLow } = this;
    const high = play.tall * (isLow ? OPEN_AT_LOW : OPEN_AT) - 92 - 4 * look.s;
    const rows = isLow ? 2 : 3;
    return Math.min((high * 0.75) / (rows + (rows - 1) * GAP * 0.75), (play.wide * 0.6) / (FIVE + (FIVE - 1) * GAP));
  }
  /** And how wide before the wall. Where only two rows fit under the page's head, they stay as large as they are. */
  get wallTile(): number {
    return this.#openTile * (this.isLow ? 1 : LARGER);
  }
  /** How much room the open tower takes from this height. */
  room(): Room {
    const { play, look } = this;
    const [opened, full] = [smooth(WHEELS, OPEN, look.z), smooth(OPEN, WALL, look.z)];
    const tile = this.#openTile * (1 + 0.03 * this.give) * (1 + (this.isLow ? 0 : LARGER - 1) * full);
    const five = (tile * (FIVE + (FIVE - 1) * GAP)) / 2;
    return { opened, full, tile, half: five + Math.max(0, play.wide / 2 + tile * 1.2 - five) * full, gap: 0.16 };
  }
  /** How large the name of the open word may be. */
  get openRoom(): number {
    return Math.min(this.play.wide * 0.8, this.tower.roomFor(this.pitch, this.look.s));
  }
  /** How far one column of covers is from the next. */
  get across(): number {
    return Math.max(1, this.tower.tile * (1 + GAP));
  }
  /** Whether a point lies on the games of the open word. */
  isOnOpen(at: Point): boolean {
    return this.tower.opened > 0.5 && this.polar(at).under < 0 && Math.abs(this.aside(at)) < this.tower.half + 8;
  }
  rowsOf(k: number): number {
    const all = this.play.book.count(this.words[k]!.at);
    if (all <= 3) return 1;
    return this.isLow || all <= 8 ? 2 : 3;
  }
  /** Where a cover of the wall stands: 0 is the lowest row, and columns count from the middle. */
  spotOf(col: number, row: number): Spot {
    const { tile } = this.tower;
    const high = 4 * this.look.s + (row + 0.5) * (tile / 0.75) + row * tile * GAP;
    return this.spotAt((col * tile * (1 + GAP)) / this.look.r, high);
  }

  // --- Coming nearer and going away: what is under the hand stays there.
  #hold: { k: number | null; at: number; point: Point; turn: number; z: number } | null = null;
  /** The place that one looks at. Whatever is further away from it comes later. */
  eye = 0;
  /** Where it is along the edge, in pixels from the front. */
  eyeAt = 0;
  #see(at: number, point = this.edge): void {
    const { z } = this.look;
    // Only while everything rests: in between it would jump.
    if (z < 0.02 || Math.abs(z - COLUMNS) < 0.03 || z > WHEELS - 0.03) [this.eye, this.eyeAt] = [at, this.aside(point)];
  }
  /** A wheel that runs far on the way to another level takes the look along. Otherwise the words would wait at a place that is long gone. */
  sees(): void {
    if (!this.#hold && Math.abs(this.wheel.at - this.eye) >= 9) [this.eye, this.eyeAt] = [this.wheel.at, 0];
  }
  /** Takes the point that has to stay. A word when there is one, and otherwise the place itself. */
  hold(point: Point, k: number | null = null): void {
    const { turn } = this.polar(point);
    const at = this.#under(turn);
    this.#hold = { k, at, point, turn: k === null ? turn : this.turnOf(k), z: this.look.z };
    this.#see(k ?? at, point);
  }
  /** The same, but it comes to a place that somebody chose. */
  bring(k: number, point = this.front): void {
    this.#hold = { k, at: k, point, turn: this.turnOf(k), z: this.look.z };
    this.#see(k, point);
  }
  /** Brings a place of the round to the middle. */
  bringTo(at: number): void {
    this.#hold = { k: null, at, point: this.edge, turn: this.turnAt(at), z: this.look.z };
    this.#see(at);
  }
  /** What stands where now, so that it can come back there: a word, or the place at the top. */
  stands(k: number | null): { k: number | null; at: number; point: Point } {
    return { k, at: k ?? this.wheel.at, point: k === null ? this.edge : this.spotAt(this.turnOf(k), 0) };
  }
  bringBack({ k, at, point }: { k: number | null; at: number; point: Point }): void {
    this.#hold = { k, at, point, turn: k === null ? this.turnAt(at) : this.turnOf(k), z: this.look.z };
    this.#see(at, point);
  }
  loose(): void {
    this.#hold = null;
  }
  /** The word that stays under the hand. */
  get held(): number | null {
    return this.#hold?.k ?? null;
  }
  get isHolding(): boolean {
    return this.#hold !== null;
  }
  /** Which place between words lies so far around it. */
  #under(turn: number): number {
    return this.back(this.unit(this.wheel.at) + (turn * this.look.r) / this.pitch);
  }
  placeAt(point: Point): number {
    return this.#under(this.polar(point).turn);
  }
  /** Which word stands there, by how far around it is. */
  byTurn(point: Point): number {
    const { turn } = this.polar(point);
    let best = this.wrap(Math.round(this.#under(turn)));
    if (this.tower.isWide) for (let o = -9; o <= 9; o += 1) if (Math.abs(this.turnOf(this.center + o) - turn) < Math.abs(this.turnOf(best) - turn)) best = this.wrap(this.center + o);
    return best;
  }
  /** Where a point has to be along the edge, in pixels from the front. */
  aim(point: Point): number {
    return this.aside(point);
  }
  /** After each change of height. */
  keep(): void {
    const hold = this.#hold;
    if (!hold) return;
    const { r, z } = this.look;
    const aim = Math.asin(clamp(this.aim(hold.point) / r, -0.94, 0.94));
    // From far away the planet turns towards the hand while one comes closer.
    // Whoever turns round between a tower and its wheels has less way left for that.
    const long = hold.z > WHEELS && hold.z < OPEN - 0.05 && z > hold.z ? Math.max(0.1, 0.86 * (OPEN - hold.z)) : 0.86;
    const turn = hold.turn + (aim - hold.turn) * smooth(0, long, Math.abs(z - hold.z));
    const unit = hold.k === null ? this.unit(hold.at) : this.unitOf(hold.k);
    // Beside an open tower a word stands further out than it is.
    this.wheel.put(this.back(unit - this.tower.inside(turn * r, this.pitch)));
  }
  /** Which place on the wheels lies so far around, between two words as well. */
  placeBy(turn: number): number {
    return this.wheel.at + this.tower.inside(turn * this.look.r, this.pitch);
  }
  /** And back: where the wheel has to stand for that while an open tower closes. */
  standsAt(place: number, turn: number): number {
    return this.tower.standsAt(place, turn * this.look.r, this);
  }

  // --- What lies under a hand.
  ringAt(under: number): 0 | 1 | 2 {
    const { z, lands, areas } = this.look;
    return z < WHEELS - 0.2 || under < lands[0] - 2 ? 0 : under < areas[0] - 1 ? 1 : 2;
  }
  radius(ring: number): number {
    const { r, lands, areas } = this.look;
    return ring === 0 ? r : ring === 1 ? r - (lands[0] + lands[1]) / 2 : r - (areas[0] + areas[1]) / 2;
  }
  /** How long a round of a wheel is, in its own units. */
  round(ring: 0 | 1 | 2): number {
    return ring === 0 ? this.n : endOf(ring === 1 ? this.landParts : this.areaParts);
  }
  /** Which part of an inner wheel is so many pixels from its top. */
  partAt(ring: 1 | 2, pixels: number): number {
    const own = this.wheel.rings[ring]!;
    const all = this.round(ring);
    const unit = own.of(this.wheel.at) + this.slip[ring - 1]! + pixels / own.size;
    const rest = ((unit % all) + all) % all;
    return Math.max(0, (ring === 1 ? this.landParts : this.areaParts).findIndex(({ middle, long }) => rest < middle + long / 2));
  }
  landUnder(turn: number): number {
    return this.landAt[clamp(Math.round(this.wrap(this.#under(turn)) - 0.0001), 0, this.n - 1)]!;
  }
  under(at: Point): Under {
    const { turn, under } = this.polar(at);
    const { z, r } = this.look;
    if (under < -4) return null;
    if (z < 1.45) return under < r * 0.72 ? { what: "land", land: this.landUnder(turn) } : null;
    const ring = this.ringAt(under);
    if (ring > 0) return ring === 1 ? { what: "land", land: this.partAt(1, turn * this.radius(1)) } : { what: "area", area: this.partAt(2, turn * this.radius(2)) };
    // Every spot of a column belongs to the word that is closest.
    let [best, least] = [-1, 30 * this.look.s];
    for (const { k, turn: own, deep, half, high } of this.told) {
      const away = Math.hypot(Math.max(0, Math.abs(turn - own) * (r - deep) - half), Math.max(0, Math.abs(under - deep) - high));
      if (away < least) [best, least] = [k, away];
    }
    if (best >= 0) return { what: "word", k: best };
    return z < 4.3 ? { what: "land", land: this.landUnder(turn) } : null;
  }
  /** The best place to begin in a group or an area. */
  first({ from, to }: Pick<Land, "from" | "to">): number {
    let best = from;
    for (let k = from; k < to; k += 1) if (this.cells[k]!.deep < this.cells[best]!.deep) best = k;
    return best;
  }
  /** The place of a group that a press on it means. */
  meantIn(block: Block, _at: Point | null): number {
    return this.middleOf(block);
  }
  /** The place in the middle of a group or an area. */
  middleOf({ start, long }: { start: number; long: number }): number {
    return this.atAlong(start + long / 2);
  }

  /** The word at the top. */
  get center(): number {
    return this.wrap(Math.round(this.wheel.at));
  }
  /** From which place to which words may be in sight. */
  reach(more = 0): number {
    const { r, front } = this.look;
    const across = ((Math.abs(Math.cos(front)) * this.play.wide + Math.abs(Math.sin(front)) * this.play.deep) / 2 + more) / r;
    const turn = across >= 0.98 ? Math.PI : Math.asin(across);
    return (turn * r) / this.pitch;
  }
  tick(): void {
    this.tower.follow(this.wrap(this.wheel.at), this.n);
    const unit = this.unit(this.wheel.at);
    const by = Math.abs(unit - this.#last);
    this.moved = by > this.n / 2 || this.isHolding ? 0 : by * this.pitch;
    this.#last = unit;
    for (const k of [0, 1] as const) {
      const own = this.wheel.rings[k + 1]!;
      const at = own.of(this.wheel.at) + this.slip[k];
      const [far, all] = [Math.abs(at - this.#were[k]), this.round(k === 0 ? 1 : 2)];
      this.moves[k] = this.isHolding ? 0 : Math.min(far % all, all - (far % all), 160) * own.size;
      this.#were[k] = at;
    }
  }

  // --- The way between the resting places. `u` goes from the whole planet to the columns, and `v` from there to the wheels.
  get u(): number {
    return clamp(this.look.z / COLUMNS, 0, 1);
  }
  get v(): number {
    return clamp((this.look.z - COLUMNS) / (WHEELS - COLUMNS), 0, 1);
  }
  /** How far a place is from the one that one looks at, from 0 to 1: as columns see it, and as words on the wheels do. */
  offU(unit: number, eye: number): number {
    return Math.min(1, Math.abs(this.near(unit - eye)) / (this.n * 0.05));
  }
  offV(k: number): number {
    return Math.min(1, Math.abs(this.near(k - this.eye)) / 9);
  }
  /** From the columns to the wheels everything goes straight from its one place to the other one, seen from what one looks at: where that is now, in pixels from the front, where it is among the columns, and how far those lie apart. */
  readonly #way = { x: 0, from: 0, p: 1 };
  lookFrom(): void {
    const eye = this.wrap(this.eye);
    const isWord = Number.isInteger(this.eye);
    this.#way.from = this.inColumns(isWord ? this.cells[eye]!.middle : this.along(eye));
    this.#way.x = this.near((isWord ? this.unitOf(eye) : this.unit(eye)) - this.unit(this.wheel.at)) * this.pitch;
    this.#way.p = Math.max(this.#span * this.look.s * this.wideColumns, 1) / this.n;
  }
  /** How large the columns are when one stands before them, against how they were laid out. */
  readonly wideColumns: number = 0.74;
  /** How large the names of the areas are around the whole planet. */
  readonly outer: number = 1;
  /** Among the columns, in pixels from the front. */
  fromColumns(unit: number): number {
    return this.#way.x + this.near(unit - this.#way.from) * this.#way.p;
  }
  /** On the wheels. */
  onWheels(k: number): number {
    return this.#way.x + this.near(k - this.eye) * this.pitch;
  }

  // --- Drawing.
  /** The covers. */
  drawCovers(now: number, since: number, alpha = 1): void {
    if (alpha <= 0.01) return;
    if (this.v < 1) drawLots(this, now, alpha);
    if (this.v > 0) drawTowers(this, since, alpha);
  }
  /** The words and the names of groups and areas, each on its arc. */
  drawNames(since: number, alpha = 1): void {
    if (alpha <= 0.01) return;
    if (this.v > 0 && this.v < 1) this.lookFrom();
    drawWords(this, since, alpha);
    drawTitles(this, alpha);
  }
  /** Where a word stands now, and how large it is. */
  wordSpot(k: number): Spot & { size: number } {
    return wordSpot(this, k);
  }
  /** Which word a mouse points at. Its games come at once. */
  point(k: number, now: number): void {
    if (k === this.hover) return;
    const before = this.hover;
    this.hover = k;
    // On the way to the wheels what it shows stays what it is.
    if (this.look.z > COLUMNS + 0.02) return;
    if (before >= 0) this.#peek(this.landAt[before]!, -1, now);
    if (k >= 0) this.#peek(this.landAt[k]!, k, now);
  }
  #peek(land: number, k: number, now: number): void {
    const old = this.peeks.get(land);
    if (old?.k !== k) this.peeks.set(land, { k, before: old?.k ?? -1, since: now });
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

const endOf = (parts: Part[]): number => {
  const last = parts.at(-1);
  return last ? last.middle + last.long / 2 : 0;
};
