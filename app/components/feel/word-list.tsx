import { type Side, withSide } from "../../../core/catalog/query.ts";
import { PLACES, slugOf, wordPath } from "../../word-planet/groups.ts";
import { LANDS, ROUND_OF_WORDS } from "../../word-planet/words.ts";
import { AreaName, inColor, PlaceLinks } from "./all-words";

/** All words, folded by area. It stands in the place of the planet where that can't show itself. */
export default function WordList({ side }: { side: Side }) {
  return (
    <PlaceLinks className="words" label="Words">
      {PLACES.map((area) => (
        <details key={area} name="area" style={inColor(area)}>
          <summary><AreaName area={area} /></summary>
          {LANDS.filter((land) => land.area === area).map(({ name, from, to }) => (
            <section key={name}>
              <h3 id={slugOf(name)}>{name}</h3>
              <ul aria-labelledby={slugOf(name)}>
                {ROUND_OF_WORDS.slice(from, to).map(({ slug, text, isFirst }) => (
                  <li key={slug}><a href={withSide(wordPath([slug]), side)} data-first={isFirst || undefined}>{text}</a></li>
                ))}
              </ul>
            </section>
          ))}
        </details>
      ))}
    </PlaceLinks>
  );
}
