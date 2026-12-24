import { type Fingerprints, FULL, UNKNOWN } from "../feel/memory.ts";
import { NONE } from "./address.ts";
import { guessers, type Sparse, sparseOf } from "./guess.ts";

/** What the order goes by beside a game's fingerprint. */
export interface Known {
  id: number;
  name: string;
  summary: string;
  keywords: string[];
  /** Games with the same one belong together. */
  series: string | null;
  popularity: number;
  combined: number | null;
}
export interface Order {
  /** The games by their row in the fingerprints. */
  ids: Uint32Array;
  /** How many games have each word. */
  counts: Uint16Array;
  /** The best rows of each word, `LIST` places for each, and `NONE` behind the last. */
  best: Uint16Array;
  /** How much each game is about each word, one word after the other: from `HAS` on it has the word, from `SOME` on a little of it. */
  about: Uint8Array;
  /** How well known and how good each game is, and a number for its series. */
  fame: Float32Array;
  series: Uint32Array;
}
/** So many games stand on the wall of a word. */
export const LIST = 240;
export const [HAS, SOME] = [77, 46];

/** From here on a game has a word, and from there on a little of it. */
const [MEMBER, LITTLE] = [0.45, 0.25];
/** How much it counts how well known a game is, and how much it is about the word. */
export const [KNOWN, ABOUT] = [1.25, 2.2];
/** The highest that `about` gets. */
const MOST = 1.25;
/** The first ones are all of another series. A few more of those come then, and the rest behind. */
const [ALL_DIFFER, THEN] = [24, 6];
const PLAIN = new Set("with your that into from about made play game games stories story music things like every other side people somebody someone more there".split(" "));

/** The beginnings of the words that say something. */
export const stems = (text: string): Set<string> =>
  new Set(text.toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter((word) => word.length > 3 && !PLAIN.has(word)).map((word) => (word.length > 5 ? word.slice(0, 5) : word.replace(/s+$/, ""))));

/** Of two games that are about a word as much, the better known and the better one. */
function fameOf({ popularity, combined }: Known): number {
  const known = Math.min(1.2, Math.log10(1 + popularity) / 3.2) * 0.8 * (combined === null ? 0.8 : 1);
  return known + (combined === null ? 0 : (Math.max(0, combined - 55) / 45) * 0.6);
}

function seriesOf({ name, series }: Known): string {
  if (series !== null) return series;
  const parts = name.toLowerCase().replace(/^the /, "").replace(/[^\p{L}\p{N}_\s]/gu, "").split(/\s+/).filter((part) => part && !/^(?:\d+|[ivx]+)$/.test(part));
  const [first = ""] = parts;
  return first.length > 7 ? first : parts.slice(0, 2).join(" ");
}

