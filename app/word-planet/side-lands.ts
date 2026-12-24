import { AT_SIDE, type Block, type Column, knownOf, type Laid, layFace } from "./columns.ts";
import type { Places } from "./places.ts";

/** How far one cover on the edge is from the next one below it. */
export const DOWN = 68;
/** What is read of a group beside its covers: how wide it may be, and how far one word is from the next. */
const [ROOM, GAP] = [190, 15];
/** Its name stands in so much above its words. */
const TITLE = 40;
/** So many words of a group are read there at most, in so many lines. The others come with the rows. */
const [MOST, LINES] = [9, 5];

/** The groups of the planet at its right side, one below the other: a name, the best known words, and covers beside them. */
export function laySide(round: Places): Laid & { firsts: number[] } {
  const known = knownOf(round);
  const ranks = known.toSorted((a, b) => b - a);
  const [first, second] = [0.1, 0.3].map((part) => ranks[Math.floor(part * round.n)]!) as [number, number];
  const sizeOf = (k: number) => (known[k]! >= first ? 23 : known[k]! >= second ? 19 : 16);
  const cells = new Array<Column>(round.n);
  const lotOf = new Int16Array(round.n).fill(-1);
  const firsts: number[] = [];
  let span = 0;
  for (const block of round.blocks) {
    const own = Array.from({ length: block.land.to - block.land.from }, (_, k) => block.land.from + k);
    const best = own.toSorted((a, b) => known[b]! - known[a]!);
    firsts.push(best[0]!);
    const y = layLines(cells, linesOf(round, own, best, sizeOf), span);
    const long = Math.max(y, TITLE + DOWN) + 24;
    // The others come out from between them.
    for (const [j, k] of own.entries()) cells[k] ??= { deep: 0, size: 0, half: 0, wide: 0, middle: span + TITLE + ((j + 0.5) / own.length) * (long - TITLE - 24) };
    [block.start, block.long] = [span, long];
    span += long;
    block.lots = lotsOf(round, block, best);
    for (const [lot, { k }] of block.lots.entries()) lotOf[k] = lot;
  }
  return { span, cells, face: layFace(round, span, AT_SIDE), lotOf, firsts };
}

interface Written {
  k: number;
  wide: number;
  size: number;
}
/** They stand in the order of the round, so nobody has to pass anybody on the way to the rows. */
function linesOf(round: Places, own: number[], best: number[], sizeOf: (k: number) => number): Written[][] {
  const { play: { glass }, words } = round;
  // What would have to be too small to be read here comes with the rows.
  const short = best.filter((k) => glass.measure(words[k]!.text, 14.5) <= ROOM);
  for (let many = Math.min(MOST, short.length); ; many -= 1) {
    const picked = new Set(short.slice(0, many));
    const lines: Written[][] = [];
    let long = Infinity;
    for (const k of own) {
      if (!picked.has(k)) continue;
      const size = round.fit(words[k]!.text, ROOM, sizeOf(k));
      const wide = glass.measure(words[k]!.text, size);
      if (long + GAP + wide > ROOM) {
        lines.push([]);
        long = -GAP;
      }
      lines.at(-1)!.push({ k, wide, size });
      long += GAP + wide;
    }
    if (lines.length <= LINES || many === 0) return lines;
  }
}

/** Each word's place, from the edge inwards. Gives how long the lines are. */
function layLines(cells: Column[], lines: Written[][], at: number): number {
  let y = TITLE;
  for (const line of lines) {
    const high = Math.max(...line.map(({ size }) => size)) * 1.52;
    let deep = 0;
    for (const { k, wide, size } of line.toReversed()) {
      cells[k] = { middle: at + y + high / 2, deep, size, half: 0, wide: 0 };
      deep += wide + GAP;
    }
    y += high;
  }
  return y;
}

/** The best game of each of its best known words, three beside each other. */
function lotsOf(round: Places, { long }: Block, best: number[]): Block["lots"] {
  const many = Math.max(1, Math.floor((long - 6) / DOWN));
  const had = new Set<number>();
  const lots: Block["lots"] = [];
  for (const k of best) {
    if (lots.length >= many * 3) break;
    const [game] = round.games(k);
    if (game === undefined || had.has(game)) continue;
    had.add(game);
    lots.push({ k, x: (Math.floor(lots.length / 3) - (many - 1) / 2) * DOWN, row: lots.length % 3 });
  }
  const lines = Math.ceil(lots.length / 3);
  return lines < many ? lots.map((lot) => ({ ...lot, x: lot.x + ((many - lines) / 2) * DOWN })) : lots;
}
