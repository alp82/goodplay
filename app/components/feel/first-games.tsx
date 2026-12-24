import { useMemo } from "react";
import { Link } from "react-router";
import type { StartPage } from "../../../core/catalog/overview.ts";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import type { GameCard } from "../../../core/catalog/search.ts";
import { biggestFirst, coverSize } from "../../wall/cover-size.ts";
import { columnsOf, fillWall } from "../../wall/layout.ts";
import { Icon } from "../icons";
import { SideSwitch, useSide } from "../side";
import { Strip } from "../strip";
import { OwnRow } from "../taste/own-row";
import { Wall } from "../wall";

const BEFORE_BEST = 6;
const LEAST_ON_WALL = 19;

/** The same games for every side, so that their covers grow and shrink when someone picks another one. A few near the end may differ, to fill the last row. */
function chooseWall(popular: GameCard[], best: GameCard[], side: Side, columns?: number): GameCard[] {
  const mixed = [...popular.slice(0, BEFORE_BEST), ...best, ...popular.slice(BEFORE_BEST)];
  const games = biggestFirst(mixed.filter((game, index) => mixed.findIndex((other) => other.id === game.id) === index), side);
  return fillWall(games.map((game) => coverSize(game, side)), { keep: BEFORE_BEST + best.length, least: LEAST_ON_WALL }, { columns }).map((index) => games[index]!);
}

/** What hangs on the start page before anybody asks for something: their own games, then what everybody plays, what is best and what is new. */
export function FirstGames({ page: { games, scored, highest, best, newest, popular }, isBusy }: { page: StartPage; isBusy: boolean }) {
  const side = useSide();
  const forBoth = useMemo(() => chooseWall(popular, best, "both"), [popular, best]);
  const wall = useMemo(
    () => (side === "both" ? forBoth : chooseWall(popular, best, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk"))),
    [popular, best, side, forBoth],
  );
  if (games === 0) {
    return (
      <p>
        The catalog is empty. Import it with <code>npm run import</code>, or look at made-up data with <code>npm run demo</code>.
      </p>
    );
  }
  return (
    <>
      <OwnRow />
      <section aria-label="Games" aria-busy={isBusy} className="results feel-wall">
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
  );
}
