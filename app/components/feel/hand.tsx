import { type CSSProperties, useState } from "react";
import type { Idea } from "../../feel/ideas.server.ts";
import { type Labels, leadIn, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";
import { flyFrom, noteTouch } from "./flow";

const HAND = 5;
const SIGN = { lots: "plus", more: "plus", less: "minus", never: "never" } as const;

interface HandProps {
  ideas: Idea[];
  compared: boolean;
  labels: Labels;
  onPlay: (wish: Wish) => void;
  /** Somebody looks at a card. The wall shows what it would do. */
  onPoint: (idea: Idea | null) => void;
}

/** A few turns that make sense now, as cards. The last one is wild: it leads somewhere odd. */
export function Hand({ ideas, compared, labels, onPlay, onPoint }: HandProps) {
  const [dealt, setDealt] = useState(0);
  const hands = Math.max(1, Math.floor(ideas.length / HAND));
  const from = (dealt % hands) * HAND;
  const cards = ideas.slice(from, from + HAND);
  if (cards.length === 0) return null;
  const middle = (cards.length - 1) / 2;
  return (
    <section className="hand" aria-label="What next?">
      <ul onPointerLeave={() => onPoint(null)}>
        {cards.map((idea, index) => (
          <li key={idea.key} style={{ "--from-middle": index - middle, "--index": index } as CSSProperties}>
            <button
              type="button"
              className="card"
              data-amount={idea.amount}
              data-wild={idea.wild || undefined}
              data-stop=""
              style={idea.game ? ({ "--art": `url(${coverAddress(idea.game.coverImageId!)})` } as CSSProperties) : undefined}
              aria-label={wishText(idea, compared, labels)}
              onPointerEnter={(event) => event.pointerType === "mouse" && onPoint(idea)}
              onFocus={() => onPoint(idea)}
              onBlur={() => onPoint(null)}
              onClick={(event) => {
                noteTouch(event.detail > 0);
                flyFrom(idea.key, event.currentTarget);
                onPoint(null);
                onPlay({ key: idea.key, amount: idea.amount });
              }}
            >
              <span className="card-sign">
                <Icon name={idea.wild ? "wild" : SIGN[idea.amount]} />
              </span>
              <span className="card-words">
                <span className="card-lead">{leadIn(idea, compared) || (idea.wild ? "what if" : "")}</span>
                <span className="card-word" data-long={wordFor(idea.key, labels).length > 14 || undefined}>
                  {wordFor(idea.key, labels)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hands > 1 && (
        <button type="button" className="deal" data-stop="" onClick={() => setDealt(dealt + 1)}>
          <Icon name="again" />
          <span>Other cards</span>
        </button>
      )}
    </section>
  );
}
