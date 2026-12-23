import type { Database } from "../db/client.ts";
import { normalizeName } from "./names.ts";

export interface KnownWord {
  word: string;
  /** In how many names it is. */
  names: number;
  /** Of the best known game with it. */
  popularity: number;
}

/** One that a typed word could be, and how many slips lie between them. */
export type Close = KnownWord & { slips: number };

/** So many typed words stay compared. */
const MOST_COMPARED = 2_000;
/** New words show up after this time, in milliseconds. A rebuild brings them, and nobody tells the site. */
const LOOK_AGAIN_AFTER = 60_000;

/**
 * The words that names of games are made of. They stay in memory, because every
 * misspelled word is compared with a quarter of a million of them. In the order
 * of their letters, words with the same beginning are compared only once with it.
 */
export class KnownWords {
  readonly #words: string[];
  readonly #names: number[];
  readonly #popularity: number[];
  /** How many letters each has in common with the one before it. */
  readonly #shared: Uint8Array;
  /** What was compared last. Whoever types a sentence asks for its first words again and again. */
  readonly #compared = new Map<string, Close[]>();

  /** What series and franchises are called, as `normalizeName` writes it. */
  readonly series: ReadonlySet<string>;

  constructor(known: KnownWord[], series: ReadonlySet<string> = new Set()) {
    this.series = series;
    const inOrder = known.toSorted((a, b) => (a.word < b.word ? -1 : 1));
    this.#words = inOrder.map(({ word }) => word);
    this.#names = inOrder.map(({ names }) => names);
    this.#popularity = inOrder.map(({ popularity }) => popularity);
    this.#shared = Uint8Array.from(this.#words, (word, index) => sharedBy(this.#words[index - 1] ?? "", word));
  }

