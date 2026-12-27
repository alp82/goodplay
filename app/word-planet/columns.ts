import { IN_TOWER } from "../../core/word-planet/address.ts";
import { orbit } from "./look.ts";
import { clamp } from "./play.ts";
import type { Places } from "./places.ts";
import type { Land } from "./words.ts";

/** Where a word stands in the column of its group, in lengths of the columns. */
export interface Column {
  deep: number;
  size: number;
  /** Where its middle is along the edge. */
  middle: number;
  /** Half of how long it is there, and half of how wide it is written. */
  half: number;
  wide: number;
}
/** A game of a word: how well it is known there, 0 for the best one. */
export interface Best {
  k: number;
  nth: number;
}
/** A group with its columns, and the covers that stand on its edge: which game of which word lies where. */
export interface Block {
  land: Land;
  start: number;
  long: number;
  lots: (Best & { x: number; row: number })[];
}
/** A cover on the face of the whole planet. */
export interface OnFace extends Best {
  x: number;
  /** How far below the edge, and how wide, in parts of the planet. */
  down: number;
  w: number;
  /** Its place on the edge of its group, or -1 for one that sinks back into the ground. */
  lot: number;
  /** It lies in the ground until somebody comes nearer. */
  isLate: boolean;
}
/** How wide a cover is on the edge of a group. */
export const LOT = 82;
/** How far it is from the next one there. */
export const BETWEEN = 6;
/** Where columns begin below the edge, below the name of their group. */
export const TOP = 82;
/** How much larger names and words are in a high window. */
export const bigOf = ({ high }: Pick<Places, "high">): number => 1 + 0.8 * (high - 1);
/** How long a column may be in a window that isn't high. */
export const COLUMN = 650;
/** So few games of a group are on its face at most. The ones behind them say little about it. */
const FACE_RANKS = 15;

/** Everything about the groups that depends on the window: how long all are together, each word's place, the covers on the planet, and which games of a word stand on the edge of its group: a bit for each, the lowest for its best one. */
export interface Laid {
  span: number;
  cells: Column[];
  face: OnFace[];
  onEdge: Uint16Array;
}
/** How well known each word is. */
export const knownOf = ({ words, play: { book } }: Places): number[] => words.map(({ at, worth, isFirst }) => worth * Math.log2(8 + book.count(at)) + (isFirst ? 5 : 0));

/** Puts all words into columns, group after group, and covers on the planet. */
export function layColumns(round: Places): Laid {
  const { play, n, blocks, high: tallness, headroom } = round;
  const known = knownOf(round);
  const ranks = known.toSorted((a, b) => b - a);
  const tiers = [0.07, 0.24, 0.56].map((part) => ranks[Math.floor(part * n)]!);
  // In a high window the words use the height that is there: they are larger, and their columns longer.
  const big = bigOf(round);
  const sizes = [33 * big, 26 * big, 21 * big, 17.5 * big];
  const cells = new Array<Column>(n);
  const onEdge = new Uint16Array(n);
  let span = 0;
  for (const block of blocks) {
    const { from, to, name } = block.land;
    const own = Array.from({ length: to - from }, (_, k) => from + k).toSorted((a, b) => known[b]! - known[a]!);
    const least = play.glass.measure(name, 38 * big);
    const size = (k: number) => sizes[tiers.findIndex((tier) => known[k]! >= tier) + (known[k]! >= tiers.at(-1)! ? 0 : 4)]!;
    const long = layBlock(round, own, { at: span, least, size, row: 1.34 + 0.2 * (tallness - 1), top: TOP * big, room: headroom.column }, cells);
    [block.start, block.long] = [span, long];
    span += long;
    block.lots = lotsOf(round, block, own);
    for (const { k, nth } of block.lots) onEdge[k]! |= 1 << nth;
  }
  return { span, cells, face: layFace(round, span, ON_TOP), onEdge };
}

