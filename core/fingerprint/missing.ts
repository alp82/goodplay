import type { Database, Queryable } from "../db/client.ts";
import { lineUp } from "./games.ts";
import { readList, takeTurn } from "./lists.ts";

export type Why = "new" | "old list" | "judged too early";

export interface MissingFingerprint {
  id: number;
  name: string;
  /** Its place among all games that can be judged. The best known one is at 1. */
  position: number;
  /**
   * "new" has no answer at all, "old list" only answers to an earlier list, and
   * "judged too early" only answers from before the game came out.
   */
  why: Why;
  /** Answers to this list, which are all too early. */
  given: number;
  /** It is in the queue already, and the writers get to it. */
  linedUp: boolean;
}

/**
 * The best known games that lack a fingerprint or have an outdated one, the best
 * known first. It looks at as many games as were lined up for the list. A game
 * that its writers barely knew is not among them, because asking the same
 * writers again brings nothing.
 */
export async function missingFingerprints(
  sql: Queryable,
  options: { version?: string; games?: number; now?: Date } = {},
): Promise<{ version: string; among: number; missing: MissingFingerprint[] }> {
  const now = options.now ?? new Date();
  const { version } = await readList(sql, options.version);
  const [queue] = await sql<[{ games: number }]>`select count(*)::int as games from fingerprint_queue where version = ${version}`;
  const among = options.games ?? queue.games;
  const missing = await sql<MissingFingerprint[]>`
    select l.game_id as id, c.name, l.position, a.given,
      case when a.given > 0 then 'judged too early' when a.earlier > 0 then 'old list' else 'new' end as why,
      coalesce(q.answers_wanted > a.given, false) as "linedUp"
    from (${lineUp(sql, now)}) l
    join catalog c on c.game_id = l.game_id
    cross join lateral (
      select count(*) filter (where version = ${version})::int as given, count(*)::int as earlier,
        max(written_at) filter (where version = ${version}) as last
      from fingerprint_answers where game_id = l.game_id
    ) a
    left join fingerprint_queue q on q.version = ${version} and q.game_id = l.game_id
    where l.position <= ${among}
      and (a.given = 0 or (a.given < 3 and c.release_precision = 'day' and a.last < c.release_date))
    order by l.position`;
  return { version, among, missing };
}

/**
 * Puts games into the queue of the list, at the place where they would stand
 * today. Writers take them the next time they run. A game that was judged too
 * early gets one more answer.
 */
export async function lineUpMissing(sql: Database, version: string, games: MissingFingerprint[]): Promise<void> {
  const rows = games.map(({ id, position, given }) => ({ id, position, wanted: given + 1 }));
  await takeTurn(sql, async (tx) => {
    await tx`
      insert into fingerprint_queue (version, game_id, position, answers_wanted)
      select ${version}, id, position, wanted from jsonb_to_recordset(${tx.json(rows)}) as r(id int, position int, wanted smallint)
      on conflict (version, game_id) do update set answers_wanted = greatest(fingerprint_queue.answers_wanted, excluded.answers_wanted)`;
  });
}
