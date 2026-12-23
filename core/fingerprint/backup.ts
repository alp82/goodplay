import { type BackupKind, readLines, writeLines } from "../db/backup.ts";
import type { Database, Transaction } from "../db/client.ts";
import type { Knows, LeftOut, TraitValue } from "./answer.ts";
import { rebuildFamilies } from "./games.ts";
import { readList, takeTurn } from "./lists.ts";
import { settleGames } from "./settle.ts";

const KIND: BackupKind = { kind: "goodplay-fingerprints", format: 1 };
const BATCH = 500;

/** Games are written with their number at IGDB, because ours change when a catalog is built from nothing. */
type Line =
  | { is: "list"; version: string; started: string; definition: unknown }
  | { is: "queue"; version: string; igdb: number; position: number; wanted: number }
  | AnswerLine;

interface AnswerLine {
  is: "answer";
  version: string;
  igdb: number;
  name: string;
  writer: string;
  knows: Knows;
  traits: Record<string, TraitValue>;
  unknown: string[];
  left_out: LeftOut;
  given: string | null;
  written: string;
}

export interface BackupCounts {
  lists: number;
  answers: number;
}

/** Writes all lists, queues and answers to one file, as they were at one moment. */
export async function writeBackup(sql: Database, path: string, now = new Date()): Promise<BackupCounts> {
  const counts = { lists: 0, answers: 0 };
  await sql.begin("isolation level repeatable read read only", async (tx) => {
    const lines = async function* () {
      for await (const line of linesOf(tx)) {
        if (line.is === "list") counts.lists += 1;
        if (line.is === "answer") counts.answers += 1;
        yield line;
      }
    };
    await writeLines(path, KIND, lines(), { now });
  });
  return counts;
}

async function* linesOf(tx: Transaction): AsyncGenerator<Line> {
  for (const list of await tx<{ version: string; definition: unknown; started_at: Date }[]>`select * from fingerprint_lists order by started_at`) {
    yield { is: "list", version: list.version, started: list.started_at.toISOString(), definition: list.definition };
  }
  const queue = tx<Extract<Line, { is: "queue" }>[]>`
    select 'queue' as is, q.version, g.igdb_id as igdb, q.position, q.answers_wanted as wanted
    from fingerprint_queue q join games g on g.id = q.game_id order by q.version, q.position`.cursor(BATCH);
  for await (const rows of queue) yield* rows;
  const answers = tx<(Omit<AnswerLine, "given" | "written"> & { given: Date | null; written: Date })[]>`
    select 'answer' as is, a.version, g.igdb_id as igdb, g.name, a.writer, a.knows, a.traits, a.unknown, a.left_out,
      h.given_at as given, a.written_at as written
    from fingerprint_answers a join games g on g.id = a.game_id
    left join fingerprint_handouts h on h.version = a.version and h.writer = a.writer and h.game_id = a.game_id
    order by a.id`.cursor(BATCH);
  for await (const rows of answers) {
    yield* rows.map((row) => ({ ...row, given: row.given?.toISOString() ?? null, written: row.written.toISOString() }));
  }
}

export interface Restored {
  lists: number;
  answers: number;
  /** Answers that were in the database already. Those stay as they are. */
  alreadyThere: number;
  /** Judged games that this catalog doesn't know. */
  missing: string[];
}

/**
 * Puts a backup into a database with a catalog. It only adds: what is there
 * stays. Either all of it goes in or, with a damaged file, nothing.
 */
export function restoreBackup(sql: Database, path: string, now = new Date()): Promise<Restored> {
  return takeTurn(sql, async (tx) => {
    const restored: Restored = { lists: 0, answers: 0, alreadyThere: 0, missing: [] };
    const versions = new Set<string>();
    let answers: AnswerLine[] = [];
    let queue: Extract<Line, { is: "queue" }>[] = [];
    const flush = async () => {
      await restoreQueue(tx, queue);
      await restoreAnswers(tx, answers, restored);
      [queue, answers] = [[], []];
    };
    for await (const line of readLines<Line>(path, KIND)) {
      if (line.is === "list") {
        versions.add(line.version);
        restored.lists += await restoreList(tx, line);
      } else if (line.is === "queue") queue.push(line);
      else if (line.is === "answer") answers.push(line);
      if (queue.length + answers.length >= BATCH) await flush();
    }
    await flush();
    await rebuildFamilies(tx, now);
    for (const version of versions) await settleGames(tx, await readList(tx, version), "all");
    return restored;
  });
}

async function restoreList(tx: Transaction, line: Extract<Line, { is: "list" }>): Promise<number> {
  const definition = tx.json(line.definition as never);
  const [existing] = await tx<{ same: boolean }[]>`
    select definition = ${definition} as same from fingerprint_lists where version = ${line.version}`;
  if (existing && !existing.same) throw new Error(`Version ${line.version} has another content in this database, so its answers don't fit. Nothing was changed.`);
  const { count } = await tx`
    insert into fingerprint_lists (version, definition, started_at) values (${line.version}, ${definition}, ${line.started})
    on conflict (version) do nothing`;
  return count;
}

async function restoreQueue(tx: Transaction, rows: Extract<Line, { is: "queue" }>[]): Promise<void> {
  if (rows.length === 0) return;
  await tx`
    insert into fingerprint_queue (version, game_id, position, answers_wanted)
    select r.version, g.id, r.position, r.wanted
    from jsonb_to_recordset(${tx.json(rows as never)}) as r(version text, igdb int, position int, wanted smallint)
    join games g on g.igdb_id = r.igdb
    on conflict (version, game_id) do nothing`;
}

async function restoreAnswers(tx: Transaction, rows: AnswerLine[], restored: Restored): Promise<void> {
  if (rows.length === 0) return;
  const known = await tx<{ igdb_id: number }[]>`select igdb_id from games where igdb_id = any(${rows.map((row) => row.igdb)}::int[])`;
  const ids = new Set(known.map((game) => game.igdb_id));
  const fitting = rows.filter((row) => ids.has(row.igdb)).map((row, place) => ({ ...row, place }));
  restored.missing.push(...rows.filter((row) => !ids.has(row.igdb)).map((row) => `${row.name} (IGDB ${row.igdb}), judged by ${row.writer}`));
  const source = tx`
    from jsonb_to_recordset(${tx.json(fitting as never)}) as r(
      place int, version text, igdb int, writer text, knows text, traits jsonb, unknown text[], left_out jsonb, given timestamptz, written timestamptz)
    join games g on g.igdb_id = r.igdb`;
  const { count } = await tx`
    insert into fingerprint_answers (version, game_id, writer, knows, traits, unknown, left_out, written_at)
    select r.version, g.id, r.writer, r.knows, r.traits, r.unknown, r.left_out, r.written ${source} order by r.place
    on conflict (version, game_id, writer) do nothing`;
  // Without these, handing the same file in again would look like a mix-up.
  await tx`
    insert into fingerprint_handouts (version, writer, game_id, given_at, due_at)
    select r.version, r.writer, g.id, coalesce(r.given, r.written), r.written ${source}
    on conflict (version, writer, game_id) do nothing`;
  restored.answers += count;
  restored.alreadyThere += fitting.length - count;
}
