import { Fragment } from "react";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { LANDS, LOOK, PLACES, ROUND_OF_WORDS } from "../../word-planet/words.ts";

/** Where a word of the planet opens. */
const wordPath = (address: string, side: Side) => withSide(`/feel?at=${address}`, side);

/** All words of the planet in their areas and groups, for whoever looks for one by reading, and for everybody to whom the planet can't show itself. A press on one is heard by the page. */
export default function WordList({ side }: { side: Side }) {
  return (
    <div className="words">
      {PLACES.map((area) => (
        <section key={area} style={{ "--area": LOOK[area].color } as React.CSSProperties}>
          <h2>
            <svg className="icon sign" viewBox="0 0 24 24" aria-hidden="true">
              <path d={LOOK[area].sign} />
            </svg>
            {LOOK[area].name}
          </h2>
          <div>
            {LANDS.filter((land) => land.area === area).map(({ name, from, to }) => (
              <section key={name}>
                <h3>{name}</h3>
                <p>
                  {ROUND_OF_WORDS.slice(from, to).map(({ address, text, isFirst }) => (
                    <Fragment key={address}>
                      <a href={wordPath(address, side)} data-first={isFirst || undefined}>{text}</a>{" "}
                    </Fragment>
                  ))}
                </p>
              </section>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
