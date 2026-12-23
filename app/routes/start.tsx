import { useEffect, useMemo } from "react";
import { Link, useNavigation } from "react-router";
import { getStartPage } from "../../core/catalog/overview.ts";
import { readSide, type Side, withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { watchTouch } from "../components/feel/flow";
import { Seek } from "../components/feel/seek";
import { useChanges } from "../components/feel/use-changes.ts";
import { Icon } from "../components/icons";
import { PageHead } from "../components/page-head";
import { SideSwitch, useSide } from "../components/side";
import { Strip } from "../components/strip";
import { OwnRow } from "../components/taste/own-row";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import { readBeginning } from "../feel/beginning.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import { EMPTY_MIX } from "../feel/query.ts";
import { canGuess } from "../feel/riddle.server.ts";
import { biggestFirst, coverSize } from "../wall/cover-size.ts";
import { columnsOf, fillWall } from "../wall/layout.ts";
import type { Route } from "./+types/start";
import "../feel.css";

/** How many of the best hang among the popular ones, so that the wall shows how big a cover can get. */
const BEST_ON_WALL = 3;
const BEFORE_BEST = 6;
const LEAST_ON_WALL = 19;

export async function loader({ url }: Route.LoaderArgs) {
  const [{ best, ...page }, { ideas, labels }, platforms, guesses] = await Promise.all([
    getStartPage(sql, readSide(url.searchParams)),
    // Without ideas the question is still a good one.
    readBeginning().catch(() => ({ ideas: [], labels: {} })),
    readPlatforms(),
    canGuess(sql),
  ]);
  return { ...page, best: best.slice(0, BEST_ON_WALL), ideas, labels, platforms, guesses };
}

/** The same games for every side, so that their covers grow and shrink when someone picks another one. A few near the end may differ, to fill the last row. */
function chooseWall(popular: GameCard[], best: GameCard[], side: Side, columns?: number): GameCard[] {
  const mixed = [...popular.slice(0, BEFORE_BEST), ...best, ...popular.slice(BEFORE_BEST)];
  const games = biggestFirst(mixed.filter((game, index) => mixed.findIndex((other) => other.id === game.id) === index), side);
  return fillWall(games.map((game) => coverSize(game, side)), { keep: BEFORE_BEST + BEST_ON_WALL, least: LEAST_ON_WALL }, { columns }).map((index) => games[index]!);
}

export default function Start({ loaderData }: Route.ComponentProps) {
  const { games, scored, highest, best, newest, popular, ideas, labels, platforms, guesses } = loaderData;
  const side = useSide();
  const forBoth = useMemo(() => chooseWall(popular, best, "both"), [popular, best]);
  const wall = useMemo(
    () => (side === "both" ? forBoth : chooseWall(popular, best, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk"))),
    [popular, best, side, forBoth],
  );
  const changes = useChanges(EMPTY_MIX, labels);
  const isAsking = useNavigation().location?.pathname === "/feel";
  useEffect(watchTouch, []);
  return (
    <main id="content">
      <PageHead title="GoodPlay: find a game worth playing" description="Search video games of all kinds, with one score from critics and players and where it comes from." path="/" />
      <Seek changes={changes} answered={EMPTY_MIX} ideas={ideas} platforms={platforms} guesses={guesses} />
      {games === 0 ? (
        <p>
          The catalog is empty. Import it with <code>npm run import</code>, or look at made-up data with{" "}
          <code>npm run demo</code>.
        </p>
      ) : (
        <>
          <OwnRow />
          <section aria-label="Games" aria-busy={isAsking} className="results feel-wall">
            <Wall games={wall} forBoth={forBoth} first />
          </section>
          <p className="more">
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
              <SideSwitch label="Whose scores count for new games" />
              <Wall games={newest} name="newest" />
            </section>
          )}
        </>
      )}
    </main>
  );
}
