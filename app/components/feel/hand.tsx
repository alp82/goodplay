import { type CSSProperties, type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { FeelCard } from "../../feel/cards.server.ts";
import { type Labels, leadOf, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";
import { flyFrom, isByHand, wantsStillness } from "./flow";

const HAND = 5;
const SIGN = { lots: "plus", more: "plus", less: "minus", never: "never" } as const;
/** How a card comes to its place in the hand. The first hand has the same in the styles. */
const DEAL = { duration: 340, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" } as const;
const NEXT_CARD = 38;

interface HandProps {
  /** The search that these cards belong to. Another one deals anew. */
  search: string;
  cards: FeelCard[];
  compared: boolean;
  labels: Labels;
  onPlay: (wish: Wish) => void;
  /** Somebody looks at a card. The wall shows what it would do. */
  onPoint: (card: FeelCard | null) => void;
}

/**
 * A few turns that make sense now, as cards. The last one is wild: it leads
 * somewhere odd. A new card takes the place of an old one, so the keyboard
 * stays where it is.
 */
export function Hand({ search, cards, compared, labels, onPlay, onPoint }: HandProps) {
  const [dealt, setDealt] = useState({ search, hands: 0 });
  const list = useRef<HTMLUListElement>(null);
  const pointer = useRef<string | null>(null);
  const hands = Math.max(1, Math.floor(cards.length / HAND));
  const at = dealt.search === search ? dealt.hands % hands : 0;
  const hand = cards.slice(at * HAND, (at + 1) * HAND);

  const lastDeal = useRef(`${search} ${at}`);
  useEffect(() => {
    const deal = `${search} ${at}`;
    if (lastDeal.current === deal) return;
    lastDeal.current = deal;
    // A new card below a resting pointer says nothing yet. Somebody has to move to it.
    pointer.current = null;
    if (!isByHand() || wantsStillness()) return;
    for (const [index, card] of [...(list.current?.children ?? [])].entries()) {
      card.animate([{ opacity: 0, translate: "0 110px" }, {}], { ...DEAL, delay: index * NEXT_CARD });
    }
  }, [search, at]);

  const walk = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const all = [...list.current!.querySelectorAll<HTMLElement>(".card")];
    all[all.indexOf(document.activeElement as HTMLElement) + step]?.focus();
    event.preventDefault();
  };

  if (hand.length === 0) return null;
  const middle = (hand.length - 1) / 2;
  return (
    <section className="hand" aria-label="What next?">
      <ul ref={list} onPointerLeave={() => onPoint(null)}>
        {hand.map((card, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- the place in the hand is what stays, and with it the focus
          <li key={index} style={{ "--from-middle": index - middle, "--index": index } as CSSProperties}>
            <button
              type="button"
              className="card"
              data-amount={card.amount}
              data-wild={card.wild || undefined}
              data-stop=""
              style={card.game ? ({ "--art": `url(${coverAddress(card.game.coverImageId)})` } as CSSProperties) : undefined}
              aria-label={wishText(card, compared, labels)}
              onPointerMove={(event) => {
                if (event.pointerType !== "mouse") return;
                const [before, now] = [pointer.current, `${event.screenX} ${event.screenY}`];
                pointer.current = now;
                if (before !== null && before !== now) onPoint(card);
              }}
              onKeyDown={walk}
              onFocus={() => onPoint(card)}
              onBlur={() => onPoint(null)}
              onClick={(event) => {
                flyFrom(card.key, event.currentTarget);
                onPoint(null);
                onPlay({ key: card.key, amount: card.amount });
              }}
            >
              {card.game && <img key={card.game.id} src={coverAddress(card.game.coverImageId)} alt="" width={264} height={352} />}
              <span className="card-sign">
                <Icon name={card.wild ? "wild" : SIGN[card.amount]} />
              </span>
              <span className="card-words">
                <span className="card-lead">{card.wild ? "why not" : leadOf(card, compared)}</span>
                <span className="card-word" data-long={wordFor(card.key, labels).length > 14 || undefined}>
                  {wordFor(card.key, labels)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hands > 1 && (
        <button type="button" className="deal" data-stop="" aria-label="Other cards" onClick={() => setDealt({ search, hands: at + 1 })}>
          <Icon name="again" />
          <span>Other cards</span>
        </button>
      )}
    </section>
  );
}