  find(word: string): KnownWord | null {
    let [from, to] = [0, this.#words.length];
    while (from < to) {
      const middle = (from + to) >> 1;
      if (this.#words[middle]! < word) from = middle + 1;
      else to = middle;
    }
    return this.#words[from] === word ? this.#at(from) : null;
  }

  /** The words that so many slips could have turned into this one, each with how many it takes. A slip is a letter that is wrong, missing, extra, or swapped with its neighbour. */
  near(typed: string, most: number): readonly Close[] {
    const key = `${most} ${typed}`;
    const before = this.#compared.get(key);
    if (before) return before;
    const found = this.#compare(typed, most);
    if (this.#compared.size >= MOST_COMPARED) this.#compared.clear();
    this.#compared.set(key, found);
    return found;
  }

  #compare(typed: string, most: number): Close[] {
    const found: Close[] = [];
    const rows = new SlipRows(typed, most);
    for (let index = 0; index < this.#words.length; index += 1) {
      const slips = rows.next(this.#words[index]!, this.#shared[index]!);
      if (slips <= most) found.push({ ...this.#at(index), slips });
    }
    return found;
  }

  #at(index: number): KnownWord {
    return { word: this.#words[index]!, names: this.#names[index]!, popularity: this.#popularity[index]! };
  }
}

/**
 * Counts slips as `countSlips` does, for one word after the other in the order
 * of their letters. What words have in common at their beginning is counted once.
 */
class SlipRows {
  readonly #letters: number[];
  readonly #most: number;
  readonly #width: number;
  /** One row for each letter of the other word: so many slips are between its first letters and the first ones typed. */
  readonly #rows: Uint8Array;
  readonly #fewest: Uint8Array;
  /** So many rows hold for the next word as well. */
  #ready = 0;
  /** From this letter on, no word with the same beginning is close enough. */
  #lost = Infinity;

  constructor(typed: string, most: number) {
    this.#letters = Array.from({ length: typed.length }, (_, index) => typed.charCodeAt(index));
    this.#most = most;
    this.#width = typed.length + 1;
    const deepest = typed.length + most;
    this.#rows = new Uint8Array(this.#width * (deepest + 1)).fill(most + 1);
    this.#fewest = new Uint8Array(deepest + 1);
    for (let column = 0; column <= Math.min(most, typed.length); column += 1) this.#rows[column] = column;
  }

  /** How many slips it takes, or Infinity when it is more than anybody asked for. */
  next(word: string, shared: number): number {
    this.#ready = Math.min(this.#ready, shared);
    if (shared >= this.#lost) return Infinity;
    this.#lost = Infinity;
    if (Math.abs(word.length - this.#letters.length) > this.#most) return Infinity;
    while (this.#ready < word.length) {
      this.#ready += 1;
      this.#fewest[this.#ready] = this.#fill(this.#ready, word.charCodeAt(this.#ready - 1), this.#ready > 1 ? word.charCodeAt(this.#ready - 2) : 0);
      // Two swapped letters can still make up for one slip.
      if (this.#fewest[this.#ready]! > this.#most && this.#fewest[this.#ready - 1]! >= this.#most) {
        this.#lost = this.#ready;
        return Infinity;
      }
    }
    return this.#rows[word.length * this.#width + this.#letters.length]!;
  }

  #fill(at: number, letter: number, before: number): number {
    const [rows, width, letters, most] = [this.#rows, this.#width, this.#letters, this.#most];
    const row = at * width;
    let fewest = Math.min(at, most + 1);
    rows[row] = fewest;
    // Farther from the middle there are too many missing or extra ones already.
    const last = Math.min(letters.length, at + most);
    for (let column = Math.max(1, at - most); column <= last; column += 1) {
      const own = letters[column - 1]!;
      let slips = rows[row - width + column - 1]! + (own === letter ? 0 : 1);
      if (column > at - most) slips = Math.min(slips, rows[row + column - 1]! + 1);
      if (column < at + most) slips = Math.min(slips, rows[row - width + column]! + 1);
      if (own === before && column > 1 && letter === letters[column - 2]) slips = Math.min(slips, rows[row - 2 * width + column - 2]! + 1);
      rows[row + column] = slips;
      if (slips < fewest) fewest = slips;
    }
    return fewest;
  }
}

interface Kept {
  known: KnownWords;
  stamp: string;
  lookedAt: number;
  looking: Promise<void> | null;
}

/** One copy for each database, because tests and commands work with several. */
let kept = new WeakMap<Database, Kept>();

/** When they get old, whoever asks still gets them at once, and new ones are read in the background. */
export async function knownWords(sql: Database): Promise<KnownWords> {
  const own = kept.get(sql) ?? { known: new KnownWords([]), stamp: "", lookedAt: -Infinity, looking: null };
  kept.set(sql, own);
  const isFirst = own.stamp === "";
  if (!own.looking && (isFirst || performance.now() - own.lookedAt > LOOK_AGAIN_AFTER)) {
    own.lookedAt = performance.now();
    const looking = look(sql, own).finally(() => (own.looking = null));
    own.looking = looking;
    if (!isFirst) looking.catch(() => {});
  }
  if (isFirst) await own.looking;
  return own.known;
}

/** After a rebuild in the same process, which only tests and commands do. */
export function forgetWords(): void {
  kept = new WeakMap();
}

async function look(sql: Database, own: Kept): Promise<void> {
  const [{ stamp }] = await sql<[{ stamp: string }]>`
    select concat(count(*), ' ', sum(hashtext(word)::int8 * names + popularity), ' ', (select sum(hashtext(name)) from terms where kind in ('series', 'franchise'))) as stamp from search_words`;
  if (stamp === own.stamp) return;
  // As three long texts, because a quarter of a million rows hold up every page for half a second.
  const [all] = await sql<[{ words: string | null; names: string; popularity: string }]>`
    select string_agg(word, ' ' order by word) as words, string_agg(names::text, ' ' order by word) as names, string_agg(popularity::text, ' ' order by word) as popularity from search_words`;
  const [names, popularity] = [all.names, all.popularity].map((numbers) => numbers?.split(" ").map(Number) ?? []) as [number[], number[]];
  const words = all.words?.split(" ") ?? [];
  const series = await sql<{ name: string }[]>`select distinct name from terms where kind in ('series', 'franchise')`;
  own.known = new KnownWords(words.map((word, index) => ({ word, names: names[index]!, popularity: popularity[index]! })), new Set(series.map(({ name }) => normalizeName(name))));
  own.stamp = stamp;
}

function sharedBy(a: string, b: string): number {
  let length = 0;
  while (length < a.length && a[length] === b[length]) length += 1;
  return length;
}
