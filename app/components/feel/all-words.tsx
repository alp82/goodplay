import { type CSSProperties, lazy, type MouseEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { GROUPS, groupPath, LOOK, type Place, PLACES, slugOf, wordPath } from "../../word-planet/groups.ts";
import type * as Words from "../../word-planet/words.ts";
import { staysHere } from "./press.ts";

/** An area of the planet with its sign, in its color. */
const AreaName = ({ area, children }: { area: Place; children?: ReactNode }) => (
  <>
    <svg className="icon sign" viewBox="0 0 24 24" aria-hidden="true">
      <path d={LOOK[area].sign} />
    </svg>
    {children ?? LOOK[area].name}
  </>
);
const inColor = (area: Place) => ({ "--area": LOOK[area].color }) as CSSProperties;

/** Plain links, because there are many. A press on one stays on this page, where the planet flies there. */
function PlaceLinks({ className, label, children }: { className: string; label: string; children: ReactNode }) {
  const navigate = useNavigate();
  const press = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a");
    if (!link || event.button !== 0 || !staysHere(event)) return;
    event.preventDefault();
    void navigate(link.pathname + link.search, { preventScrollReset: "planet" in document.documentElement.dataset });
  };
  return (
    // One ear for all of them. The links themselves take the keyboard.
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <nav className={className} aria-label={label} onClick={press}>
      {children}
    </nav>
  );
}

/** The very end of the page: all groups of words, for whoever can't see the planet or looks for a word by reading. */
export function AllGroups({ side }: { side: Side }) {
  return (
    <PlaceLinks className="all-groups" label="All words">
      {PLACES.map((area) => (
        <section key={area} style={inColor(area)}>
          <h2>{LOOK[area].name}</h2>
          <ul>
            {GROUPS.find(([one]) => one === area)?.[1].map((name) => (
              <li key={name}><a href={withSide(groupPath(name), side)}>{name}</a></li>
            ))}
          </ul>
        </section>
      ))}
    </PlaceLinks>
  );
}

export interface GroupShown {
  name: string;
  area: Place;
  words: { slug: string; text: string; isFirst: boolean }[];
}

/** One group, with its words to choose from. */
export function Group({ group: { name, area, words }, side }: { group: GroupShown; side: Side }) {
  return (
    <div className="group" style={inColor(area)}>
      <div className="title-line">
        <h1><AreaName area={area}>{name}</AreaName></h1>
      </div>
      <PlaceLinks className="group-words" label={name}>
        <ul>
          {words.map(({ slug, text, isFirst }) => (
            <li key={slug}><a href={withSide(wordPath([slug]), side)} data-first={isFirst || undefined}>{text}</a></li>
          ))}
        </ul>
      </PlaceLinks>
    </div>
  );
}

function Folded({ side, words: { LANDS, ROUND_OF_WORDS } }: { side: Side; words: typeof Words }) {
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

/** All words, folded by area. It stands in the place of the planet where that can't show itself. Only the words come later, because a part with components would bring the styles of the page a second time. */
export const WordList = lazy(async () => {
  const words = await import("../../word-planet/words.ts");
  return { default: ({ side }: { side: Side }) => <Folded side={side} words={words} /> };
});
