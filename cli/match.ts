import { refreshCatalogScores } from "../core/catalog/rebuild.ts";
import { LOCK } from "../core/db/locks.ts";
import { decideSteamMatch } from "../core/matching/rebuild.ts";
import { decideWikidataMatch } from "../core/wikidata/rebuild.ts";
import { rescoreGames } from "../core/scoring/rebuild.ts";
import { run } from "./run.ts";

const [action, id, game, ...words] = process.argv.slice(2);
const usage = `Use:
  npm run match -- list                             Steam ids that wait for a decision
  npm run match -- list wikidata                    Wikidata items that wait for a decision
  npm run match -- verify <id> <game id> <reason>   This Steam app or Wikidata item is this game
  npm run match -- reject <id> <game id> <reason>   It is not this game
The id is a Steam app such as 620 or a Wikidata item such as Q279446.
The game id is the number in the address of the game's page.`;
const isItem = /^Q[1-9]\d*$/.test(id ?? "");
const canDecide = (action === "verify" || action === "reject") && (isItem || /^\d+$/.test(id ?? "")) && /^\d+$/.test(game ?? "") && words.length > 0;

if (!canDecide && !(action === "list" && (id === undefined || id === "wikidata"))) {
  console.error(usage);
  process.exit(2);
}

await run(async ({ sql, log }) => {
  if (action === "list") {
    const source = id ?? "steam";
    const waiting = await sql<{ id: string; game: number; name: string; reason: string }[]>`
      select e.external_id as id, g.id as game, g.name, e.reason from external_ids e
      join games g on g.id = e.game_id
      where e.source = ${source} and e.decision = 'candidate'
      order by g.hypes desc, e.external_id limit 100`;
    for (const row of waiting) log(`${source === "steam" ? "app " : ""}${row.id} | game ${row.game} ${row.name} | ${row.reason}`);
    log(`${waiting.length} shown.`);
    return;
  }
  const gameId = Number(game);
  const at = new Date();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const decision = action === "verify" ? "verified" : "rejected";
    if (isItem) return decideWikidataMatch(tx, { item: id!, gameId, decision, reason: words.join(" "), at });
    const affected = await decideSteamMatch(tx, {
      appId: id!,
      gameId,
      decision,
      reason: words.join(" "),
      at,
    });
    await rescoreGames(tx, affected, at);
    await refreshCatalogScores(tx, affected);
  });
  log(
    isItem
      ? "Saved. The next `npm run rebuild` brings its names to the search."
      : "Saved. The next `npm run steam` fetches totals for a newly verified app.",
  );
});
