import { Link, useNavigation } from "react-router";
import { getFilterOptions } from "../../core/catalog/overview.ts";
import { type CatalogQuery, catalogPath, COUNT_LIMIT, readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { EmptySpot } from "../components/empty-spot";
import { Filters, WithoutFilters } from "../components/filters";
import { Icon } from "../components/icons";
import { PickOne } from "../components/pick";
import { SizeRule } from "../components/size-rule";
import { biggestFirst, Wall } from "../components/wall";
import { sql } from "../database.server";
import type { Route } from "./+types/games";

export async function loader({ url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const [result, options] = await Promise.all([findGames(sql, query), getFilterOptions(sql)]);
  return { query, result, options };
}

export default function Games({ loaderData }: Route.ComponentProps) {
  const { query, result, options } = loaderData;
  const busy = useNavigation().state === "loading";
  // Popularity has no order that anyone could check, so there the wall may open with its biggest cover.
  const games = query.sort === "popular" ? biggestFirst(result.games) : result.games;
  return (
    <main id="content">
      <title>{query.text ? `${query.text} - Goodplay` : "All games - Goodplay"}</title>
      <div className="title-line">
        <h1>{query.text ? `Games for "${query.text}"` : "All games"}</h1>
        <p>
          <output>{countText(result)}</output>
        </p>
      </div>
      <Filters query={query} options={options}>
        <PickOne games={games} />
      </Filters>
      <section aria-label="Results" aria-busy={busy} className="results">
        {games.length > 0 ? (
          <>
            <SizeRule games={games} />
            <Wall games={games} first note={(game) => foundAs(game, query.text)} />
          </>
        ) : (
          <EmptySpot>
            <h2>Nobody here but a ghost</h2>
            <p>Take one of these away, or try another spelling.</p>
            <WithoutFilters query={query} options={options} />
            <p>
              <Link to="/games" className="button">
                Show all games
              </Link>
            </p>
          </EmptySpot>
        )}
        <Pages query={query} count={result.pageCount} />
      </section>
    </main>
  );
}

/** Another name that led to a game. It explains nothing when the game's own name has the words too. */
function foundAs({ name, matchedName }: { name: string; matchedName: string | null }, text: string): string | null {
  const own = name.toLowerCase();
  const obvious = text.toLowerCase().split(/\s+/).every((word) => own.includes(word));
  return matchedName && !obvious ? `Found as ${matchedName}` : null;
}

function countText({ games, total, hasMoreThanTotal }: Route.ComponentProps["loaderData"]["result"]): string {
  if (total === 0) return "No game matches. Try fewer filters or another spelling.";
  if (games.length === 0) return "There is nothing on this page.";
  if (hasMoreThanTotal) return `More than ${COUNT_LIMIT.toLocaleString("en")} games`;
  return `${total.toLocaleString("en")} ${total === 1 ? "game" : "games"}`;
}

function Pages({ query, count }: { query: CatalogQuery; count: number }) {
  if (count < 2) return null;
  const to = (page: number) => catalogPath({ ...query, page });
  return (
    <nav aria-label="Pages" className="pages">
      {query.page > 1 && (
        <Link to={to(Math.min(query.page - 1, count))} rel="prev" className="button quiet">
          <Icon name="previous" />
          Previous page
        </Link>
      )}
      <span>
        Page {query.page} of {count.toLocaleString("en")}
      </span>
      {query.page < count && (
        <Link to={to(query.page + 1)} rel="next" className="button">
          Next page
          <Icon name="next" />
        </Link>
      )}
    </nav>
  );
}
