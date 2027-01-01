import type { Database } from "../../core/db/client.ts";
import { pickTelling } from "../../core/feel/index.ts";
import { type Fingerprints, PLENTY, readFeel } from "../../core/feel/memory.ts";
import { type Area, AREAS, areaOf } from "./areas.ts";
import { wordAt } from "../word-planet/words.ts";
import { entriesOf } from "./atlas.server.ts";
import { judgedAs } from "./judged.server.ts";
import { traitName } from "./names.server.ts";
import { WORDS } from "./words.ts";

/** A word for something that a game has. */
export interface OwnWord {
  /** The address of the aspect, such as `feel.tension`. */
  key: string;
  text: string;
  /** Null for a list whose groups have no areas, such as the one of the demo. */
  area: Area | null;
}

/** One that a game's page shows. */
export interface FeltWord extends OwnWord {
  /** Its name in the address of its place on the planet, or null for a word that isn't there. */
  slug: string | null;
  sign: string;
}

/** One area of a game's feel, with its own words for it. */
export interface OwnArea {
  area: Area | null;
  /** The most telling one first. */
  words: FeltWord[];
}

/** So many areas stand beside each other at most, and each with so many words. */
const [MOST_AREAS, MOST_WORDS] = [4, 3];
/** Two areas are always there, and any other one only when at least this share of all games has less of it. */
const [ALWAYS, STRONG] = [2, 0.4];
/** "Story" and "fighting" say no more than the name of their area. */
const SAYS_NOTHING = new Set(["story.importance", "fight.amount", "view.busy_screen", "asks.learning", "growth.levels", "shape.quests", "shape.matches", "shape.endless", "sound.voices"]);
/** Half and quarter strengths count little, so that one thing done fully beats five that are only there. */
const POWER = 2.5;
/** What 0, a half, 1 and so on up to 10 count. It is worked out once, because every score of every game is looked at. */
const STRENGTH = Float32Array.from({ length: 21 }, (_, halves) => (halves / 20) ** POWER);

/** What makes a game what it is: its strongest areas, each with a few words. Null without any safe traits, an empty list if there are only details. */
export async function ownAreas(sql: Database, gameId: number) {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const row = feel.prints.row.get((await judgedAs(sql, [gameId]))(gameId));
  if (row === undefined) return null;
  const entries = entriesOf(feel.prints, row);
  const first = entries[0];
  if (!first) return null;
  const felt = entries.flatMap(({ key, kind, col: column, value, label, where }) => {
    if (kind !== "score" || value < PLENTY || SAYS_NOTHING.has(key)) return [];
    const area = areaOf(key);
    // How long a game takes is no feeling.
    if (WORDS.has(key) && !area) return [];
    const word = { key, area, sign: where[1], text: traitName(key, label), slug: wordAt(key)?.slug ?? null };
    return [{ word, column, weight: feel.likeness.standsOut(row, column) * (value / 10) ** 1.5 }];
  });
  return { count: entries.length, sign: first.where[1], areas: strongestAreas(feel.prints, row, felt) };
}

interface Candidate {
  word: FeltWord;
  column: number;
  weight: number;
}

function strongestAreas(prints: Fingerprints, row: number, felt: Candidate[]): OwnArea[] {
  if (!felt.length) return [];
  const strengthOf = strengthIn(prints);
  // A list whose groups have no areas, such as the one of the demo, has all of its words in one.
  const strongest = [...new Set(felt.map(({ word }) => word.area))]
    .map((area) => ({ area, strength: area ? strengthOf(row, area) : 0 }))
    .toSorted((a, b) => b.strength - a.strength)
    .filter(({ strength }, index) => index < ALWAYS || strength >= STRONG)
    .slice(0, MOST_AREAS);
  const said: number[] = [];
  return strongest.flatMap(({ area }) => {
    const words = pickTelling(prints, felt.filter(({ word }) => word.area === area), { count: MOST_WORDS, perGroup: MOST_WORDS, said });
    said.push(...words.map(({ column }) => column));
    return words.length > 0 ? [{ area, words: words.map(({ word }) => word) }] : [];
  });
}

const kept = new WeakMap<Fingerprints, (row: number, area: Area) => number>();

/** For each game and area: the share of all games that have less of it. */
function strengthIn(prints: Fingerprints): (row: number, area: Area) => number {
  const known = kept.get(prints);
  if (known) return known;
  const columns = prints.aspects.flatMap(({ address, kind }, column) => {
    const area = areaOf(address);
    return kind === "score" && area ? [{ column, area: AREAS.indexOf(area) }] : [];
  });
  const sums = new Float32Array(prints.size * AREAS.length);
  for (let row = 0; row < prints.size; row += 1) {
    for (const { column, area } of columns) sums[row * AREAS.length + area]! += STRENGTH[2 * (prints.value(row, column) ?? 0)]!;
  }
  const sorted = AREAS.map((_, area) => Float32Array.from({ length: prints.size }, (__, row) => sums[row * AREAS.length + area]!).sort());
  const find = (row: number, name: Area) => {
    const area = AREAS.indexOf(name);
    const own = sums[row * AREAS.length + area]!;
    let [from, to] = [0, prints.size];
    while (from < to) {
      const middle = (from + to) >> 1;
      if (sorted[area]![middle]! < own) from = middle + 1;
      else to = middle;
    }
    return from / prints.size;
  };
  kept.set(prints, find);
  return find;
}
