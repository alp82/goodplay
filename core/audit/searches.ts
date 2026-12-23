import { normalizeName } from "../catalog/names.ts";
import { readCatalogQuery } from "../catalog/query.ts";
import { findGames } from "../catalog/search.ts";
import type { Database } from "../db/client.ts";
import type { Miss } from "./games.ts";
import type { Search } from "./lists.ts";

/** So many searches run at the same time. The server's two cores are shared with everybody else. */
const AT_ONCE = 3;

/** Which searches don't bring up their game, or too far down. */
export async function failingSearches(sql: Database, searches: Search[]): Promise<(Miss & { way: string })[]> {
  const waiting = [...searches.entries()];
  const missed: (Miss & { way: string; index: number })[] = [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [index, search] = next;
        const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ q: search.text })));
        const place = 1 + games.findIndex(
          (game) => normalizeName(game.name) === normalizeName(search.name) && game.releaseYear === search.year,
        );
        if (place >= 1 && place <= search.place) continue;
        const first = games[0] ? `${games[0].name} (${games[0].releaseYear ?? "?"}) comes first` : "nothing is found";
        missed.push({
          index, way: search.way, what: `"${search.text}" for ${search.name} (${search.year})`,
          why: place >= 1 ? `in place ${place}, ${first}` : first,
        });
      }
    }),
  );
  return missed.toSorted((a, b) => a.index - b.index).map(({ index: _, ...miss }) => miss);
}
