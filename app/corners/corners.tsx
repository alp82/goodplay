import { useLayoutEffect, useRef } from "react";
import { useLate } from "../components/late.ts";
import type { OwnWords } from "../../core/taste/verdicts.ts";
import { Icon } from "../components/icons";
import { useOwnWords } from "../taste/store.ts";
import { SAYS } from "../taste/words.ts";
import { type Held, hold, knows, type Sayable, useHeld } from "./held.ts";
import { saidIn } from "./order.ts";
import * as say from "../texts/corners.ts";

// The actions are shared by all covers. Load them once on first use.
const actions = () => import("./open");
function Open(props: { held: Held; own: OwnWords }) {
  const { Part, bring } = useLate(actions);
  useLayoutEffect(() => { void bring(); }, [bring]);
  return Part && <Part {...props} />;
}
const wordsOf = ({ state, opinion }: OwnWords) => [state, opinion].flatMap((word) => (word ? SAYS[word].text : [])).join(", ");

/**
 * The two corners of a cover, wherever it hangs. They show what somebody has
 * said about the game, and there they say it. While nobody points at the cover
 * nothing else is there, and on a phone one quiet sign that opens them.
 *
 * `hands.ts` hears the hands. The signs take no event away from a page or a
 * planet, so one scrolls, turns and zooms right through them.
 */
export function Corners({ game }: { game: Sayable }) {
  const box = useRef<HTMLSpanElement>(null);
  const own = useOwnWords(game.id);
  const held = useHeld(box);
  const said = wordsOf(own);
  return (
    <span
      ref={(element) => {
        box.current = element;
        if (element) knows(element, game);
      }}
      className="corners"
      data-held={held?.by}
      data-opinion={own.opinion}
      data-played={own.isPlayed || undefined}
    >
      {held ? <Open key={held.number} held={held} own={own} /> : (
        <>
          {(["left", "right"] as const).map((corner) => {
            const word = saidIn(corner, own);
            return word && <span key={corner} className="said-sign" data-at={corner} data-say={word} aria-hidden="true"><Icon name={SAYS[word].icon} /></span>;
          })}
          <button
            type="button"
            tabIndex={-1}
            className="corners-more"
            data-quiet={said ? undefined : ""}
            aria-expanded={false}
            aria-label={said ? say.changeIt(said, game.name) : say.saySomething(game.name)}
            onClick={() => opens(box.current!)}
          >
            {!said && <span><Icon name="heart" /></span>}
          </button>
        </>
      )}
    </span>
  );
}

/** Whoever presses it without a mouse goes on from the first sign. */
function opens(box: HTMLElement): void {
  box.dataset.focusSign = "";
  hold(box, "finger");
}
