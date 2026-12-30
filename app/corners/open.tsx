import "./list-add.css";
import { labels } from "../texts/list-links";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import type { OwnWord, OwnWords } from "../../core/taste/verdicts.ts";
import { Icon } from "../components/icons";
import { Pixels } from "../components/pixels";
import { useJustSaid } from "../taste/store.ts";
import { SAYS, shortOf } from "../taste/words.ts";
import { type Held, type Sayable, useOver } from "./held.ts";
import { useHasPlayed } from "./has-played.ts";
import { BY_KEY, type Corner, cornerOf, orderIn, saidIn, wordsIn } from "./order.ts";
import { Sign } from "./sign";
import * as say from "../texts/corners.ts";

export default function Open({ held: { game, by }, own }: { held: Held; own: OwnWords }) {
  const over = useOver();
  /** Somebody has just finished it, and may say how it was. */
  const [asks, setAsks] = useState(false);
  const hasPlayed = useHasPlayed(own.state);
  // Without a mouse nothing can be pointed at, so both rows stand there, one above the other.
  const isBoth = by !== "mouse" || asks;
  const room = useRoom(by === "finger");
  const open = { left: isBoth || (over !== null && cornerOf(over) === "left"), right: isBoth || (over !== null && cornerOf(over) === "right") };
  const says = asks && (over === null || over === "finished") && !own.opinion ? say.howWasIt : over && SAYS[over].text;
  const rows = { game, own, over, by, isBoth, hasPlayed };
  return (
    <fieldset ref={room} className="corners-open" data-by={by} data-both={isBoth || undefined} data-five={hasPlayed || undefined} data-open={openOf(open)} aria-label={say.youAnd(game.name)}>
      <Row {...rows} key={hasPlayed ? "five" : "four"} corner="left" isOpen={open.left} onSaid={(word) => setAsks(by === "mouse" && word === "finished" && own.state !== "finished" && !own.opinion)} />
      <Row {...rows} key={isBoth ? "row" : "column"} corner="right" isOpen={open.right} />
      <button
        type="button"
        className="own-sign list-add"
        data-stop=""
        title={labels.add}
        aria-label={labels.add}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const tile = by === "keys" ? event.currentTarget.closest("[data-game]")?.querySelector(".tile") : null;
          window.dispatchEvent(new CustomEvent("goodplay:add-to-list", { detail: { ...game, tile } }));
        }}
      >
        <Icon name="plus" />
      </button>
      {by === "mouse" && says && <span className="corners-word" data-at={open.left ? "left" : "right"} aria-hidden="true">{says}</span>}
    </fieldset>
  );
}

/** With a finger the signs are larger than a small cover. They stay in the window, and below the menu. */
function useRoom(isFinger: boolean) {
  const room = useRef<HTMLFieldSetElement>(null);
  useLayoutEffect(() => {
    const open = room.current;
    if (!isFinger || !open) return;
    if (open.parentElement?.hasAttribute("data-focus-sign")) {
      open.parentElement.removeAttribute("data-focus-sign");
      open.querySelector<HTMLElement>(".own-sign")?.focus({ preventScroll: true });
    }
    // They still come out of their corner, so a rectangle would say how small they are at the start of that.
    const rows = [...open.querySelectorAll<HTMLElement>(".corners-row, .list-add")];
    const { left = 0, bottom = 0 } = open.parentElement?.getBoundingClientRect() ?? {};
    const menu = document.querySelector(".site-header")?.getBoundingClientRect().bottom ?? 0;
    open.style.setProperty("--by", `${Math.max(EDGE - left - Math.min(...rows.map((row) => row.offsetLeft)), 0)}px`);
    const tall = Math.max(...rows.map((row) => row.offsetTop + row.offsetHeight)) - Math.min(...rows.map((row) => row.offsetTop));
    open.style.setProperty("--down", `${Math.max(Math.max(menu, 0) + 2 * EDGE + tall - bottom, 0)}px`);
  }, [isFinger]);
  return room;
}
const EDGE = 8;

interface RowProps {
  corner: Corner;
  game: Sayable;
  own: OwnWords;
  over: OwnWord | null;
  by: Held["by"];
  isOpen: boolean;
  isBoth: boolean;
  hasPlayed: boolean;
  onSaid?: (word: OwnWord) => void;
}

/** The signs of one corner. Closed it is the one at the corner, and open it is all of them. */
function Row({ corner, game, own, over, by, isOpen, isBoth, hasPlayed, onSaid }: RowProps) {
  const orderNow = () => orderIn(corner, own, hasPlayed);
  const [order, setOrder] = useState(orderNow);
  // No sign goes away under a hand. When the row closes, what was said goes to the corner.
  if (!isOpen && order[0] !== orderNow()[0]) setOrder(orderNow());
  const loved = useJustSaid(game.id, "loved");
  const latest = useJustSaid(game.id, saidIn(corner, own));
  const [before] = useState({ loved, latest });
  const isNew = latest > 0 && latest !== before.latest;
  return (
    <span className="corners-row" data-at={corner} data-open={isOpen || undefined} data-as={corner === "right" && !isBoth ? "column" : "row"}>
      <span className="corners-clip">
        <span className="corners-plate">
          {wordsIn(corner, hasPlayed).map((word) => {
            const at = order.indexOf(word);
            const isSaid = saidIn(corner, own) === word;
            return (
              <Sign key={word} word={word} game={game} isSaid={isSaid} isNew={isSaid && isNew} hasTab={false} onSaid={onSaid} isShut={!isOpen && at > 0} isOver={over === word} style={placeOf(at, hasPlayed ? 3 : 2)}>
                {by === "finger" && <small aria-hidden="true">{shortOf(word)}</small>}
                {by === "keys" && <kbd aria-hidden="true">{BY_KEY.indexOf(word) + 1}</kbd>}
              </Sign>
            );
          })}
        </span>
      </span>
      {corner === "right" && loved > 0 && loved !== before.loved && <span className="corners-love" style={placeOf(order.indexOf("loved"))}><Pixels key={loved} effect="love" /></span>}
    </span>
  );
}

const openOf = ({ left, right }: Record<Corner, boolean>) => (left && right ? "both" : left ? "left" : right ? "right" : undefined);

/** Its place in the row, and where there is room for only some of them beside each other. */
const placeOf = (at: number, beside = 1) => ({ "--at": at, "--across": at % beside, "--line": Math.floor(at / beside) }) as CSSProperties;