/** The words of a group in as few columns as its room allows. Gives how long they are together. */
function layBlock(round: Places, own: number[], { at, least, size, row, top, room }: { at: number; least: number; size: (k: number) => number; row: number; top: number; room: number }, cells: Column[]): number {
  const { play, words } = round;
  // So far away the middle of the planet is, to which the columns run together.
  const [far, gap] = [2250, 30];
  for (let cols = 1; ; cols += 1) {
    let deep = top;
    const wide = new Array<number>(cols).fill(0);
    const places: { k: number; col: number; deep: number; w: number }[] = [];
    for (let k = 0; k < own.length; k += cols) {
      const line = own.slice(k, k + cols);
      const high = size(line[0]!) * row;
      deep += high / 2;
      for (const [col, word] of line.entries()) {
        const w = (play.glass.measure(words[word]!.text, size(word)) * far) / (far - deep);
        places.push({ k: word, col, deep, w });
        wide[col] = Math.max(wide[col]!, w);
      }
      deep += high / 2;
    }
    if (deep > room && cols < own.length) continue;
    const sum = wide.reduce((a, b) => a + b, 0) + gap * (cols - 1);
    const long = Math.max(sum, least) + 62;
    const lefts = wide.map((_, col) => at + (long - Math.max(sum, least)) / 2 + wide.slice(0, col).reduce((a, b) => a + b + gap, 0));
    for (const { k, col, deep: down, w } of places) cells[k] = { deep: down, size: size(k), middle: lefts[col]! + w / 2, half: w / 2, wide: (w * (far - down)) / far / 2 };
    return long;
  }
}

/** The best game of each of its best known words stands on the edge of a group, highest in the middle. */
function lotsOf(round: Places, { long }: Block, own: number[]): Block["lots"] {
  const w = LOT * round.headroom.covers + BETWEEN;
  const many = Math.max(1, Math.floor((long - 16) / w));
  const free: { x: number; row: number; away: number }[] = [];
  for (let c = 0; c < many; c += 1) {
    const aside = c - (many - 1) / 2;
    const rows = many === 1 ? 2 : Math.round(1.1 + 1.1 * Math.sin((Math.PI * (c + 0.5)) / many));
    for (let row = 0; row < rows; row += 1) free.push({ x: aside * w, row, away: row * 2 + Math.abs(aside) });
  }
  free.sort((a, b) => a.away - b.away);
  return bestOf(round, own, free.length).map((best, at) => ({ ...best, x: free[at]!.x, row: free[at]!.row }));
}

/** So many different games of these words: the best one of each, and where that isn't enough the next ones in turns. */
export function bestOf(round: Places, words: number[], many: number): Best[] {
  const had = new Set<number>();
  const best: Best[] = [];
  for (let nth = 0; nth < IN_TOWER && best.length < many; nth += 1) for (const k of words) {
    const game = round.games(k)[nth];
    if (best.length === many || game === undefined || had.has(game)) continue;
    had.add(game);
    best.push({ k, nth });
  }
  return best;
}

/** How covers lie in the ground, by which side one sees the planet from. */
interface Grain {
  /** How wide one is on a planet of that size. */
  most: (r: number) => number;
  /** How much of the edge one takes in its line, how much an area leaves free, and how far one line is from the next, in widths of a cover. */
  along: number;
  sea: number;
  down: number;
  /** How far below the edge the first line is, and how deep those lie that come later. */
  first: number;
  late: number;
  /** How far away the next row at the edge seems. */
  far: (row: number) => number;
}
const ON_TOP: Grain = { most: (r) => 31 * (r / 376), along: 1.07, sea: 0.75, down: 1.3333 * 1.06, first: 0.82, late: 0.07, far: (row) => row * 30 };
/** They stand upright there, so along the edge each takes its height. */
export const AT_SIDE: Grain = { most: () => 21, along: 1.06 / 0.75, sea: 0.8, down: 1.08, first: 0.62, late: 0.09, far: (row) => (2 - row) * 14 };

