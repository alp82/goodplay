import type { Database } from "../db/client.ts";
import type { TraitList } from "../fingerprint/definition.ts";
import { readList } from "../fingerprint/lists.ts";
import { type Fingerprint, Fingerprints } from "./fingerprints.ts";
import { Likeness } from "./likeness.ts";

/** All fingerprints, ready to compare. */
export interface Feel {
  prints: Fingerprints;
  likeness: Likeness;
  /** How many games have each aspect. */
  games: number[];
}

/** From this score on a game has an aspect: one notices it now and then. */
export const NOTICED = 3;

/** New fingerprints show up after this time, in milliseconds. */
const LOOK_AGAIN_AFTER = 10_000;

interface Kept {
  feel: Feel | null;
  known: Map<number, Fingerprint & { at: number }>;
  list: TraitList | null;
  lookedAt: number;
  looking: Promise<void> | null;
}

/** One copy for each database, because tests and commands work with several. */
const kept = new WeakMap<Database, Kept>();

/**
 * The fingerprints of the list that was started last, or null when there are
 * none. They stay in memory. When they get old, whoever asks still gets them
 * at once, and what is new is read in the background.
 */
export async function readFeel(sql: Database): Promise<Feel | null> {
  let own = kept.get(sql);
  if (!own) kept.set(sql, (own = { feel: null, known: new Map(), list: null, lookedAt: -Infinity, looking: null }));
  if (!own.looking && performance.now() - own.lookedAt > LOOK_AGAIN_AFTER) {
    own.looking = look(sql, own).finally(() => {
      own.lookedAt = performance.now();
      own.looking = null;
    });
    // Whoever has older fingerprints doesn't wait, so nobody else would catch it.
    if (own.feel) own.looking.catch(() => {});
  }
  if (!own.feel) await own.looking;
  return own.feel;
}

/** Reads what was added or changed since the last time. */
export async function lookForNew(sql: Database): Promise<void> {
  await readFeel(sql);
  const own = kept.get(sql)!;
  await own.looking;
  await look(sql, own);
}

async function look(sql: Database, own: Kept): Promise<void> {
  const [latest] = await sql<{ version: string }[]>`select version from fingerprint_lists order by started_at desc, version limit 1`;
  if (!latest) {
    Object.assign(own, { feel: null, list: null, known: new Map() });
    return;
  }
  if (own.list?.version !== latest.version) {
    own.list = await readList(sql, latest.version);
    own.known = new Map();
  }
  const { version } = latest;
  const stamps = await sql<{ id: number; at: number }[]>`
    select game_id as id, extract(epoch from calculated_at)::float8 as at from fingerprints where version = ${version}`;
  const current = new Set(stamps.map(({ id }) => id));
  const gone = [...own.known.keys()].filter((id) => !current.has(id));
  const changed = stamps.filter(({ id, at }) => own.known.get(id)?.at !== at).map(({ id }) => id);
  if (own.feel && gone.length + changed.length === 0) return;
  for (const id of gone) own.known.delete(id);
  const rows = await sql<(Fingerprint & { at: number })[]>`
    select game_id as "gameId", traits, unknown, extract(epoch from calculated_at)::float8 as at
    from fingerprints where version = ${version} and game_id = any(${changed}::int[])`;
  for (const row of rows) own.known.set(row.gameId, row);
  const prints = new Fingerprints(own.list, [...own.known.values()]);
  own.feel = prints.size > 0 ? feelOf(prints) : null;
}

export function feelOf(prints: Fingerprints): Feel {
  const games = prints.aspects.map(() => 0);
  for (let row = 0; row < prints.size; row += 1) {
    for (let column = 0; column < games.length; column += 1) if ((prints.value(row, column) ?? 0) >= NOTICED) games[column]! += 1;
  }
  return { prints, likeness: new Likeness(prints), games };
}
