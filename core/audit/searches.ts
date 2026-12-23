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
  // A game goes by several names, and the list may know another one than IGDB does.
  const named = await sql<{ normalized: string; id: number; year: number | null }[]>`
    select s.normalized, s.game_id as id, c.release_year as year from search_names s join catalog c using (game_id)
    where s.kind <> 'folded' and s.normalized = any(${searches.map(({ name }) => normalizeName(name))}::text[])`;
  const byName = Map.groupBy(named, (row) => row.normalized);
  const waiting = [...searches.entries()];
  const missed: (Miss & { way: string; index: number })[] = [];
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let next = waiting.shift(); next; next = waiting.shift()) {
        const [index, search] = next;
        const { games } = await findGames(sql, readCatalogQuery(new URLSearchParams({ q: search.text })));
        const right = (byName.get(normalizeName(search.name)) ?? []).filter(({ year }) => year === search.year).map(({ id }) => id);
        const place = 1 + games.findIndex(({ id }) => right.includes(id));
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