/** Seven continents of covers, with a sea between them. */
export function layFace(round: Places, span: number, grain: Grain): OnFace[] {
  const { blocks, areas, landAt } = round;
  const { r } = orbit(round);
  const face: OnFace[] = [];
  const used = new Uint8Array(round.n);
  /** Which games of each word lie there, a bit for each. */
  const lies = new Uint16Array(round.n);
  const taken = blocks.map(() => new Set<number>());
  const most = grain.most(r);
  const wide = (down: number) => most * (0.6 + 0.4 * Math.sqrt(Math.max(0, 1 - down * down)));
  const areaOf = ({ from, to }: { from: number; to: number }) => {
    const [first, last] = [blocks[landAt[from]!]!, blocks[landAt[to - 1]!]!];
    return { from, to, start: first.start, long: last.start + last.long - first.start };
  };
  const continents = areas.map(areaOf);
  const line = (down: number, w: number) => {
    const px = (2 * Math.PI * down) / span;
    for (const { from, to, start, long } of continents) {
      const room = long * px - w * grain.sea;
      const many = Math.floor(room / (w * grain.along));
      for (let c = 0; c < many; c += 1) {
        const x = start + ((w * grain.sea) / 2 + ((c + 0.5) / many) * room) / px;
        const land = blocks.findLastIndex((block) => block.start <= x);
        const lot = nearestLot(blocks[land]!, x, { taken: taken[land]!, far: grain.far });
        const place = { x, down: down / r - 1, w: w / r, isLate: false };
        if (lot >= 0) {
          const { k, nth } = blocks[land]!.lots[lot]!;
          taken[land]!.add(lot);
          used[k]! += 1;
          lies[k]! |= 1 << nth;
          face.push({ k, nth, lot, ...place });
          continue;
        }
        const k = leastUsed(clamp(atIn(blocks[land]!, x), from, to - 1), used, [from, to]);
        let nth = 0;
        while (lies[k]! & (1 << nth)) nth += 1;
        used[k]! += 1;
        lies[k]! |= 1 << nth;
        if (nth < FACE_RANKS) face.push({ k, nth, lot: -1, ...place });
      }
    }
  };
  for (let down = r - wide(1) * grain.first; down > r * 0.36; ) {
    const w = wide(down / r);
    line(down, w);
    down -= (w + wide((down - w * 1.4) / r)) * 0.5 * grain.down;
  }
  // Those that come only on the way already lie between the others, in the ground.
  for (const [index, { start, long, lots }] of blocks.entries()) {
    for (const [lot, { k, nth, x }] of lots.entries()) {
      if (taken[index]!.has(lot)) continue;
      const part = ((index * 7 + lot * 13) % 17) / 17;
      face.push({ k, nth, x: start + long * clamp(0.5 + (x / long) * 1.05, 0.06, 0.94), down: -grain.late - part * 0.3, w: (most / r) * 0.62, lot, isLate: true });
    }
  }
  // The ones further inside are painted first.
  return face.toSorted((a, b) => a.down - b.down);
}

const atIn = ({ land: { from, to }, start, long }: Block, x: number) => Math.round(from + ((x - start) / long) * (to - from) - 0.5);

/** A place on the edge that lies above it and that no other cover has taken, or -1. */
function nearestLot({ lots, start, long }: Block, x: number, { taken, far }: { taken: Set<number>; far: (row: number) => number }): number {
  let [lot, least] = [-1, Infinity];
  for (const [j, { x: aside, row }] of lots.entries()) {
    const away = Math.abs(start + long / 2 + aside - x) + far(row);
    if (!taken.has(j) && away < least) [lot, least] = [j, away];
  }
  return lot;
}

/** A word close by that has the fewest covers so far. */
function leastUsed(near: number, used: Uint8Array, [from, to]: readonly [number, number]): number {
  let best = near;
  const cost = (k: number) => used[k]! * 3 + Math.abs(k - near) * 0.3;
  for (let k = Math.max(from, near - 9); k <= Math.min(to - 1, near + 9); k += 1) if (cost(k) < cost(best)) best = k;
  return best;
}

/** Whose covers lie there on the whole planet, or -1: in the sea between two areas and in the middle there are none. `x` is a place along the columns, and `down` how far it is below the edge, in parts of the round. */
export function landOn(round: Places, x: number, down: number): number {
  const { areas, landAt, face, span } = round;
  const at = ((x % span) + span) % span;
  const area = areas.findLast(({ start }) => start <= at);
  const covers = area ? face.filter((one) => !one.isLate && one.x >= area.start && one.x < area.start + area.long) : [];
  if (!area || covers.length === 0) return -1;
  const long = 2 * Math.PI * (1 - down);
  const [sea, deep] = [Math.max(...covers.map(({ w }) => w)) * 0.38, Math.max(...covers.map((one) => 0.7 * one.w - one.down))];
  const isOff = Math.min(at - area.start, area.start + area.long - at) * (long / span) < sea;
  return isOff || down > deep ? -1 : landAt[clamp(Math.round(round.atAlong(at)), area.from, area.to - 1)]!;
}
