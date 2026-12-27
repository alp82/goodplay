import { type CSSProperties, type MouseEvent, type ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { GROUPS, groupPath, LOOK, type Place, PLACES, slugOf, wordPath } from "../../word-planet/groups.ts";
import type * as Words from "../../word-planet/words.ts";
import { staysHere } from "./press.ts";
import * as say from "../../texts/feel.ts";
import { ROOT, withoutRoot } from "../../../core/language.ts";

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
    void navigate(withoutRoot(link.pathname) + link.search, { preventScrollReset: "planet" in document.documentElement.dataset });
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
    <PlaceLinks className="all-groups" label={say.allWords}>
      {PLACES.map((area) => (
        <section key={area} style={inColor(area)}>
          <h2>{LOOK[area].name}</h2>
          <ul>
            {GROUPS.find(([one]) => one === area)?.[1].map(({ en, name }) => (
              <li key={en}><a href={ROOT + withSide(groupPath(en), side)}>{name}</a></li>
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
      <PlaceLinks className="group-words" label={name}>
        <ul>
          {words.map(({ slug, text, isFirst }) => (
            <li key={slug}><a href={ROOT + withSide(wordPath([slug]), side)} data-first={isFirst || undefined}>{text}</a></li>
          ))}
        </ul>
      </PlaceLinks>
    </div>
  );
}

/** All words, folded by area, where the planet can't show itself. They come later, because nobody else needs them. */
export function WordList({ side }: { side: Side }) {
  const [words, setWords] = useState<typeof Words | null>(null);
  // Whoever leaves while they are on their way needs them no more.
  useEffect(() => void import("../../word-planet/words.ts").then(setWords).catch(() => {}), []);
  if (!words) return <div className="words" />;
  return (
    <PlaceLinks className="words" label={say.words}>
      {PLACES.map((area) => (
        <details key={area} name="area" style={inColor(area)}>
          <summary><AreaName area={area} /></summary>
          {words.LANDS.filter((land) => land.area === area).map(({ en, name, from, to }) => (
            <section key={en}>
              <h3 id={slugOf(en)}>{name}</h3>
              <ul aria-labelledby={slugOf(en)}>
                {words.ROUND_OF_WORDS.slice(from, to).map(({ slug, text, isFirst }) => (
                  <li key={slug}><a href={ROOT + withSide(wordPath([slug]), side)} data-first={isFirst || undefined}>{text}</a></li>
                ))}
              </ul>
            </section>
          ))}
        </details>
      ))}
    </PlaceLinks>
  );
}
