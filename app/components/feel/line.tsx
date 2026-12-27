import { type CSSProperties, type KeyboardEvent, type RefObject, useState } from "react";
import { type Side } from "../../../core/catalog/query.ts";
import type { GameCard } from "../../../core/catalog/search.ts";
import { GameLink } from "../../back/game-link";
import { areaOf } from "../../feel/areas.ts";
import { type Amount, type Labels, saidAs, scaleOf, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { colorOf } from "./area";
import { keepInSight, useClosing } from "./closing.ts";
import * as say from "../../texts/feel.ts";

const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, "+": 1, ArrowLeft: -1, ArrowDown: -1, "-": -1 };
/** Keeps a menu on the screen, however far right its word stands, and lets the arrow keys go on from what is chosen. */
function intoSight(menu: HTMLElement | null) {
  if (!menu) return;
  menu.querySelector<HTMLElement>("[aria-checked=true], [role=menuitem]")!.focus({ preventScroll: true });
  keepInSight(menu);
}

/** The arrow keys walk through a menu. */
function walk(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  event.preventDefault();
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>("[role^=menuitem]")];
  const at = rows.indexOf(document.activeElement as HTMLElement);
  rows[(at + (event.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length]!.focus();
}

interface LineWordProps {
  wish: Wish;
  /** There is a game to compare with, so it is "more puzzles" and not "puzzles". */
  compared: boolean;
  labels: Labels;
  /** So many sizes bigger, or smaller below zero. */
  onTurn: (key: string, steps: number) => void;
  onSet: (key: string, amount: Amount) => void;
  onDrop: (key: string) => void;
}

/**
 * One word of the sentence. A press shows how much of it there can be, in
 * words. With the keyboard the arrow keys turn it, and Delete takes it away.
 */
export function LineWord({ wish, compared, labels, onTurn, onSet, onDrop }: LineWordProps) {
  const [open, setOpen] = useState(false);
  const box = useClosing(open, () => setOpen(false));
  const { key } = wish;
  const { lead, word } = saidAs(wish, compared, labels);
  const pick = (amount: Amount) => {
    setOpen(false);
    onSet(key, amount);
    box.current?.querySelector("button")?.focus({ preventScroll: true });
  };
  const press = (event: KeyboardEvent) => {
    if (open || event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = STEPS[event.key];
    if (steps) onTurn(key, steps);
    else if (event.key === "Delete" || event.key === "Backspace") onDrop(key);
    else return;
    event.preventDefault();
  };
  return (
    <li ref={box as RefObject<HTMLLIElement>} className="line-word" data-word={key} data-amount={wish.amount} data-flow={key} style={colorOf(areaOf(key))}>
      <button
        type="button"
        className="line-grip"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={wishText(wish, compared, labels)}
        onClick={() => setOpen(!open)}
        onKeyDown={press}
        data-stop=""
      >
        {lead && <span className="line-lead">{lead} </span>}
        <span className="line-own">{word}</span>
        <Icon name="down" />
      </button>
      {open && (
        <span ref={intoSight} role="menu" tabIndex={-1} className="line-menu" aria-label={wordFor(key, labels)} onKeyDown={walk} data-closes="">
          {scaleOf(key).toReversed().map((amount) => {
            const { lead: small, word: own } = saidAs({ key, amount }, compared, labels);
            return (
              <button key={amount} type="button" role="menuitemradio" aria-checked={amount === wish.amount} data-amount={amount} onClick={() => pick(amount)}>
                <span>
                  {small && <span className="line-lead">{small} </span>}
                  <b>{own}</b>
                </span>
                {amount === wish.amount && <Icon name="check" />}
              </button>
            );
          })}
          <button type="button" role="menuitem" onClick={() => onDrop(key)}>
            {say.remove}
            <Icon name="close" />
          </button>
        </span>
      )}
    </li>
  );
}

interface LineGameProps {
  game: Pick<GameCard, "id" | "name" | "slug" | "coverImageId">;
  /** The small words around it: "Like" before the first, and "but" after the last. */
  lead: string;
  after: string;
  side: Side;
  onDrop: () => void;
}

/** A game that the sentence starts from, with its cover. */
export function LineGame({ game, lead, after, onDrop }: LineGameProps) {
  const [open, setOpen] = useState(false);
  const box = useClosing(open, () => setOpen(false));
  return (
    <li ref={box as RefObject<HTMLLIElement>} className="line-word line-game" data-flow={game.id} style={{ "--area": "var(--ink)" } as CSSProperties}>
      <span className="line-lead">{lead} </span>
      <button type="button" className="line-grip" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} data-stop="">
        {game.coverImageId && <SmallCover imageId={game.coverImageId} />}
        <span className="line-own">
          <Name>{game.name}</Name>
        </span>
        <Icon name="down" />
      </button>
      {after && <span className="line-lead"> {after}</span>}
      {open && (
        <span ref={intoSight} role="menu" tabIndex={-1} className="line-menu" aria-label={game.name} onKeyDown={walk} data-closes="">
          <GameLink role="menuitem" game={game}>
            {say.openPage}
            <Icon name="next" />
          </GameLink>
          <button type="button" role="menuitem" onClick={onDrop}>
            {say.remove}
            <Icon name="close" />
          </button>
        </span>
      )}
    </li>
  );
}
