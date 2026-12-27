import type { GamePage } from "../../core/catalog/game.ts";
import { langOf } from "./summary.ts";
import { MadeUp } from "./score";
import * as say from "../texts/game.ts";

/** What a game won: for what, who gave it, and when. */
export function Awards({ awards }: { awards: GamePage["awards"] }) {
  if (!awards) return null;
  return (
    <section aria-labelledby="awards-heading" className="awards">
      <h3 id="awards-heading">
        {say.awards}
        <MadeUp />
      </h3>
      <ul>
        {awards.won.map(({ what, by, year }) => (
          // Prizes keep the names that Wikidata has for them.
          <li key={`${what} ${by} ${year}`} lang={langOf("en")}>
            <strong>{what}</strong>{" "}
            <span>
              {by} {year}
            </span>
          </li>
        ))}
      </ul>
      <p className="source-credit">
        {say.awardsFrom(awards.more)}
        <a href={awards.url}>Wikidata</a>
      </p>
    </section>
  );
}
