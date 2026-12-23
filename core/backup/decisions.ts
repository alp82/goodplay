import { type BackupKind, readLines, writeLines } from "../db/backup.ts";
import type { Database, Transaction } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { decideSteamMatch } from "../matching/rebuild.ts";
import { type MatchedSource, matchedSources } from "../sources.ts";
import { decideWikidataMatch } from "../wikidata/rebuild.ts";
import type { Restored } from "./parts.ts";

export const DECISION_BACKUP: BackupKind = { kind: "goodplay-decisions", format: 1 };

/** What a person decided about an id of a source, with the game by its number at IGDB. */
interface DecisionLine {
  is: "decision";
  source: MatchedSource;
  id: string;
  igdb: number;
  name: string;
  decision: "verified" | "rejected";
  reason: string;
  at: string;
}

type Decided = Pick<DecisionLine, "decision" | "reason"> & { gameId: number; at: Date };
const DECIDE: Record<MatchedSource, (tx: Transaction, id: string, decided: Decided) => Promise<unknown>> = {
  steam: (tx, appId, decided) => decideSteamMatch(tx, { appId, ...decided }),
  wikidata: (tx, item, decided) => decideWikidataMatch(tx, { item, ...decided }),
};

export async function writeDecisions(sql: Database, path: string, now: Date): Promise<Record<string, number>> {
  // While a game is gone from IGDB, the "verified" of a person waits as "candidate".
  const rows = await sql<DecisionLine[]>`
    select 'decision' as is, e.source, e.external_id as id, g.igdb_id as igdb, g.name,
      case e.decision when 'candidate' then 'verified' else e.decision end as decision,
      coalesce(e.reason, '') as reason, to_json(e.decided_at)#>>'{}' as at
    from external_ids e join games g on g.id = e.game_id
    where e.decided_by = 'person' and e.source = any(${matchedSources}::text[]) order by e.decided_at, e.id`;
  await writeLines(path, DECISION_BACKUP, (async function* () { yield* rows; })(), { now });
  return { decision: rows.length };
}

/** Repeats the decisions in the order in which they were made. One that a person has made here since then stays. */
export function restoreDecisions(sql: Database, path: string): Promise<Restored> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const restored: Restored = { added: 0, alreadyThere: 0, missing: 0 };
    for await (const { source, id, igdb, decision, reason, at } of readLines<DecisionLine>(path, DECISION_BACKUP)) {
      const [game] = await tx<{ id: number; decided: boolean }[]>`
        select g.id, exists (
          select from external_ids where game_id = g.id and source = ${source} and external_id = ${id} and decided_by = 'person') as decided
        from games g where g.igdb_id = ${igdb}`;
      if (!game) restored.missing += 1;
      else if (game.decided) restored.alreadyThere += 1;
      else {
        await DECIDE[source](tx, id, { gameId: game.id, decision, reason, at: new Date(at) });
        restored.added += 1;
      }
    }
    return restored;
  }) as Promise<Restored>;
}
