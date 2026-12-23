import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { sql } from "../database.server";
import type { Route } from "./+types/games-named";

const MOST_GAMES = 5;
const SHORTEST = 2;

/** The first games of a search, for the list below the field while somebody still types. */
export async function loader({ url }: Route.LoaderArgs) {
  const query = readCatalogQuery(new URLSearchParams({ q: url.searchParams.get("q") ?? "" }));
  if (query.text.length < SHORTEST) return { games: [], total: 0, more: false };
  const { games, total, hasMoreThanTotal } = await findGames(sql, query);
  return {
    games: games.slice(0, MOST_GAMES).map(({ id, name, slug, releaseYear, coverImageId, scoreState, combined, critics, players, criticVotes, playerVotes }) => ({
      id, name, slug, releaseYear, coverImageId, scoreState, combined, critics, players, criticVotes, playerVotes,
    })),
    total,
    more: hasMoreThanTotal,
  };
}
