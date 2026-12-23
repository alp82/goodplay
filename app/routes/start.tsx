import { useMemo } from "react";
import { Link } from "react-router";
import { getFilterOptions, getStartPage } from "../../core/catalog/overview.ts";
import { readCatalogQuery, readSide, type Side, withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { Filters } from "../components/filters";
import { Icon } from "../components/icons";
import { PickOne } from "../components/pick";
import { SideSwitch, useSide } from "../components/side";
import { SizeRule } from "../components/size-rule";
import { Strip } from "../components/strip";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import { biggestFirst, coverSize } from "../wall/cover-size.ts";
import { columnsOf, fillWall } from "../wall/layout.ts";
import type { Route } from "./+types/start";

/** How many of the best hang among the popular ones, so that the wall shows how big a cover can get. */
const BEST_ON_WALL = 3;
const BEFORE_BEST = 6;
const LEAST_ON_WALL = 19;

export async function loader({ url }: Route.LoaderArgs) {
  const [{ best, ...page }, options] = await Promise.all([getStartPage(sql, readSide(url.searchParams)), getFilterOptions(sql)]);
  return { ...page, best: best.slice(0, BEST_ON_WALL), options };
}

/** The same games for every side, so that their covers grow and shrink when someone picks another one. A few near the end may differ, to fill the last row. */
function chooseWall(popular: GameCard[], best: GameCard[], side: Side, columns?: number): GameCard[] {
  const mixed = [...popular.slice(0, BEFORE_BEST), ...best, ...popular.slice(BEFORE_BEST)];
  const games = biggestFirst(mixed.filter((game, index) => mixed.findIndex((other) => other.id === game.id) === index), side);
  return fillWall(games.map((game) => coverSize(game, side)), { keep: BEFORE_BEST + BEST_ON_WALL, least: LEAST_ON_WALL }, { columns }).map((index) => games[index]!);
}

export default function Start({ loaderData }: Route.ComponentProps) {
  const { games, scored, highest, best, newest, popular, options } = loaderData;
  const side = useSide();
  const forBoth = useMemo(() => chooseWall(popular, best, "both"), [popular, best]);
  const wall = useMemo(
    () => (side === "both" ? forBoth : chooseWall(popular, best, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk"))),
    [popular, best, side, forBoth],
  );
  return (
    <main id="content">
      <title>Goodplay: find a game worth playing</title>
      <meta
        name="description"
        content="Search video games of all kinds, with one score from critics and players and where it comes from."
      />
      <h1 className="headline">
        <span>The bigger the cover,</span> <span>the better the game</span>
      </h1>
      {games === 0 ? (
        <p>
          The catalog is empty. Import it with <code>npm run import</code>, or look at made-up data with{" "}
          <code>npm run demo</code>.
        </p>
      ) : (
        <>
          <Filters query={{ ...readCatalogQuery(new URLSearchParams()), side }} options={options}>
            <PickOne games={wall} />
          </Filters>
          <SizeRule games={wall} />
          <Wall games={wall} forBoth={forBoth} first />
          <p className="more">
            <span>
              These are the most popular games
              {best.length >= BEST_ON_WALL && ` and the ${BEST_ON_WALL} with the highest scores`}.
            </span>
            <Link to={withSide("/games", side)} className="button">
              All {games.toLocaleString("en")} games
              <Icon name="next" />
            </Link>
          </p>
          {highest.length > 0 && (
            <section>
              <header className="section-head">
                <h2>High scores</h2>
                <p>
                  <Link to={withSide("/games?score=1&sort=best", side)}>All {scored.toLocaleString("en")} games with a score</Link> from{" "}
                  {side === "both" ? "critics and players" : side}
                </p>
              </header>
              <Strip games={highest} name="best" large />
            </section>
          )}
          {newest.length > 0 && (
            <section>
              <header className="section-head">
                <h2>Just out</h2>
                <p>
                  <Link to={withSide("/games?sort=newest", side)}>All new releases</Link>
                </p>
              </header>
              <SideSwitch />
              <Wall games={newest} name="newest" />
            </section>
          )}
        </>
      )}
    </main>
  );
}
