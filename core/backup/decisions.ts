import { type BackupKind, readLines, writeLines } from "../db/backup.ts";
import type { Database } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { decideMatch, isDecided, type PersonsDecision, readDecisions } from "../matching/matches.ts";
import type { Restored } from "./parts.ts";

export const DECISION_BACKUP: BackupKind = { kind: "goodplay-decisions", format: 1 };

/** What a person decided about an id of a source, with the game by its number at IGDB. */
interface DecisionLine extends Pick<PersonsDecision, "source" | "id" | "decision" | "reason"> {
  is: "decision";
  igdb: number;
  name: string;
  at: string;
}

export async function writeDecisions(sql: Database, path: string, now: Date): Promise<Record<string, number>> {
  const rows = (await readDecisions(sql)).map((row): DecisionLine => ({ is: "decision", ...row }));
  await writeLines(path, DECISION_BACKUP, (async function* () { yield* rows; })(), { now });
  return { decision: rows.length };
}

/** Repeats the decisions in the order in which they were made. One that a person has made here since then stays. */
export function restoreDecisions(sql: Database, path: string): Promise<Restored> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const restored: Restored = { added: 0, alreadyThere: 0, missing: 0 };
    for await (const { source, id, igdb, decision, reason, at } of readLines<DecisionLine>(path, DECISION_BACKUP)) {
      const [game] = await tx<{ id: number }[]>`select id from games where igdb_id = ${igdb}`;
      if (!game) restored.missing += 1;
      else if (await isDecided(tx, { source, id, gameId: game.id })) restored.alreadyThere += 1;
      else {
        await decideMatch(tx, { source, id, gameId: game.id, decision, reason, at: new Date(at) });
        restored.added += 1;
      }
    }
    return restored;
  }) as Promise<Restored>;
}
