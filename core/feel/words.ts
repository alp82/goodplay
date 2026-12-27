import type { Database } from "../db/client.ts";
import type { Aspect } from "./aspects.ts";
import { addressesFor, findDuration } from "./durations.ts";
import { type Feel, readFeel } from "./memory.ts";
import { findPeople } from "./people.ts";
import { type Meaning, Vocabulary } from "./vocabulary.ts";

/** An aspect with what a list of suggestions needs. */
export interface FoundAspect extends Aspect {
  /** How many games have it. */
  games: number;
  /** The word that led to it when its label doesn't show why, such as "woods" for "Forest". */
  matched: string | null;
  /** Less when the typed word means the opposite: "easy" finds "How hard it is", and wants less of it. */
  turn: "more" | "less";
}

const MOST_TEXT = 100;
const SUGGESTIONS = 8;

/** The whole list by group, for choosing without typing. The first group has the plainest words. */
export async function getAspects(sql: Database): Promise<{ key: string; label: string; aspects: FoundAspect[] }[]> {
  const feel = await readFeel(sql);
  if (!feel) return [];
  const all = feel.prints.aspects.map((aspect) => withCount(feel, aspect));
  return [...Map.groupBy(all, ({ group }) => group.key).values()].map((aspects) => ({ ...aspects[0]!.group, aspects }));
}

/**
 * The aspects that a few typed letters or words could mean, the best match
 * first. Misspellings are forgiven, "ten minutes" finds how long one sitting
 * takes, and "for two" how many play.
 */
export async function findAspects(sql: Database, text: string, options: { count?: number } = {}): Promise<FoundAspect[]> {
  const feel = await readFeel(sql);
  if (!feel) return [];
  const { count = SUGGESTIONS } = options;
  const asked = text.slice(0, MOST_TEXT);
  const duration = findDuration(asked);
  const counted = [...(duration ? addressesFor(duration) : []), ...findPeople(asked).map(({ address }) => address)].flatMap((address) => aspectAt(feel, address) ?? []);
  const rest = duration ? asked.replace(duration.words, " ") : asked;
  const found = vocabularyOf(feel).find(rest, count).map((meaning) => foundAs(feel, meaning));
  return [...counted, ...found.filter(({ address }) => !counted.some((one) => one.address === address))].slice(0, count);
}

/** Those of these traits that the list has. */
export async function aspectsAt(sql: Database, addresses: string[]): Promise<FoundAspect[]> {
  const feel = addresses.length > 0 ? await readFeel(sql) : null;
  return feel ? addresses.flatMap((address) => aspectAt(feel, address) ?? []) : [];
}

/** The words depend on the list alone, and fingerprints come in all the time. */
const vocabularies = new WeakMap<Feel["prints"]["list"], Vocabulary>();

export function vocabularyOf({ prints }: Feel): Vocabulary {
  let vocabulary = vocabularies.get(prints.list);
  if (!vocabulary) vocabularies.set(prints.list, (vocabulary = new Vocabulary(prints.aspects)));
  return vocabulary;
}

export function foundAs(feel: Feel, { aspect, matched, turn }: Meaning): FoundAspect {
  return { ...withCount(feel, aspect), matched, turn };
}

export function aspectAt(feel: Feel, address: string): FoundAspect | null {
  const column = feel.prints.column.get(address);
  return column === undefined ? null : withCount(feel, feel.prints.aspects[column]!);
}

const withCount = (feel: Feel, aspect: Aspect): FoundAspect => ({
  ...aspect, games: feel.common.games[feel.prints.column.get(aspect.address)!]!, matched: null, turn: "more",
});
