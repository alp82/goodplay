import type { ReactNode } from "react";
import { Link } from "react-router";
import type { Left } from "../../core/catalog/charts.ts";
import type { CatalogQuery } from "../../core/catalog/query.ts";
import { chartsPath, planetPath } from "../charts/ways.ts";
import { BACK } from "../planet/comes-back.ts";
import { SmallCover } from "./cover";
import { many } from "./found-count";
import "../way.css";

/** The door between a planet and Charts. It stands at the right end of the line on both, so one press leads there and the next one back. */
function Way({ to, label, state, children }: { to: string; label: string; state?: typeof BACK; children: ReactNode }) {
  return <Link to={to} state={state} className="way" aria-label={label} data-stop="">{children}</Link>;
}

/** From a planet to Charts: how many games are left where somebody can say it, and the best of them. `without` is what somebody has to let go of, so that there are any. */
export function WayToCharts({ query, left, without = null }: { query: CatalogQuery; left: Left | null; without?: string | null }) {
  const count = left && many(left.count, left.isMore);
  const noun = without ? `without ${without}` : left?.count === 1 ? "game" : "games";
  return (
    <Way to={chartsPath(query)} label={count === null ? "The best of them" : `${count} ${noun}. The best of them`}>
      {count !== null && <span className="way-count"><b key={count}>{count}</b> {noun}</span>}
      <span className="way-sign">
        <span className="fan">
          {(left?.covers ?? []).toReversed().map((image) => <SmallCover key={image} imageId={image} width={33} height={44} />)}
        </span>
      </span>
    </Way>
  );
}

/** From Charts to the planet that somebody came from. */
export function WayBack({ query }: { query: CatalogQuery }) {
  return (
    <Way to={planetPath(query)} state={BACK} label="Show these games on the planet">
      <span className="way-sign"><span className="ball" aria-hidden="true" /></span>
    </Way>
  );
}
