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
  // Upkeep backs up the old catalog before migration 028 creates this table.
  const [{ present }] = await sql<[{ present: boolean }]>`select to_regclass('public.hidden_videos') is not null as present`;
  const hidden = present ? await sql<{ video_id: string }[]>`select video_id from hidden_videos order by video_id` : [];
  await writeLines(path, DECISION_BACKUP, (async function* () {
    yield* rows;
    for (const { video_id } of hidden) yield { is: "hidden-video", id: video_id };
  })(), { now });
  return { decision: rows.length, ...(hidden.length ? { "hidden-video": hidden.length } : {}) };
}

/** Repeats the decisions in the order in which they were made. One that a person has made here since then stays. */
export function restoreDecisions(sql: Database, path: string): Promise<Restored> {
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const restored: Restored = { added: 0, alreadyThere: 0, missing: 0 };
    for await (const line of readLines<DecisionLine | { is: "hidden-video"; id: string }>(path, DECISION_BACKUP)) {
      if (line.is === "hidden-video") {
        const rows = await tx`insert into hidden_videos(video_id) values(${line.id}) on conflict do nothing`;
        if (rows.count) restored.added++;
        else restored.alreadyThere++;
        continue;
      }
      const { source, id, igdb, decision, reason, at } = line;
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