/** Which games say a stem in their name, their summary and their keywords. */
class Spoken {
  /** What it counts when the name says it, the summary, or a keyword, and how much more when two of them do. */
  static readonly #COUNTS = [0.15, 0.12, 0.06];
  static readonly #TWICE = 0.03;
  readonly #where = Spoken.#COUNTS.map(() => new Map<string, number[]>());
  readonly #said: Uint8Array;
  constructor(games: Known[]) {
    this.#said = new Uint8Array(games.length);
    for (const [row, { name, summary, keywords }] of games.entries()) {
      for (const [k, text] of [name, summary, keywords.join(" ")].entries()) for (const stem of stems(text)) {
        const where = this.#where[k]!;
        const list = where.get(stem);
        if (list) list.push(row);
        else where.set(stem, [row]);
      }
    }
  }
  /** Gives how much each game says a word. */
  of(text: string): (row: number) => number {
    this.#said.fill(0);
    for (const [k, where] of this.#where.entries()) for (const stem of stems(text)) for (const row of where.get(stem) ?? []) this.#said[row]! |= 1 << k;
    return (row) => {
      const said = this.#said[row]!;
      if (said === 0) return 0;
      const by = Spoken.#COUNTS.filter((_, k) => said & (1 << k));
      return Math.max(...by) + (by.length > 1 ? Spoken.#TWICE : 0);
    };
  }
}

/** From 0 to 255 for each word and game: whether the word is among the first things to say about the game, measured by how much there is to say. It writes into `out`, because another table of this size would be a waste. */
function standOut({ starts, columns, values }: Sparse, wordOf: Map<number, number>, words: number, out: Uint8Array): void {
  const size = starts.length - 1;
  const have = new Uint32Array(words);
  for (let at = 0; at < columns.length; at += 1) {
    const word = wordOf.get(columns[at]!);
    if (word !== undefined && values[at]! >= 0.6) have[word]! += 1;
  }
  const rare = Float64Array.from(have, (count) => Math.log((size + 50) / (count + 50)));
  for (let row = 0; row < size; row += 1) {
    const own: [word: number, tells: number][] = [];
    let facts = 0;
    for (let at = starts[row]!; at < starts[row + 1]!; at += 1) {
      const word = wordOf.get(columns[at]!);
      if (word === undefined) continue;
      if (values[at]! >= 0.5) facts += 1;
      own.push([word, values[at]! * rare[word]!]);
    }
    own.sort((a, b) => b[1] - a[1]);
    for (const [place, [word]] of own.entries()) out[word * size + row] = Math.round(255 * Math.exp((-1.5 * place) / Math.max(12, facts)));
  }
}

/** One of each series to begin with, and more of them only behind the first ones. */
function spread(rows: number[], series: string[]): number[] {
  const had = new Set<string>();
  const [first, later]: [number[], number[]] = [[], []];
  for (const row of rows) {
    (had.has(series[row]!) ? later : first).push(row);
    had.add(series[row]!);
  }
  return [...first.slice(0, ALL_DIFFER), ...later.slice(0, THEN), ...first.slice(ALL_DIFFER), ...later.slice(THEN)].slice(0, LIST);
}

/**
 * Which games come first for a word: those that are strongly about it, and
 * among them the well-known ones. About two thirds of the words are a plain yes
 * or no in a fingerprint, so how much a game is about one comes from the rest:
 * whether one would guess the word from everything else that is known of it,
 * whether its name, its summary or a keyword say it, and whether the word stands
 * out among what there is to say about it.
 *
 * It calculates for some ten seconds without a pause, so it belongs in a thread
 * of its own. `games` are in the order of the rows.
 */
export function orderOf(prints: Fingerprints, games: Known[], words: { address: string; text: string }[]): Order {
  const { size, values } = prints;
  const width = prints.aspects.length;
  const columns = words.map(({ address }) => prints.column.get(address) ?? -1);
  const sparse = sparseOf(prints);
  const guess = guessers(sparse, width, columns);
  const spoken = new Spoken(games);
  const [fame, series] = [games.map(fameOf), games.map(seriesOf)];
  const order: Order = { ids: Uint32Array.from(prints.gameIds), counts: new Uint16Array(words.length), best: new Uint16Array(words.length * LIST).fill(NONE), about: new Uint8Array(words.length * size), fame: Float32Array.from(fame), series: numbered(series) };
  standOut(sparse, new Map(columns.flatMap((column, word) => (column < 0 ? [] : [[column, word] as const]))), words.length, order.about);
  const [much, about] = [new Float32Array(size), new Float32Array(size)];
  for (const [word, column] of columns.entries()) {
    const line = order.about.subarray(word * size, (word + 1) * size);
    if (column < 0) continue;
    const says = spoken.of(words[word]!.text);
    const has: number[] = [];
    for (let row = 0; row < size; row += 1) {
      const value = values[row * width + column]!;
      much[row] = value === UNKNOWN ? 0 : value / FULL;
      if (much[row]! >= 0.5) has.push(row);
      if (much[row]! >= MEMBER) order.counts[word]! += 1;
    }
    const typical = typicalOf(sparse, guess[word] ?? null, has);
    const own: number[] = [];
    for (let row = 0; row < size; row += 1) {
      const [t, stands] = [much[row]!, line[row]! / 255];
      line[row] = 0;
      if (t === 0) continue;
      const strong = t * (0.3 + 0.6 * (typical.get(row) ?? 0) + 0.1 * stands) + (t >= 0.5 ? says(row) : 0);
      about[row] = fame[row]! * KNOWN + strong * ABOUT + (t >= MEMBER ? 1 : -1);
      if (t >= LITTLE) own.push(row);
      line[row] = t >= MEMBER ? HAS + Math.round((255 - HAS) * Math.min(1, strong / MOST)) : t >= LITTLE ? SOME + Math.round((30 * (t - LITTLE)) / (MEMBER - LITTLE)) : 0;
    }
    own.sort((a, b) => about[b]! - about[a]!);
    // Whoever has only a little of it stands on the wall only where hardly anybody has more.
    order.best.set(spread(own.slice(0, 2 * LIST), series).filter((row, place) => place < 40 || much[row]! >= MEMBER), word * LIST);
  }
  return order;
}

/** The same series, the same number. */
function numbered(series: string[]): Uint32Array {
  const at = new Map<string, number>();
  return Uint32Array.from(series, (name) => {
    const number = at.get(name) ?? at.size;
    at.set(name, number);
    return number;
  });
}

/** Of the games that have the word: from 0 for the one where one would expect it least to 1. */
function typicalOf({ starts, columns, values }: Sparse, guess: Float64Array | null, has: number[]): Map<number, number> {
  if (!guess) return new Map();
  const expected = has.map((row): [row: number, much: number] => {
    let sum = 0;
    for (let at = starts[row]!; at < starts[row + 1]!; at += 1) sum += values[at]! * guess[columns[at]!]!;
    return [row, sum];
  });
  expected.sort((a, b) => a[1] - b[1]);
  return new Map(expected.map(([row], place) => [row, (place + 0.5) / has.length]));
}
