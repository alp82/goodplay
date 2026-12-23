import { type CSSProperties, useRef, useState } from "react";
import type { FeelCard } from "../../feel/cards.server.ts";
import { type Labels, leadIn, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";
import { flyFrom, noteTouch } from "./flow";

const HAND = 5;
const SIGN = { lots: "plus", more: "plus", less: "minus", never: "never" } as const;

interface HandProps {
  cards: FeelCard[];
  compared: boolean;
  labels: Labels;
  onPlay: (wish: Wish) => void;
  /** Somebody looks at a card. The wall shows what it would do. */
  onPoint: (card: FeelCard | null) => void;
}

/** A few turns that make sense now, as cards. The last one is wild: it leads somewhere odd. */
export function Hand({ cards, compared, labels, onPlay, onPoint }: HandProps) {
  const [dealt, setDealt] = useState(0);
  const pointer = useRef<string | null>(null);
  const hands = Math.max(1, Math.floor(cards.length / HAND));
  const from = (dealt % hands) * HAND;
  const hand = cards.slice(from, from + HAND);
  if (hand.length === 0) return null;
  const middle = (hand.length - 1) / 2;
  return (
    <section className="hand" aria-label="What next?">
      <ul onPointerLeave={() => onPoint(null)}>
        {hand.map((card, index) => (
          <li key={card.key} style={{ "--from-middle": index - middle, "--index": index } as CSSProperties}>
            <button
              type="button"
              className="card"
              data-amount={card.amount}
              data-wild={card.wild || undefined}
              data-stop=""
              style={card.game ? ({ "--art": `url(${coverAddress(card.game.coverImageId)})` } as CSSProperties) : undefined}
              aria-label={wishText(card, compared, labels)}
              // A new card that is dealt below a resting pointer says nothing yet. Somebody has to move to it.
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse") return;
                const [before, now] = [pointer.current, `${event.screenX} ${event.screenY}`];
                pointer.current = now;
                if (before !== null && before !== now) onPoint(card);
              }}
              onFocus={() => onPoint(card)}
              onBlur={() => onPoint(null)}
              onClick={(event) => {
                noteTouch(event.detail > 0);
                flyFrom(card.key, event.currentTarget);
                onPoint(null);
                onPlay({ key: card.key, amount: card.amount });
              }}
            >
              {card.game && <img src={coverAddress(card.game.coverImageId)} alt="" width={264} height={352} />}
              <span className="card-sign">
                <Icon name={card.wild ? "wild" : SIGN[card.amount]} />
              </span>
              <span className="card-words">
                <span className="card-lead">{card.wild ? "why not" : leadIn(card, compared) || "with"}</span>
                <span className="card-word" data-long={wordFor(card.key, labels).length > 14 || undefined}>
                  {wordFor(card.key, labels)}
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
