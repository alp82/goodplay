import type { Transaction } from "../db/client.ts";
import { MOST_GAMES } from "../taste/verdicts.ts";

/**
 * "Want to play" was a verdict before there were states, and the version of
 * the site from then knows nothing else. So a game that somebody wants to play
 * and has no opinion about also stands in `account_verdicts`, as "want".
 * `changed_at` and `revision` of such a row are still those of the opinion, or
 * the beginning of time and 0 when there never was one.
 *
 * Migration 020 does the same for what the older version writes.
 */

/** Whoever writes into `account_verdicts` says this first, or it counts as the older version. It holds until the end of the transaction. */
export async function knowsStates(tx: Transaction, knows = true): Promise<void> {
  await tx`select set_config('goodplay.states', ${knows ? "known" : ""}, true)`;
}

/** Makes both tables say the same about "want to play" again, after either of them has changed. */
export async function markWants(tx: Transaction, account: string): Promise<void> {
  // Whoever has an opinion has played it. Only who says so after that wants to play it once more.
  await tx`
    update account_states s set state = null, changed_at = v.changed_at, revision = v.revision from account_verdicts v
    where s.account_id = ${account} and v.account_id = s.account_id and v.game_id = s.game_id and s.state = 'want' and v.verdict <> 'want' and v.changed_at > s.changed_at`;
  await tx`
    update account_verdicts v set verdict = null where account_id = ${account} and verdict = 'want'
      and not exists (select from account_states s where s.account_id = v.account_id and s.game_id = v.game_id and s.state = 'want')`;
  await tx`
    insert into account_verdicts as v (account_id, game_id, verdict, said_at, changed_at, revision)
    select account_id, game_id, 'want', said_at, 'epoch', 0 from account_states where account_id = ${account} and state = 'want'
    on conflict (account_id, game_id) do update set verdict = 'want', said_at = excluded.said_at
    where v.verdict is null or (v.verdict = 'want' and v.said_at <> excluded.said_at)`;
}

/** A list is as long as in a browser, and so is the list of words that were taken back. */
export async function keepNewest(tx: Transaction, account: string): Promise<void> {
  const { count } = await tx`
    delete from account_verdicts where account_id = ${account} and game_id in (
      select game_id from (select game_id, row_number() over (partition by verdict is null order by said_at desc, game_id desc) as place from account_verdicts where account_id = ${account}) p
      where place > ${MOST_GAMES})`;
  const gone = await tx`
    delete from account_states where account_id = ${account} and game_id in (
      select game_id from (select game_id, row_number() over (partition by state is null order by said_at desc, game_id desc) as place from account_states where account_id = ${account}) p
      where place > ${MOST_GAMES})`;
  if (count + gone.count === 0) return;
  // Without its mark "want to play" is as good as gone, and the other way around.
  await tx`delete from account_states s where account_id = ${account} and state = 'want' and not exists (select from account_verdicts v where v.account_id = s.account_id and v.game_id = s.game_id)`;
  await tx`delete from account_verdicts v where account_id = ${account} and verdict = 'want' and not exists (select from account_states s where s.account_id = v.account_id and s.game_id = v.game_id and s.state = 'want')`;
}
