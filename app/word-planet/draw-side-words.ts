import { partOf } from "./draw-lots.ts";
import { drawAreas, hubAt } from "./draw-titles.ts";
import { colorOf, Crowd, WHITE } from "./draw-words.ts";
import { FROM_PLANET, orbit, TO_WHEELS } from "./look.ts";
import type { Color } from "./paint/looks.ts";
import { mix, type Play, type Point, smooth } from "./play.ts";
import type { Spot } from "./places.ts";
import type { Side } from "./side.ts";
import type { Word } from "./words.ts";

/** So wide a line of a word may be. What is longer stands in two. */
const LINE = 138;
/** How large words are on the rows, when one is open, and on the ground before the wall. */
const [SIZE, LARGE, FOOT] = [21, 30, 36];
/** So far below the head stands the name of the group where one is. */
const STICKS = 16;
/** So much of its size the whole planet has free of covers in its middle, for the name of a group. */
const MIDDLE = 0.74;

/** One line of a word, and where it stands now. */
export interface Line {
  text: string;
  x: number;
  y: number;
  w: number;
  size: number;
}
interface Text {
  parts: string[];
  /** At `SIZE`, and then fitted into its line. */
  size: number;
  wide: number[];
  large: number;
}
interface Box {
  k: number;
  x: number;
  y: number;
  half: number;
  high: number;
}

/** Breaks a word where both lines are about as long. */
export function broken({ glass }: Play, text: string, size: number, room: number): string[] {
  const all = text.split(" ");
  if (all.length < 2 || glass.measure(text, size) <= room) return [text];
  const pairs = all.slice(1).map((_, k) => [all.slice(0, k + 1).join(" "), all.slice(k + 1).join(" ")]);
  const long = (pair: string[]) => Math.max(...pair.map((one) => glass.measure(one, size)));
  return pairs.reduce((best, pair) => (long(pair) < long(best) ? pair : best));
}

/** The words of the planet at its right side, and the names of its groups. */
export class SideWords {
  readonly #side: Side;
  readonly #texts: (Text | undefined)[] = [];
  readonly #lines: Line[] = [0, 1].map(() => ({ text: "", x: 0, y: 0, w: 0, size: 0 }));
  /** What was written into `#lines`: how many of them, how far they are turned, and how much is there. */
  readonly #word = { turn: 0, seen: 1, many: 1 };
  readonly #seen: Box[] = [];
  readonly #titles: Box[] = [];
  #feet = new Map<number, Line[]>();
  #feetFor = "";

  constructor(side: Side) {
    this.#side = side;
  }
  #textOf(k: number): Text {
    const own = this.#texts[k];
    if (own) return own;
    const { play, words } = this.#side;
    const parts = broken(play, words[k]!.text, SIZE, LINE);
    const long = Math.max(...parts.map((one) => play.glass.measure(one, SIZE)));
    const size = long > LINE ? Math.max(14, (SIZE * LINE) / long) : SIZE;
    return (this.#texts[k] = { parts, size, wide: parts.map((one) => play.glass.measure(one, size)), large: Math.min(...parts.map((one) => this.#side.fit(one, LINE, LARGE))) });
  }

