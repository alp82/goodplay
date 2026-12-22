import type { Database, Queryable, Transaction } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { checkDefinition, type TraitList } from "./definition.ts";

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
