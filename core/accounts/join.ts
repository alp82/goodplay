import { joinSteam } from "./imported.ts";
import type { Database, Transaction } from "../db/client.ts";
import { isStandIn } from "./auth.ts";
import { keepNewest, knowsStates, markWants } from "./marks.ts";

/**
 * Two accounts of one person become one, after they have proved in one visit
 * that both are theirs. It happens when somebody came with Google first and
 * with Steam later: Steam gives no address, so nothing told us who they are.
 *
 * Gives the account that stays, or null when they can't be joined: two
 * addresses would mean that one stops working, and so would two Steam accounts.
 */
export async function joinAccounts(sql: Database, one: string, other: string): Promise<string | null> {
  return sql.begin(async (tx) => {
    const both = await tx<{ id: string; email: string; joined: string[]; ways: string[] }[]>`
      select id, email, joined, coalesce((select array_agg(way) from account_ways w where w.account_id = a.id), '{}') as ways
      from accounts a where id in (${one}, ${other}) order by created_at, id for update`;
    const [into, from] = both.toSorted((a, b) => Number(isStandIn(a.email)) - Number(isStandIn(b.email)));
    if (!into || !from || !isStandIn(from.email) || from.ways.some((way) => into.ways.includes(way))) return null;
    await tx`delete from account_grants where account_id in (${into.id}, ${from.id})`;
    // A word that is being taken in right now has to be there before the lists are joined.
    await tx`select from account_lists where account_id in (${into.id}, ${from.id}) order by account_id for update`;
    await joinLists(tx, from.id, into.id);
    await tx`update account_ways set account_id = ${into.id}, updated_at = now() where account_id = ${from.id}`;
    await tx`update accounts set joined = joined || ${[from.id, ...from.joined]}::text[] where id = ${into.id}`;
    await tx`delete from accounts where id = ${from.id}`;
    return into.id;
  });
}

/** Of two opinions about one game the newer one counts, as everywhere, and so does the newer one of two states. */
async function joinLists(tx: Transaction, from: string, into: string): Promise<void> {
  await knowsStates(tx);
  await tx`insert into account_lists (account_id) values (${into}) on conflict do nothing`;
  const [{ revision }] = await tx<[{ revision: number }]>`update account_lists set revision = revision + 1 where account_id = ${into} returning revision`;
  await joinSteam(tx, into, from);
  await tx`update account_collections set account_id = ${into}, revision = revision + 1 where account_id = ${from}`;
  await tx`
    insert into account_verdicts as mine (account_id, game_id, verdict, said_at, changed_at, revision)
    select ${into}, game_id, verdict, said_at, changed_at, case when revision > 0 then ${revision}::int else 0 end from account_verdicts where account_id = ${from}
    on conflict (account_id, game_id) do update set
      verdict = excluded.verdict, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision
    where excluded.changed_at > mine.changed_at`;
  await tx`
    insert into account_states as mine (account_id, game_id, state, said_at, changed_at, revision)
    select ${into}, game_id, state, said_at, changed_at, ${revision} from account_states where account_id = ${from}
    on conflict (account_id, game_id) do update set
      state = excluded.state, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision
    where excluded.changed_at > mine.changed_at`;
  await markWants(tx, into);
  await keepNewest(tx, into);
  await tx`
    insert into account_leanings as mine (account_id, trait, leaning, changed_at, revision)
    select ${into}, trait, leaning, changed_at, ${revision} from account_leanings where account_id = ${from}
    on conflict (account_id, trait) do update set
      leaning = excluded.leaning, changed_at = excluded.changed_at, revision = excluded.revision
    where excluded.changed_at > mine.changed_at`;
}
