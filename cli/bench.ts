import { getGame } from "../core/catalog/game.ts";
import { getStartPage } from "../core/catalog/overview.ts";
import { readCatalogQuery } from "../core/catalog/query.ts";
import { findGames } from "../core/catalog/search.ts";
import { databaseServer } from "../core/config.ts";
import { type Database, recreateDatabase, withDatabase } from "../core/db/client.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { generateCatalog, generateSteamTotals } from "../made-up/generate.ts";
import { log, readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["fill", "games", "name"]);
/** One for everybody on this computer, or one of your own beside it. */
const NAME = flags.name ? `goodplay_bench_${flags.name}` : "goodplay_bench";
const games = wholeNumber("games", flags.games) ?? 400_000;

const url =
  flags.fill === undefined ? withDatabase(databaseServer(), NAME) : await recreateDatabase(databaseServer(), NAME);

await run(async ({ sql }) => {
  if (flags.fill !== undefined) await fill(sql);
  await measure(sql);
}, { url, migrates: flags.fill !== undefined });

async function fill(sql: Database): Promise<void> {
  const start = performance.now();
  await generateCatalog(sql, games, log);
  log(`Stored ${games} generated games in ${seconds(start)} s`);
  await rebuildAll(sql, { log });
  log(`Added ${await generateSteamTotals(sql)} generated Steam totals`);
  const again = performance.now();
  await rebuildAll(sql, { log });
  log(`Second rebuild: ${seconds(again)} s`);
}

/** Every group is one kind of page view, with different inputs so that no single answer is cached. */
async function measure(sql: Database): Promise<void> {
  const [size] = await sql<{ games: number; listed: number; names: number; size: string }[]>`
    select (select count(*)::int from games) as games, (select count(*)::int from catalog) as listed,
      (select count(*)::int from search_names) as names, pg_size_pretty(pg_database_size(current_database())) as size`;
  if (!size?.listed) throw new Error("There is no generated catalog yet. Make one with: npm run bench -- --fill");
  console.log(`\n${size.games} games, ${size.listed} listed, ${size.names} names, ${size.size}\n`);

  const famous = await sql<{ id: number; name: string }[]>`
    select game_id as id, name from catalog order by popularity desc limit 400`;
  const others = await sql<{ id: number; name: string }[]>`
    select game_id as id, name from catalog where game_id % 997 = 3 order by game_id limit 400`;
  const sample = [...famous.filter((_, index) => index % 20 === 0), ...others.filter((_, index) => index % 20 === 0)];
  const search = (text: string) => `q=${encodeURIComponent(text)}`;

  const catalog = (searches: string[]) => searches.map((params) => () => findGames(sql, readCatalogQuery(new URLSearchParams(params))));
  const groups: Record<string, (() => Promise<unknown>)[]> = {
    "Start page": Array.from({ length: 20 }, () => () => getStartPage(sql)),
    "Game page": sample.map((game) => () => getGame(sql, game.id)),
    "Catalog, each order": catalog(["", "sort=best", "sort=newest", "sort=name"].flatMap((sort) => [sort, `${sort}&page=2`, `${sort}&page=20`])),
    "Catalog, last countable page": catalog(["page=416", "sort=best&page=416", "sort=newest&page=416", "sort=name&page=416"]),
    "Catalog, one filter": catalog(["genre=puzzle", "genre=moba", "genre=pinball&sort=best", "theme=horror", "theme=romance&sort=newest", "platform=game-boy", "platform=mac&sort=name", "from=1990&to=1992", "score=80", "score=85&sort=best"]),
    "Catalog, by company": catalog(["alone", "two-on-one-screen", "four-on-one-screen", "two-online", "four-online", "many-online"].flatMap((play) => [
      `play=${play}`, `play=${play}&sort=newest`, `play=${play}&perhaps=1`, `play=${play}&platform=game-boy&sort=best`,
    ])),
    "Catalog, by age": catalog(["age=3", "age=6&sort=best", "age=12&sort=newest", "age=3&genre=pinball", "age=16&play=two-online"]),
    "Catalog, several filters": catalog([
      "genre=puzzle&platform=game-boy", "genre=moba&platform=ios&sort=best", "genre=shooter&theme=horror&platform=linux&from=1995&to=1999",
      "genre=racing&score=75&sort=best", "theme=romance&platform=game-boy&from=2001&to=2001", "genre=pinball&theme=4x-explore-expand-exploit-and-exterminate&platform=xbox-series-x-s",
      "platform=game-boy&from=2020&sort=name", "genre=adventure&platform=pc-microsoft-windows&score=90&sort=newest",
    ]),
    "Search, full name": catalog(sample.map((game) => search(game.name))),
    "Search, first letters": catalog(sample.map((game) => search(game.name.slice(0, 4)))),
    "Search, words run together": catalog(sample.map((game) => search(game.name.replaceAll(" ", "")))),
    "Search, two typos": catalog(sample.map((game) => search(misspell(game.name)))),
    "Search, common words": catalog(["the", "star", "super", "dark quest", "the last", "2", "of the", "a", "world", "space wars"].map(search)),
    "Search with filters": catalog(sample.map((game) => `${search(game.name.split(" ")[0]!)}&platform=mac&from=1990&sort=best`)),
  };

  console.log("| Page or query | Runs | Median | 95% under | Slowest |\n|---|---:|---:|---:|---:|");
  for (const [name, tasks] of Object.entries(groups)) {
    const times: number[] = [];
    for (let round = 0; round < 2; round += 1) {
      for (const task of tasks) {
        const start = performance.now();
        await task();
        times.push(performance.now() - start);
      }
    }
    times.sort((a, b) => a - b);
    const at = (share: number) => times[Math.min(Math.floor(times.length * share), times.length - 1)]!;
    console.log(`| ${name} | ${times.length} | ${at(0.5).toFixed(0)} ms | ${at(0.95).toFixed(0)} ms | ${at(1).toFixed(0)} ms |`);
  }
}

/** Swaps two letters near the start and drops one near the end. */
function misspell(name: string): string {
  const letters = [...name];
  if (letters.length < 6) return name;
  [letters[2], letters[3]] = [letters[3]!, letters[2]!];
  letters.splice(-2, 1);
  return letters.join("");
}

function seconds(start: number): string {
  return ((performance.now() - start) / 1000).toFixed(0);
}
