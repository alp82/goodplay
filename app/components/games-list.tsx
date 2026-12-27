import { Link } from "react-router";
import { type CatalogQuery, withSide } from "../../core/catalog/query.ts";
import { CHARTS, GAMES, ordersFor } from "../charts/address.ts";
import type { Route } from "../routes/+types/games";
import { biggestFirst } from "../wall/cover-size.ts";
import { EmptySpot } from "./empty-spot";
import { WithoutFilters } from "./filters";
import { many, Without } from "./found-count";
import { Pages } from "./pages";
import { SideSwitch } from "./side";
import { Wall } from "./wall";
import * as say from "../texts/lists.ts";

type Data = Route.ComponentProps["loaderData"];

/** The games of "All games" as a wall, for whoever has no planet. The other orders and pages are in "Top games". */
export default function GamesList({ data: { result, options, feels }, query, order }: { data: Data; query: CatalogQuery; order: CatalogQuery["sort"] }) {
  // Popularity has no order that anyone could check, so there the wall may open with its biggest cover.
  const games = query.sort === "popular" ? biggestFirst(result.games, query.side) : result.games;
  return (
    <>
      <p className="planet-count">
        <output>{result.without ? say.nothingIsAll : countText(result)}</output>{" "}
        {result.without && <Without found={{ ...result, without: result.without }} query={query} options={options} feels={feels} address={GAMES} />}
      </p>
      <section aria-label={say.results} className="results">
        {games.length > 0 ? (
          <>
            <div className="list-tools">
              <SideSwitch />
              <nav aria-label={say.order} className="orders">
                {ordersFor(query).map(([sort, name]) => <Link key={sort} to={CHARTS.write({ ...query, sort, page: 1 })} aria-current={sort === order || undefined}>{name}</Link>)}
              </nav>
            </div>
            <Wall games={games} chosenBy={GAMES.write({ ...query, side: "both" })} inOrder={query.sort !== "popular"} note={(game) => foundAs(game, query.text)} />
          </>
        ) : (
          <EmptySpot>
            <h2>{say.onlyGhost}</h2>
            <WithoutFilters query={query} options={options} feels={feels} address={GAMES} />
            <p><Link to={withSide(GAMES.base, query.side)} className="button">{say.showAll}</Link></p>
          </EmptySpot>
        )}
        <Pages page={query.page} count={result.pageCount} more={result.hasMoreThanTotal} to={(page) => (page === 1 ? GAMES : CHARTS).write({ ...query, page })} />
      </section>
    </>
  );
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
  return rest ? say.foundAsRest(rest) : say.foundAs(matchedName);
}

function countText({ total, hasMoreThanTotal, listed }: Data["result"]): string {
  if (total === 0) return say.nothingMatches;
  return `${many(listed ?? total, listed === null && hasMoreThanTotal)} ${say.gamesLeft(total, false)}`;
}
