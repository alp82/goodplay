import { Link, type ShouldRevalidateFunctionArgs, useNavigation } from "react-router";
import { getFilterOptions } from "../../core/catalog/overview.ts";
import { canBeUnknown, type CatalogQuery, catalogPath, readCatalogQuery, withSide } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { countPlays } from "../../core/catalog/ways.ts";
import { keep } from "../calculating/kept.ts";
import { EmptySpot } from "../components/empty-spot";
import { chosenFilters, Filters, WithoutFilters } from "../components/filters";
import { PageHead } from "../components/page-head";
import { Pages } from "../components/pages";
import { PickOne } from "../components/pick";
import { SideSwitch, useSide } from "../components/side";
import { Wall } from "../components/wall";
import { biggestFirst } from "../wall/cover-size.ts";
import { sql } from "../database.server";
import type { Route } from "./+types/games";

const readPlays = keep(() => countPlays(sql));

export async function loader({ url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const [result, options, plays, others] = await Promise.all([
    findGames(sql, query),
    getFilterOptions(sql),
    readPlays(),
    canBeUnknown(query.play) ? findGames(sql, { ...query, perhaps: !query.perhaps, page: 1 }) : null,
  ]);
  return { query, result, options: { ...options, plays }, others: others && { total: others.total, hasMoreThanTotal: others.hasMoreThanTotal } };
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
  const { result, options, others } = loaderData;
  const side = useSide();
  const query = { ...loaderData.query, side };
  const busy = useNavigation().state === "loading";
  // Popularity has no order that anyone could check, so there the wall may open with its biggest cover.
  const games = query.sort === "popular" ? biggestFirst(result.games, side) : result.games;
  const title = titleOf(query, chosenFilters(query, options).map(({ label }) => label));
  return (
    <main id="content">
      <PageHead title={title} description={`${title}, the best known first, each with one score from critics and players.`} path={result.games.length > 0 ? plainListPath(query) : null} />
      <div className="title-line">
        <h1>{title}</h1>
        <p>
          <output>{countText(result)}</output>
          {result.total > 0 && others?.total ? " and " : " "}
          <Others query={query} others={others} />
        </p>
      </div>
      <Filters query={query} options={options}>
        <PickOne games={games} />
      </Filters>
      <section aria-label="Results" aria-busy={busy} className="results">
        {games.length > 0 ? (
          <>
            <SideSwitch />
            <Wall games={games} inOrder={query.sort !== "popular"} first note={(game) => foundAs(game, query.text)} />
          </>
        ) : (
          <EmptySpot>
            <h2>Nobody here but a ghost</h2>
            <WithoutFilters query={query} options={options} />
            <p>
              <Others query={query} others={others} className="button" />{" "}
              <Link to={withSide("/games", side)} className={others?.total ? "button quiet" : "button"}>
                Show all games
              </Link>
            </p>
          </EmptySpot>
        )}
        <Pages page={query.page} count={result.pageCount} more={result.hasMoreThanTotal} to={(page) => catalogPath({ ...query, page })} />
      </section>
    </main>
  );
}

interface OthersProps {
  query: CatalogQuery;
  others: Route.ComponentProps["loaderData"]["others"];
  className?: string;
}

/**
 * For most games nobody says how many can play, or where. Such a list says at
 * its top that there may be more, and leads to them. Those have the way back.
 */
function Others({ query, others, className }: OthersProps) {
  if (!others?.total) return null;
  return (
    <Link to={catalogPath({ ...query, perhaps: !query.perhaps, page: 1 })} className={className}>
      {others.total.toLocaleString("en")}
      {others.hasMoreThanTotal && "+"} {query.perhaps ? "for sure" : "perhaps"}
    </Link>
  );
}

const ALL_BY: Record<CatalogQuery["sort"], string> = {
  popular: "All games",
  relevance: "All games",
  best: "The highest scores",
  newest: "The newest games",
  name: "All games from A to Z",
};

/** One genre, theme, platform or wish for company is a list that somebody may look for. A search, an order or two filters at once are endless. */
function plainListPath({ genre, theme, platform, play, ...rest }: CatalogQuery): string | null {
  const chosen = [genre, theme, platform, play].filter((filter) => filter !== null);
  const isPlain = catalogPath({ ...rest, genre: null, theme: null, platform: null, play: null, side: "both" }) === "/games";
  return isPlain && chosen.length <= 1 ? catalogPath({ ...rest, genre, theme, platform, play, side: "both" }) : null;
}

/** What someone is looking at, in the words of their own choices. */
function titleOf({ text, sort, side, from, to }: CatalogQuery, chosen: string[]): string {
  if (text) return `Games for "${text}"`;
  if (chosen.length === 1 && from !== null && from === to) return `Games of ${from}`;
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
  if (hasMoreThanTotal) return `More than ${total.toLocaleString("en")} games`;
  return `${total.toLocaleString("en")} ${total === 1 ? "game" : "games"}`;
}
