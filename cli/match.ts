import { refreshCatalogScores } from "../core/catalog/rebuild.ts";
import type { Database } from "../core/db/client.ts";
import { LOCK } from "../core/db/locks.ts";
import { decideSteamMatch } from "../core/matching/rebuild.ts";
import { decideWikidataMatch } from "../core/wikidata/rebuild.ts";
import { rescoreGames } from "../core/scoring/rebuild.ts";
import type { MatchedSource } from "../core/sources.ts";
import { run } from "./run.ts";

const [action, id = "", game = "", ...words] = process.argv.slice(2);
/** What waits for a person, by source. */
const WAITING: Record<MatchedSource, string> = { steam: "Steam ids", wikidata: "Wikidata items" };
const usage = `Use:
${Object.entries(WAITING).map(([source, what]) => `  npm run match -- list ${source.padEnd(28)}${what} that wait for a decision`).join("\n")}
  npm run match -- verify <id> <game id> <reason>   This Steam app or Wikidata item is this game
  npm run match -- reject <id> <game id> <reason>   It is not this game
The id is a Steam app such as 620 or a Wikidata item such as Q279446.
The game id is the number in the address of the game's page.`;
const isItem = /^Q[1-9]\d*$/.test(id);
const canDecide = (action === "verify" || action === "reject") && (isItem || /^\d+$/.test(id)) && /^\d+$/.test(game) && words.length > 0;

if (!canDecide && !(action === "list" && (id === "" || Object.hasOwn(WAITING, id)))) {
  console.error(usage);
  process.exit(2);
}

await run(async ({ sql, log }) => {
  if (action === "list") {
    const source = id || "steam";
    const waiting = await sql<{ id: string; game: number; name: string; reason: string; all: number }[]>`
      select e.external_id as id, g.id as game, g.name, e.reason, count(*) over ()::int as all from external_ids e
      join games g on g.id = e.game_id
      where e.source = ${source} and e.decision = 'candidate'
      order by g.hypes desc, e.external_id limit 100`;
    for (const row of waiting) log(`${source === "steam" ? "app " : ""}${row.id} | game ${row.game} ${row.name} | ${row.reason}`);
    log(`${waiting.length} of ${(waiting[0]?.all ?? 0).toLocaleString("en")} shown.`);
    return;
  }
  const gameId = Number(game);
  const chosen = await readGame(sql, gameId);
  if (isItem && !(await isKnownItem(sql, id))) throw new Error(`We haven't read ${id} from Wikidata. New items come with \`npm run wikidata\`.`);
  const at = new Date();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const decision = action === "verify" ? "verified" : "rejected";
    if (isItem) return decideWikidataMatch(tx, { item: id, gameId, decision, reason: words.join(" "), at });
    const affected = await decideSteamMatch(tx, {
      appId: id,
      gameId,
      decision,
      reason: words.join(" "),
      at,
    });
    await refreshCatalogScores(tx, await rescoreGames(tx, affected, at));
  });
  if (chosen.main) log(`${chosen.name} is part of game ${chosen.mainId} ${chosen.main}, so this counts there.`);
  log(
    isItem
      ? "Saved. The next `npm run rebuild` brings its names to the search."
      : "Saved. The next `npm run steam` fetches totals for a newly verified app.",
  );
});

async function readGame(sql: Database, gameId: number): Promise<{ name: string; main: string | null; mainId: number | null }> {
  const [found] = await sql<{ name: string; main: string | null; mainId: number | null }[]>`
    select g.name, m.name as main, m.id as "mainId" from games g
    left join foldings f on f.game_id = g.id left join games m on m.id = f.main_game_id
    where g.id = ${gameId} and g.removed_at is null`;
  if (!found) throw new Error(`There is no game ${gameId}. The number is in the address of the game's page.`);
  return found;
}

async function isKnownItem(sql: Database, item: string): Promise<boolean> {
  return (await sql`select from wikidata_items where item = ${item} and removed_at is null`).length > 0;
}
