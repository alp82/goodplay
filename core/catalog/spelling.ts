import type { Queryable } from "../db/client.ts";

/** A word in this many names is taken as spelled right, even when a better known word is close to it. */
const COMMON = 30;
const MOST_READINGS = 8;
/** In a sentence more is at stake than a list of names, so a word in fewer names is one as well. Slips are in up to seven. */
const A_WORD = 10;

/** What a typed word may have been meant as. */
export interface Reading {
  word: string;
  /** The share of its letters that had to change. 0 for the word as typed. */
  cost: number;
}

/** For each typed word itself and the known words that a few slips of the finger could have turned into it. */
export async function readingsOf(sql: Queryable, typed: string[]): Promise<Reading[][]> {
  const known = await sql<{ word: string }[]>`
    select word from search_words where word = any(${typed}::text[]) and names >= ${COMMON}`;
  const common = new Set(known.map((row) => row.word));
  const doubtful = typed.filter((word) => !common.has(word) && slipsAllowed(word) > 0);
  const close = doubtful.length === 0 ? [] : await sql<{ typed: string; word: string; names: number; popularity: number }[]>`
    select t.typed, w.word, w.names, w.popularity
    from unnest(${doubtful}::text[], ${doubtful.map(slipsAllowed)}::int[]) as t(typed, slips)
    -- Two swapped letters count as two changes here, so the search goes one step further.
    join search_words w on length(w.word) between length(t.typed) - t.slips and length(t.typed) + t.slips
      and levenshtein_less_equal(w.word, t.typed, t.slips + 1) <= t.slips + 1`;
  return typed.map((word) => {
    const corrections = close
      .filter((row) => row.typed === word && row.word !== word)
      .map((row) => ({ ...row, slips: countSlips(word, row.word) }))
      .filter((row) => row.slips <= slipsAllowed(word))
      // Dozens of words can be equally close and equally unknown. The order must not depend on how they were read,
      // or the same search finds something else each time.
      .toSorted((a, b) =>
        a.slips - b.slips || b.popularity - a.popularity || b.names - a.names || (a.word < b.word ? -1 : 1))
      .slice(0, MOST_READINGS)
      .map((row) => ({ word: row.word, cost: row.slips / word.length }));
    return [{ word, cost: 0 }, ...corrections];
  });
}

/** Tells whether a word is one, and no slip of the finger. Names of games are full of them. */
export async function spelledRight(sql: Queryable, words: string[]): Promise<(word: string) => boolean> {
  const known = await sql<{ word: string }[]>`select word from search_words where word = any(${words}::text[]) and names >= ${A_WORD}`;
  const right = new Set(known.map(({ word }) => word));
  return (word) => right.has(word);
}

/** Short words turn into other words with a single change, and numbers mean what they say. */
function slipsAllowed(word: string): number {
  if (word.length < 4 || word.length > 30 || /^\d+$/.test(word)) return 0;
  if (word.length < 6) return 1;
  return word.length < 10 ? 2 : 3;
}

/** Letters that are wrong, missing, extra, or swapped with their neighbour. */
export function countSlips(a: string, b: string): number {
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1];
      let slips = Math.min(row[j - 1]! + 1, last[j]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        slips = Math.min(slips, beforeLast[j - 2]! + 1);
      }
      row.push(slips);
    }
    beforeLast = last;
    last = row;
  }
  return last[b.length]!;
}