  /** The words whose games fill the sky, on the ground before them, the last one at the bottom. */
  foot(words: Word[]): (Line & { word: Word })[] {
    const { play, scale: s } = this.#side;
    // The eye beside the die needs some of it.
    const room = (play.secrets.of(words) === 0 ? 262 : 206) * s;
    const lines = words.length > 1 ? words.map((word) => ({ word, text: word.text })) : words.flatMap((word) => broken(play, word.text, FOOT * s, room).map((text) => ({ word, text })));
    const most = ([FOOT, 32, 25][lines.length - 1] ?? 20) * s;
    const size = Math.min(...lines.map(({ text }) => this.#side.fit(text, room, most)));
    const y = play.tall - (lines.length > 1 ? 36 : 52) * s;
    return lines.map((line, k) => {
      const w = play.glass.measure(line.text, size);
      return { ...line, size, w, x: 20 * s + w / 2, y: y - (lines.length - 1 - k) * size * 1.12 };
    });
  }
  #footOf(own: number): Line[] {
    const { play, words } = this.#side;
    const key = `${play.wide} ${play.tall}`;
    if (key !== this.#feetFor) [this.#feetFor, this.#feet] = [key, new Map()];
    const lines = this.#feet.get(own) ?? this.foot([words[own]!]);
    this.#feet.set(own, lines);
    return lines;
  }

  /** Writes where a word is into `#lines` and `#word`. False when nothing of it is there. */
  #place(own: number, eye: number): boolean {
    const side = this.#side;
    const { u, v, scale: s } = side;
    const cell = side.cells[own]!;
    const out = this.#word;
    if (v === 0 && cell.size === 0) return false;
    const middle = side.inColumns(cell.middle);
    const g = v < 1 ? 0 : side.tower.openAt(side.awayOf(own));
    const e = v === 0 ? 0 : v === 1 ? 1 : partOf(v, TO_WHEELS.word, 0.06 * side.offV(own));
    const along = v === 1 ? side.turnOf(own) * side.look.r : v === 0 ? side.near(middle - side.unit(side.wheel.at)) * side.pitch : mix(side.fromColumns(middle), side.onWheels(own), e);
    out.seen = 1;
    let slide = 0;
    if (u < 1) {
      const f = partOf(u, FROM_PLANET.unfold, 0.06 * side.offU(middle, eye));
      out.seen = smooth(0.1, 0.9, f);
      slide = (1 - f) * 26 * s;
    }
    if (v < 1 && cell.size === 0) out.seen *= smooth(0.35, 0.9, v);
    if (out.seen < 0.02 || Math.abs(along / side.look.r) > 1.5) return false;
    this.#writes(own, { turn: along / side.look.r, slide, g, e });
    if (side.tower.full > 0) this.#toFoot(own, along);
    return true;
  }
  /** In its group all of a word is one line, and on the rows it may be two. */
  #writes(own: number, { turn, slide, g, e }: { turn: number; slide: number; g: number; e: number }): void {
    const { look: { long }, span, scale: s, cells, play: { glass } } = this.#side;
    const { parts, size: slim, wide, large } = this.#textOf(own);
    const { deep: inset, size: small } = cells[own]!;
    const scale = Math.min(1, long / (span * s)) * s;
    this.#word.many = parts.length;
    let before = 0;
    for (let k = parts.length - 1; k >= 0; k -= 1) {
      const text = parts[k]!;
      let size = mix(slim, large, g) * s;
      let w = wide[k]! * (size / slim);
      let [deep, down] = [12 * s + w / 2, (k - (parts.length - 1) / 2) * size * 1.13];
      if (e < 1 && small > 0) {
        const own1 = glass.measure(text, small * scale);
        deep = mix(12 * s + inset * scale + before + own1 / 2 + slide, deep, smooth(0.3, 1, e));
        [size, w, down] = [mix(small * scale, size, e), mix(own1, w, e), down * smooth(0, 0.5, e)];
        before += own1 + small * scale * 0.24;
      }
      const at = this.#side.out(turn, -deep);
      Object.assign(this.#lines[k]!, { text, x: at.x - Math.sin(at.turn) * down, y: at.y + down, w, size });
      this.#word.turn = at.turn;
    }
  }
  /** Before the wall it stands large on the ground. */
  #toFoot(own: number, along: number): void {
    const { tower: { full }, look: { front }, scale: s, play: { glass } } = this.#side;
    const foot = this.#footOf(own);
    const { many } = this.#word;
    const [ax, ay] = [Math.cos(front) * along, Math.sin(front) * along];
    const isMiddle = Math.abs(this.#side.awayOf(own)) < 0.5;
    for (let k = 0; k < many; k += 1) {
      const line = this.#lines[k]!;
      // A word may need fewer lines there. Then its parts come together into one.
      const to = foot.length === many ? foot[k]! : foot[0]!;
      let [x, w] = [to.x, to.w];
      if (foot.length < many) {
        w = glass.measure(line.text, to.size);
        x = 20 * s + (k === 0 ? w / 2 : to.w - w / 2);
      }
      const wide = mix(line.w, w, full);
      const aside = mix(line.x, x + ax, full);
      // It goes down before the ground leaves it, and never out at the left.
      Object.assign(line, { x: isMiddle ? Math.max(aside, 12 * s + wide / 2 + ax) : aside, y: mix(line.y, to.y + ay, smooth(0, 0.75, full)), w: wide, size: mix(line.size, to.size, full) });
    }
    this.#word.turn *= 1 - full;
    if (!isMiddle) this.#word.seen *= Math.max(1 - smooth(0, 0.35, full), smooth(0.9, 1, full));
  }

  draw(alpha: number): void {
    const side = this.#side;
    const { u, v, n, wheel } = side;
    side.told.length = 0;
    this.#seen.length = 0;
    this.#titles.length = 0;
    if (alpha <= 0.01) return;
    if (v > 0 && v < 1) side.lookFrom();
    if (u > FROM_PLANET.unfold[0]) {
      const isOnWay = v > 0 && v < 1;
      const reach = side.reach(side.pitch + 160) + 1 + (isOnWay ? 5 : 0);
      let [from, to] = [Math.ceil(wheel.at - reach), Math.floor(wheel.at + reach)];
      if (v < 1) {
        from -= side.wrap(from) - side.blocks[side.landAt[side.wrap(from)]!]!.land.from;
        to += side.blocks[side.landAt[side.wrap(to)]!]!.land.to - 1 - side.wrap(to);
      }
      const count = Math.min(n, to - from + 1);
      const first = Math.round(side.short(side.eye));
      const [eye, crowd] = [side.inColumns(side.along(side.eye)), isOnWay ? new Crowd(side) : null];
      for (let j = 0; j < (isOnWay ? 2 * count : count); j += 1) {
        // On the way from the one that is meant outwards, so that the others make room for it.
        const k = isOnWay ? first + (j % 2 === 0 ? j / 2 : -(j + 1) / 2) : from + j;
        if (k >= from && k < from + count) this.#draw(side.wordAt(k), eye, crowd, alpha);
      }
    }
    this.#drawTitles(alpha);
  }

  #draw(own: number, eye: number, crowd: Crowd | null, alpha: number): void {
    const side = this.#side;
    if (side.guest?.k === own) return this.#drawGuest(side.guest.words, own, alpha);
    if (!this.#place(own, eye)) return;
    const { v, tower: { full }, ceil, play } = side;
    const { seen, turn, many } = this.#word;
    const lines = this.#lines.slice(0, many);
    const [left, right] = [Math.min(...lines.map(({ x, w }) => x - w / 2)), Math.max(...lines.map(({ x, w }) => x + w / 2))];
    const [top, low] = [Math.min(...lines.map(({ y, size }) => y - size / 2)), Math.max(...lines.map(({ y, size }) => y + size / 2))];
    const box = { k: own, x: (left + right) / 2, y: (top + low) / 2, half: (right - left) / 2, high: (low - top) / 2 };
    const free = crowd ? crowd.yields(box.x, box.y, { half: box.half, size: box.high * 2.2, seen }) : 1;
    // All its lines go together, before they come to the name of the group.
    const first = lines[0]!.y;
    const under = v < 0.6 ? side.air(first, 6) : mix(side.air(first, 6), smooth(ceil + 30, ceil + 52, first), smooth(0.6, 1, v) * (1 - full));
    const over = 1 - (1 - full) * smooth(0.5, 1, side.u) * smooth(play.tall - 108, play.tall - 78, lines.at(-1)!.y);
    const near = smooth(0.75, 0.15, Math.abs(side.awayOf(own)));
    const isLit = side.isLit(own);
    const rest = isLit ? 1 : mix(side.cells[own]!.size >= 19 ? 0.94 : 0.8, mix(0.74, 1, near), v);
    const color = side.litWord === own || isLit ? colorOf(side.words[own]!.area) : WHITE;
    const shown = alpha * seen * free * rest * under * over;
    for (const { text, x, y, size } of lines) play.glass.say(text, x, y, size, { turn, alpha: shown, color, blur: side.moved * full });
    play.label({ what: "word", text: side.words[own]!.text, area: side.words[own]!.area, x: box.x, y: box.y, half: box.half, size: low - top, turn, seen: shown });
    if (seen > 0.6 && low > ceil - 10) this.#seen.push(box);
  }

  /** The words of a moon that the die leaves stand on the ground where they stood before its wall. */
  #drawGuest(words: Word[], own: number, alpha: number): void {
    const { play, look: { r, front }, tower: { full } } = this.#side;
    const along = this.#side.turnOf(own) * r;
    for (const { text, x, y, size, word } of this.foot(words)) play.glass.say(text, x + Math.cos(front) * along, y + Math.sin(front) * along, size, { alpha: alpha * full, color: colorOf(word.area) });
  }

