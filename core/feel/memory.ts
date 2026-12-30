import type { Database } from "../db/client.ts";
import type { TraitList } from "../fingerprint/definition.ts";
import { inCommon } from "../in-common.ts";
import { readList } from "../fingerprint/lists.ts";
import { type Commonness, countAspects } from "./commonness.ts";
import { type Fingerprint, Fingerprints } from "./fingerprints.ts";
import { Likeness } from "./likeness.ts";

export { frequenciesOf } from "./commonness.ts";
export { type Fingerprints, FULL, NOTICED, PLENTY, UNKNOWN } from "./fingerprints.ts";

/** All fingerprints, ready to compare. */
export interface Feel {
  prints: Fingerprints;
  common: Commonness;
  likeness: Likeness;
}

/**
 * New fingerprints show up after this time, in milliseconds. Whatever was
 * compared with all games has to be compared again then, so while writers are at
 * work every look costs a second of calculating.
 */
const LOOK_AGAIN_AFTER = 60_000;
/** A new list takes over once it has this share of the fingerprints of the one before it. */
const ENOUGH_TO_TAKE_OVER = 0.5;
/** Every worker reads them all, and what a thousand at a time leave behind is a hundred megabytes for each. */
const BATCH = 100;
/** So long goes what was read from the catalog for all of them. The catalog changes in a rebuild, and nobody tells. */
export const CATALOG_KEPT_FOR = 60_000;

interface Kept {
  feel: Feel | null;
  list: TraitList | null;
  /** When each fingerprint was calculated, to notice those that changed. */
  stamps: Map<number, number>;
  lookedAt: number;
  looking: Promise<void> | null;
}

/** One copy for each database, because tests and commands work with several. */
const kept = inCommon("fingerprints", () => new WeakMap<Database, Kept>());

/**
 * The fingerprints of the newest list that has enough of them, or null when
 * there are none. They stay in memory. When they get old, whoever asks still gets them
 * at once, and what is new is read in the background. It fails when they can't be
 * read, and never says then that there are none.
 */
export async function readFeel(sql: Database): Promise<Feel | null> {
  let own = kept.get(sql);
  if (!own) kept.set(sql, (own = { feel: null, list: null, stamps: new Map(), lookedAt: -Infinity, looking: null }));
  if (!own.looking && performance.now() - own.lookedAt > LOOK_AGAIN_AFTER) {
    let isRead = false;
    own.looking = look(sql, own).then(() => void (isRead = true)).finally(() => {
      // Without any fingerprints whoever comes next tries again. For a minute it would look as if there were none.
      if (isRead || own.feel) own.lookedAt = performance.now();
      own.looking = null;
    });
    // Whoever has older fingerprints doesn't wait, so nobody else would catch it.
    if (own.feel) own.looking.catch(() => {});
  }
  if (!own.feel) await own.looking;
  return own.feel;
}

/** Only the fingerprints, for whoever works with them once, in a thread of their own, and compares no games with each other. */
export async function readPrints(sql: Database): Promise<Fingerprints | null> {
  const version = await versionToUse(sql);
  if (version === null) return null;
  const rows = await sql<{ id: number }[]>`select game_id as id from fingerprints where version = ${version} order by game_id`;
  const ids = rows.map(({ id }) => id);
  return new Fingerprints(await readList(sql, version)).with(ids, readParts(sql, version, ids));
}

/** What changes when fingerprints do, as one short text. */
export async function stampOfPrints(sql: Database): Promise<string | null> {
  const version = await versionToUse(sql);
  if (version === null) return null;
  const found = await sql<{ games: number; last: string }[]>`select count(*)::int as games, coalesce(max(calculated_at)::text, '') as last from fingerprints where version = ${version}`;
  const { games, last } = found[0]!;
  return `${version} ${games} ${last}`;
}

/** The same without waiting. Right after the start there is nothing yet, and it begins to read. */
export function feelSoFar(sql: Database): Feel | null {
  // Whoever can do without fingerprints can also do without the reason why there are none.
  readFeel(sql).catch(() => {});
  return kept.get(sql)?.feel ?? null;
}

/** Reads what was added or changed since the last time. */
export async function lookForNew(sql: Database): Promise<void> {
  await readFeel(sql);
  const own = kept.get(sql)!;
  await own.looking;
  await look(sql, own);
}

async function look(sql: Database, own: Kept): Promise<void> {
  const version = await versionToUse(sql);
  if (version === null) {
    Object.assign(own, { feel: null, list: null, stamps: new Map() });
    return;
  }
  const list = own.list?.version === version ? own.list : await readList(sql, version);
  const rows = await sql<{ id: number; at: number }[]>`
    select game_id as id, extract(epoch from calculated_at)::float8 as at from fingerprints where version = ${version} order by game_id`;
  const stamps = new Map(rows.map(({ id, at }) => [id, at]));
  // A fingerprint hardly ever goes away. Then all of them are read again.
  const isSame = own.feel !== null && own.list === list && [...own.stamps.keys()].every((id) => stamps.has(id));
  const wanted = isSame ? rows.filter(({ id, at }) => own.stamps.get(id) !== at).map(({ id }) => id) : [...stamps.keys()];
  if (isSame && wanted.length === 0) return;
  const before = isSame ? own.feel!.prints : new Fingerprints(list);
  const prints = await before.with(wanted, readParts(sql, version, wanted));
  Object.assign(own, { list, stamps, feel: prints.size > 0 ? await feelOf(prints) : null });
}

async function* readParts(sql: Database, version: string, gameIds: number[]): AsyncGenerator<Fingerprint[]> {
  for (let start = 0; start < gameIds.length; start += BATCH) {
    yield await sql<Fingerprint[]>`
      select game_id as "gameId", traits, unknown from fingerprints
      where version = ${version} and game_id = any(${gameIds.slice(start, start + BATCH)}::int[])`;
  }
}

/**
 * Which list the pages go by. A new one starts without any fingerprint, and
 * writers need hours to fill it. Until it has enough, the one before answers.
 */
async function versionToUse(sql: Database): Promise<string | null> {
  const lists = await sql<{ version: string; games: number }[]>`
    select version, (select count(*)::int from fingerprints f where f.version = l.version) as games from fingerprint_lists l order by started_at, version desc`;
  let inUse: (typeof lists)[number] | null = null;
  for (const list of lists) if (!inUse || list.games >= ENOUGH_TO_TAKE_OVER * inUse.games) inUse = list;
  return inUse?.version ?? null;
}

export async function feelOf(prints: Fingerprints): Promise<Feel> {
  const common = await countAspects(prints);
  return { prints, common, likeness: await Likeness.of(prints, common) };
}
