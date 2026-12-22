import { refreshCatalogScores } from "../core/catalog/rebuild.ts";
import { LOCK } from "../core/db/locks.ts";
import { decideSteamMatch } from "../core/matching/rebuild.ts";
import { rescoreGames } from "../core/scoring/rebuild.ts";
import { run } from "./run.ts";

const [action, appId, game, ...words] = process.argv.slice(2);
const usage = `Use:
  npm run match -- list                                 Steam ids that wait for a decision
  npm run match -- verify <app id> <game id> <reason>   This app is this game
  npm run match -- reject <app id> <game id> <reason>   This app is not this game
The game id is the number in the address of the game's page.`;

if (action !== "list" && !((action === "verify" || action === "reject") && /^\d+$/.test(appId ?? "") && /^\d+$/.test(game ?? "") && words.length > 0)) {
  console.error(usage);
  process.exit(2);
}

await run(async ({ sql, log }) => {
  if (action === "list") {
    const waiting = await sql<{ app: string; game: number; name: string; reason: string }[]>`
      select e.external_id as app, g.id as game, g.name, e.reason from external_ids e
      join games g on g.id = e.game_id
      where e.source = 'steam' and e.decision = 'candidate'
      order by g.hypes desc, e.external_id limit 100`;
    for (const row of waiting) log(`app ${row.app} | game ${row.game} ${row.name} | ${row.reason}`);
    log(`${waiting.length} shown.`);
    return;
  }
  const gameId = Number(game);
  const at = new Date();
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.calculation})`;
    const affected = await decideSteamMatch(tx, {
      appId: appId!,
      gameId,
      decision: action === "verify" ? "verified" : "rejected",
      reason: words.join(" "),
      at,
    });
    await rescoreGames(tx, affected, at);
    await refreshCatalogScores(tx, affected);
  });
  log("Saved. The next `npm run steam` fetches totals for a newly verified app.");
});