  /** The names of groups stand in a line at the left. That of the one where one is stays below the head until the next one comes. */
  #drawTitles(alpha: number): void {
    const side = this.#side;
    const { u, v, ceil } = side;
    if (u < 0.03 || (u === 1 && v < 0.01)) side.hub = side.overLand >= 0 ? side.overLand : side.landAt[side.center]!;
    const top = side.landAt[side.wrap(Math.round(side.byHeight(ceil + STICKS + 26)))]!;
    for (const index of side.blocks.keys()) this.#drawTitle(index, index === top && v > 0.98, alpha);
    if (u < FROM_PLANET.fade[1] + 0.1) drawAreas(side, alpha);
  }
  #drawTitle(index: number, isTop: boolean, alpha: number): void {
    const side = this.#side;
    const { play, look: { long }, scale: s, u, v } = side;
    const { land, start } = side.blocks[index]!;
    const { isHub, isAside } = hubAt(side, index);
    if (u === 0 && !isHub) return;
    const place = side.inColumns(start + 21);
    const comes = isHub ? (isAside ? 1 - smooth(0.02, 0.22, u) : 1) : u === 1 ? 1 : partOf(u, FROM_PLANET.title, 0.1 * side.offU(place, side.inColumns(side.along(side.eye))));
    const along = this.#titleAlong(index, place);
    if (comes < 0.01 || (Math.abs(along) > play.tall && !isHub && !isTop)) return;
    const y = this.#titleY(index, along, isTop);
    const scale = Math.min(1, long / (side.span * s)) * s;
    const size = side.fit(land.name, mix(206, 168, v), mix(18, 17.1, v)) * mix(scale, s, v);
    const x = 16 * s + play.glass.measure(land.name, size) / 2;
    const shown = alpha * comes * (isHub ? 1 : smooth(6, 10, size)) * this.#titleSeen(y, isHub);
    if (shown < 0.01) return;
    const how = { color: colorOf(land.area), alpha: shown, halo: u < 1 ? 0.6 : 0 };
    if (!isHub || u >= 0.68) play.label({ what: "group", text: land.name, area: land.area, x, y, half: x - 16 * s, size, turn: 0, seen: shown });
    if (isHub && u < 0.68) return this.#drawHub(land.name, { x, y, w: 2 * (x - 16 * s), size }, how);
    play.glass.say(land.name, x, y, size, how);
    this.#titles.push({ k: index, x, y, half: x - 16 * s + 8, high: size * 0.8 });
  }
  /** How high it stands: with its words, or below the head until the one that comes from below pushes it out. */
  #titleY(index: number, along: number, isTop: boolean): number {
    const side = this.#side;
    const { look: { r }, v, ceil } = side;
    const { y } = side.out(along / r, 0);
    const stick = ceil + STICKS;
    if (v <= 0.98 || (!isTop && y >= stick + 24)) return y;
    return Math.max(y, Math.min(stick, side.out(this.#titleAlong((index + 1) % side.blocks.length, 0) / r, 0).y - 27));
  }
  /** How much of a name is there at that height, between the head and the line. */
  #titleSeen(y: number, isHub: boolean): number {
    const { play, u, v, tower: { full }, ceil } = this.#side;
    const isStuck = v > 0.98 && y <= ceil + STICKS + 1;
    const free = isHub && u < 0.7 ? 1 : isStuck ? smooth(ceil - 8, ceil + 10, y) : this.#side.air(y);
    return free * (1 - smooth(0, 0.3, full)) * (1 - smooth(0.6, 1, u) * smooth(play.tall - 78, play.tall - 46, y));
  }
  /** In the free middle of the planet a long name has two lines, which come together into one on the way to `to`. */
  #drawHub(name: string, to: { x: number; y: number; w: number; size: number }, how: { color: Color; alpha: number; halo: number }): void {
    const side = this.#side;
    const { play: { wide, glass }, scale: s, u } = side;
    const [{ r, top }, f] = [orbit(side, side.crown), smooth(0.03, 0.68, u)];
    const room = r * MIDDLE;
    const lines = broken(side.play, name, 26 * s, room);
    const first = Math.min(...lines.map((line) => side.fit(line, room, 26 * s)));
    const size = first * (Math.max(to.size, 6) / first) ** f;
    let left = to.x - to.w / 2;
    side.play.label({ what: "group", text: name, area: side.blocks[side.hub]!.land.area, x: mix(wide / 2, to.x, f), y: mix(top + r, to.y, f), half: Math.max(...lines.map((line) => glass.measure(line, size))) / 2, size, turn: 0, seen: how.alpha });
    for (const [k, line] of lines.entries()) {
      const w = glass.measure(line, to.size);
      const down = (k - (lines.length - 1) / 2) * first * 1.06;
      glass.say(line, mix(wide / 2, left + w / 2, f), mix(top + r + down, to.y, f), size, how);
      left += w + to.size * 0.26;
    }
  }
  /** How far a name is along the edge: with its words in their group, and just above the first of them on the rows. */
  #titleAlong(index: number, place: number): number {
    const side = this.#side;
    const { v, pitch } = side;
    if (v === 0) return side.near(place - side.unit(side.wheel.at)) * pitch;
    const { from } = side.blocks[index]!.land;
    if (v < 1) return mix(side.fromColumns(place), side.onWheels(from - 0.5), partOf(v, TO_WHEELS.word, 0.06 * side.offV(from)));
    const o = side.near(from - side.wheel.at - 0.5);
    return o * pitch + side.tower.aside(o);
  }

  // --- What lies under a finger, as it was drawn last.
  titleAt(at: Point): number {
    return this.#titles.find(({ x, y, half, high }) => Math.abs(at.x - x) < half + 4 && Math.abs(at.y - y) < high + 8)?.k ?? -1;
  }
  wordAt(at: Point, within: number): number {
    let [best, least] = [-1, within];
    for (const { k, x, y, half, high } of this.#seen) {
      const away = Math.hypot(Math.max(0, Math.abs(at.x - x) - half), Math.max(0, Math.abs(at.y - y) - high));
      if (away < least) [best, least] = [k, away];
    }
    return best;
  }
  /** The middle of a word, over all its lines. */
  spotOf(k: number): Spot & { size: number } {
    const side = this.#side;
    const own = side.wrap(k);
    if (!this.#place(own, side.inColumns(side.along(side.eye)))) return { ...side.spotAt(side.turnOf(own), -40), turn: 0, size: 12 };
    const [first, last] = [this.#lines[0]!, this.#lines[this.#word.many - 1]!];
    return { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, turn: this.#word.turn, size: Math.max(8, first.size) };
  }
}
