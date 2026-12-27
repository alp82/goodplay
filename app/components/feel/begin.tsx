import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { Side } from "../../../core/catalog/query.ts";
import { areaOf } from "../../feel/areas.ts";
import type { Idea } from "../../feel/ideas.server.ts";
import { forMe, isEmptyMix, mixPath, withWish, wishText, wordFor } from "../../feel/query.ts";
import { guessPath } from "../../feel/rounds.ts";
import { Icon } from "../icons";
import { ForMe } from "../taste/for-me";
import { colorOf } from "./area";
import { flyFrom } from "./flow";
import type { useChanges } from "./use-changes.ts";
import * as say from "../../texts/feel.ts";

const SIGN = { lots: "plus", more: "plus", less: "minus", never: "never" } as const;
/** So many ideas are easy to look through. */
const MOST = 12;

/** A press on it leaves the field its focus, and with it this stays. */
function leavesFocus(element: HTMLElement | null) {
  element?.addEventListener("mousedown", (event) => event.preventDefault());
}

interface Props {
  changes: ReturnType<typeof useChanges>;
  /** Ideas for how to begin, or how to go on. */
  rows: Pick<Idea, "key" | "amount">[][];
  /** There is a game to guess. It stands where nothing is asked for yet. */
  guesses: boolean;
  taste: { suits: boolean; isStranger: boolean };
  side: Side;
}

/** What comes up over the empty field: a few places to begin, or how the sentence could go on. */
export function Begin({ changes: { mix, labels, latest, go }, rows, guesses, taste: { suits, isStranger }, side }: Props) {
  const isNew = isEmptyMix(mix);
  const ideas = rows.flat().filter(({ key }, at, all) => all.findIndex((other) => other.key === key) === at).slice(0, MOST);
  if (ideas.length === 0 && isNew) return null;
  return (
    <div className="begin" ref={leavesFocus}>
      {isNew && <h2>{say.whatToPlay}</h2>}
      <ul aria-label={say.ideas}>
        {ideas.map(({ key, amount }) => (
          <li key={key} style={colorOf(areaOf(key)) as CSSProperties}>
            <button type="button" data-stop="" aria-label={wishText({ key, amount }, mix.like.length > 0, labels)} onClick={(event) => {
              flyFrom(key, event.currentTarget);
              go(withWish(latest.current, { key, amount }), { focus: null });
            }}>
              {(!isNew || amount !== "more") && <Icon name={SIGN[amount]} />}
              {wordFor(key, labels)}
            </button>
          </li>
        ))}
      </ul>
      {isNew ? guesses && (
        <Link to={guessPath(side)} className="begin-more" data-stop="">
          <Icon name="cards" />
          {say.guessIt}
        </Link>
      ) : (
        <ForMe on={suits} isStranger={isStranger} side={side} wish={mixPath(forMe(mix, true), { side })} onChange={(on) => go(forMe(latest.current, on))} />
      )}
    </div>
  );
}
