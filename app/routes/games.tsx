import { Link, type ShouldRevalidateFunctionArgs, useNavigation } from "react-router";
import { getFilterOptions } from "../../core/catalog/overview.ts";
import { type CatalogQuery, catalogPath, COUNT_LIMIT, readCatalogQuery, withSide } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { EmptySpot } from "../components/empty-spot";
import { chosenFilters, Filters, WithoutFilters } from "../components/filters";
import { Icon } from "../components/icons";
import { PickOne } from "../components/pick";
import { useSide } from "../components/side";
import { SizeRule } from "../components/size-rule";
import { Wall } from "../components/wall";
import { biggestFirst } from "../wall/cover-size.ts";
import { sql } from "../database.server";
import type { Route } from "./+types/games";

export async function loader({ url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const [result, options] = await Promise.all([findGames(sql, query), getFilterOptions(sql)]);
  return { query, result, options };
}

/** Another side needs other games only where scores choose or sort them. Otherwise the wall changes without asking the server. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const before = readCatalogQuery(currentUrl.searchParams);
  const next = readCatalogQuery(nextUrl.searchParams);
  const sameGames = catalogPath({ ...before, side: "both" }) === catalogPath({ ...next, side: "both" });
  const byScore = next.sort === "best" || next.score !== null;
  return before.side !== next.side && sameGames && !byScore ? false : defaultShouldRevalidate;
}

export default function Games({ loaderData }: Route.ComponentProps) {
  const { result, options } = loaderData;
  const side = useSide();
  const query = { ...loaderData.query, side };
  const busy = useNavigation().state === "loading";
  // Popularity has no order that anyone could check, so there the wall may open with its biggest cover.
  const games = query.sort === "popular" ? biggestFirst(result.games, side) : result.games;
  const title = titleOf(query, chosenFilters(query, options).map(({ label }) => label));
  return (
    <main id="content">
      <title>{`${title} - Goodplay`}</title>
      <div className="title-line">
        <h1>{title}</h1>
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
            <Wall games={games} inOrder={query.sort !== "popular"} first note={(game) => foundAs(game, query.text)} />
          </>
        ) : (
          <EmptySpot>
            <h2>Nobody here but a ghost</h2>
            <p>Take one of these away, or try another spelling.</p>
            <WithoutFilters query={query} options={options} />
            <p>
              <Link to={withSide("/games", side)} className="button">
                Show all games
              </Link>
            </p>
          </EmptySpot>
        )}
        <Pages query={query} count={result.pageCount} more={result.hasMoreThanTotal} />
      </section>
    </main>
  );
}

const ALL_BY: Record<CatalogQuery["sort"], string> = {
  popular: "All games",
  relevance: "All games",
  best: "The highest scores",
  newest: "The newest games",
  name: "All games from A to Z",
};

/** What someone is looking at, in the words of their own choices. */
function titleOf({ text, sort, side }: CatalogQuery, chosen: string[]): string {
  if (text) return `Games for "${text}"`;
  if (chosen.length === 0 && sort === "best" && side !== "both") return `${ALL_BY.best} from ${side}`;
  return chosen.length > 0 ? chosen.join(", ") : ALL_BY[sort];
}

/**
 * Another name that led to a game. It explains nothing when the game's own
 * name has the words too. There is little room, so the game's own name is left
 * out of the other one: LEGO Dimensions was found as "… Gollum Fun Pack".
 */
function foundAs({ name, matchedName }: { name: string; matchedName: string | null }, text: string): string | null {
  const own = name.toLowerCase();
  const obvious = text.toLowerCase().split(/\s+/).every((word) => own.includes(word));
  if (!matchedName || obvious) return null;
  const at = matchedName.toLowerCase().indexOf(own);
  const rest = at < 0 ? "" : matchedName.slice(at + own.length).replace(/^[\s:,–—-]+/, "");
  return rest ? `Found as … ${rest}` : `Found as ${matchedName}`;
}

function countText({ games, total, hasMoreThanTotal }: Route.ComponentProps["loaderData"]["result"]): string {
  if (total === 0) return "No game matches.";
  if (games.length === 0) return "There is nothing on this page.";
  if (hasMoreThanTotal) return `More than ${COUNT_LIMIT.toLocaleString("en")} games`;
  return `${total.toLocaleString("en")} ${total === 1 ? "game" : "games"}`;
}

function Pages({ query, count, more }: { query: CatalogQuery; count: number; more: boolean }) {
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
        Page {query.page.toLocaleString("en")}
        {!more && ` of ${count.toLocaleString("en")}`}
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
