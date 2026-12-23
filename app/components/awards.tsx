import type { GamePage } from "../../core/catalog/game.ts";
import { MadeUp } from "./score";

/** What a game won: for what, who gave it, and when. */
export function Awards({ awards }: { awards: GamePage["awards"] }) {
  if (!awards) return null;
  return (
    <section aria-labelledby="awards-heading" className="awards">
      <h3 id="awards-heading">
        Awards
        <MadeUp />
      </h3>
      <ul>
        {awards.won.map(({ what, by, year }) => (
          <li key={`${what} ${by} ${year}`}>
            <strong>{what}</strong>{" "}
            <span>
              {by} {year}
            </span>
          </li>
        ))}
      </ul>
      <p className="source-credit">
        {awards.more > 0 ? `${awards.more} more on ` : "From "}
        <a href={awards.url}>Wikidata</a>
      </p>
    </section>
  );
}
