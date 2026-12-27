import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Database } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { askClaude, MODEL } from "../fingerprint/claude.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { SCALE, steps } from "./scale.ts";
import { parseAnswer, record, save } from "./answers.ts";

const BATCH = 20;
const KNOWN = 10;
const YEARS_APART = 3;
// A later package of the same game can still share. An explicit remake or remaster always wins.
const PACKAGE = "(^|[^a-z0-9])((game of the year|goty)( edition| version| bundle)?|(deluxe|gold|platinum|ultimate|complete|premium|collector['’]?s) (edition|version|bundle))$";

interface Game {
  igdb: number;
  name: string;
  year: number | null;
  maker: string | null;
}

export async function waiting(sql: Database) {
  return sql<Game[]>`
    with eligible as (
      select c.game_id,c.name,c.release_year as year,c.popularity,g.igdb_id as title,
        case when c.type_id in (${GAME_TYPE.remake}, ${GAME_TYPE.remaster})
          or (c.release_year - base.release_year >= ${YEARS_APART} and g.version_parent_igdb_id is null and c.name !~* ${PACKAGE})
        then g.igdb_id else coalesce(p.igdb_id,g.igdb_id) end as igdb
      from catalog c left join fingerprint_families f using(game_id)
      join games g on g.id=c.game_id
      left join games p on p.id=f.judged_game_id
      left join catalog base on base.game_id=f.judged_game_id
      where c.popularity>=${KNOWN} and 6=any(c.platform_ids)
        and not exists(select from computer_needs a where a.scale=${SCALE} and a.igdb_id=g.igdb_id)
    ), wanted as (
      select distinct on (igdb) * from eligible e
      where not exists(select from computer_needs a where a.scale=${SCALE} and a.igdb_id=e.igdb)
      -- A popular package must not replace the game in its own prompt.
      order by igdb,(title=igdb) desc,popularity desc,game_id
    )
    select w.igdb,w.name,w.year,(
      select coalesce(string_agg(t.name,' + ' order by t.id) filter(where gc.developer),
                      string_agg(t.name,' + ' order by t.id) filter(where gc.publisher))
      from game_companies gc join terms t on t.kind='company' and t.id=gc.company_id where gc.game_id=w.game_id
    ) as maker from wanted w order by w.popularity desc,w.igdb`;
}

export function prompt(games: Game[]) {
  return games.map(({ name, year, maker }, i) => [i, name, year ?? "?", maker ?? "?"].join(" | ").replace(/[\r\n]/g, " ")).join("\n");
}

interface Options {
  sql: Database;
  account: string;
  calls: number;
  limit?: number;
  signal: AbortSignal;
  log: (message: string) => void;
  stopAt?: number;
  maxTokens?: number;
  ask?: typeof askClaude;
}

/** One lock covers all workers. Every completed batch survives a stopped run. */
export async function writeNeeds({ sql, account, calls, limit, signal, log, stopAt, maxTokens, ask = askClaude }: Options) {
  return withLock(sql, LOCK.computer, "Computer writers are already running.", async () => {
    const queue = (await waiting(sql)).slice(0, limit);
    const expected = queue.length;
    const folder = await mkdtemp(join(tmpdir(), "goodplay-needs-"));
    const instructions = join(folder, "writer.md");
    let tokens = 0,
      added = 0,
      stopped = "";
    try {
      const text = await readFile(new URL("./writer.md", import.meta.url), "utf8");
      await writeFile(instructions, text + steps.map(([g, c], i) => `${i + 1} G ${g}. C ${c}.`).join("\n"));
      const work = async () => {
        while (!signal.aborted && !stopped && queue.length) {
          const batch = queue.splice(0, BATCH);
          const reply = await ask({ account, folder, signal, claude: "claude", effort: "low", instructions, prompt: prompt(batch) });
          if (reply.kind !== "answer") {
            stopped = reply.kind;
            return;
          }
          tokens += reply.usage.written;
          const week = reply.limits?.used.seven_day;
          if (
            reply.limits?.paidExtra ||
            (stopAt !== undefined && (week === undefined || week * 100 >= stopAt)) ||
            (maxTokens !== undefined && tokens >= maxTokens)
          )
            stopped = "budget";
          const byId = Map.groupBy(reply.text.trim().split("\n"), (line) => Number(line.trim().split(/\s+/)[0]));
          const rows = batch.flatMap((game, i) => {
            const lines = byId.get(i);
            const raw = lines?.length === 1 ? lines[0]!.trim() : "";
            return parseAnswer(raw) ? [record(game.igdb, raw, MODEL)] : [];
          });
          const stored = await save(sql, rows);
          added += stored;
          log(`${added} stored, ${tokens} output tokens, week ${week ?? "unknown"}, ${batch.length - rows.length} invalid`);
          if (!rows.length) stopped = "invalid batch";
        }
      };
      const workers = await Promise.allSettled(
        Array.from({ length: calls }, () =>
          work().catch((e: unknown) => {
            stopped = "failed";
            throw e;
          }),
        ),
      );
      for (const result of workers) if (result.status === "rejected") throw result.reason;
      if (stopped || signal.aborted) throw new Error(`Computer writer stopped: ${stopped || "interrupted"}`);
      if (added < expected) throw new Error("Missing or invalid answers. Repeat the command to ask only for what is missing.");
      return added;
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
}
