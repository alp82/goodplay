import { readLines, writeLines } from "../db/backup.ts";
import type { Database } from "../db/client.ts";
import { record, save } from "./answers.ts";
import { SCALE } from "./scale.ts";

export const COMPUTER_BACKUP = { kind: "goodplay-computer", format: 1 };

interface Line {
  is: "need";
  igdb: number;
  model: string;
  scale: number;
  written: string;
  raw: string;
}

export async function writeComputerBackup(sql: Database, path: string, now: Date) {
  const rows = await sql`select igdb_id as igdb,model,scale,written_at as written,raw from computer_needs order by scale,igdb_id`;
  await writeLines(
    path,
    COMPUTER_BACKUP,
    (async function* () {
      for (const row of rows) yield { is: "need", ...row };
    })(),
    { now, mode: 0o600 },
  );
  return { need: rows.length };
}

/** IGDB numbers survive a fresh import. Keep answers even for games that have left the catalog. */
export async function restoreComputer(sql: Database, path: string) {
  const rows: ReturnType<typeof record>[] = [];
  for await (const line of readLines<Line>(path, COMPUTER_BACKUP)) {
    if (line.is !== "need" || line.scale !== SCALE || typeof line.model !== "string" || typeof line.written !== "string" || typeof line.raw !== "string")
      throw new Error("Unrecognised computer backup row");
    rows.push(record(line.igdb, line.raw, line.model, new Date(line.written)));
  }
  return sql.begin(async (tx) => {
    let added = 0;
    // Stay below Postgres' limit on parameters in one statement.
    for (let i = 0; i < rows.length; i += 1000) added += await save(tx, rows.slice(i, i + 1000));
    return { added, alreadyThere: rows.length - added, missing: 0 };
  });
}
