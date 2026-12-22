import type { Database, Queryable, Transaction } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { checkDefinition, type TraitList } from "./definition.ts";
import { fillQueue, rebuildFamilies } from "./games.ts";

/**
 * One writer after the other, so that no two get the same game. A program that
 * freezes in the middle loses its turn instead of stopping all the others.
 */
export function takeTurn<T>(sql: Database, work: (tx: Transaction) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`set local lock_timeout = '2min'`;
    await tx`set local idle_in_transaction_session_timeout = '30s'`;
    await tx`select pg_advisory_xact_lock(${LOCK.fingerprints})`;
    return work(tx);
  }) as Promise<T>;
}

/** The list of a version, or the one that was started last. */
export async function readList(sql: Queryable, version?: string): Promise<TraitList> {
  const [row] = await sql<{ version: string; definition: unknown }[]>`
    select version, definition from fingerprint_lists
    ${version === undefined ? sql`` : sql`where version = ${version}`}
    order by started_at desc, version limit 1`;
  if (!row) {
    throw new Error(
      version === undefined ? "No list of traits is in place yet. Put one in with: npm run fingerprint -- start <definition.json>" : `There is no list with version ${version}.`,
    );
  }
  const { list, problems } = checkDefinition(row.definition);
  if (!list) throw new Error(`The stored list ${row.version} can't be read:\n${problems.join("\n")}`);
  return list;
}

export interface Started {
  version: string;
  queued: number;
  notes: string[];
}

/**
 * Puts a list in place and lines up the games for it. From then on writers get
 * work for this version. Starting it again with other numbers goes on with the
 * answers that are there.
 */
export async function startList(
  sql: Database,
  definition: unknown,
  options: { games: number; twice?: number; now?: Date },
): Promise<Started> {
  const { list, problems, notes } = checkDefinition(definition);
  if (!list) throw new Error(`The list has mistakes, and nothing was changed:\n${problems.map((problem) => `- ${problem}`).join("\n")}`);
  const now = options.now ?? new Date();
  return takeTurn(sql, async (tx) => {
    await storeList(tx, list.version, definition, now);
    await rebuildFamilies(tx, now);
    const queued = await fillQueue(tx, { version: list.version, games: options.games, twice: options.twice ?? 0, now });
    return { version: list.version, queued, notes };
  });
}

/** A list may change as long as nobody has worked with it. After that a change needs a new version. */
export async function storeList(tx: Transaction, version: string, definition: unknown, startedAt: Date): Promise<void> {
  const [changed] = await tx<{ used: boolean }[]>`
    select exists (select from fingerprint_answers where version = ${version})
      or exists (select from fingerprint_handouts where version = ${version}) as used
    from fingerprint_lists where version = ${version} and definition <> ${tx.json(definition as never)}`;
  if (changed?.used) throw new Error(`Version ${version} is already in use with another content. Give the changed list a new version.`);
  await tx`
    insert into fingerprint_lists (version, definition, started_at)
    values (${version}, ${tx.json(definition as never)}, ${startedAt})
    on conflict (version) do update set definition = excluded.definition, started_at = excluded.started_at`;
}
