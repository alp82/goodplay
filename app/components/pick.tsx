import { type CSSProperties, type MouseEvent as Click, type PointerEvent as Point, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Side } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { GameLink } from "../back/game-link";
import { useIsAsleep } from "../back/pages";
import { newDeck, PASSING, refill, WAITING } from "../wall/deck.ts";
import { Cover, coverArt, hasArrived } from "./cover";
import { Icon } from "./icons";
import { Name } from "./name";
import { Pixels } from "./pixels";
import { Score, Sides } from "./score";
import { useSide } from "./side";
import { createTilt, type Tilt } from "./tilt";
import * as say from "../texts/lists.ts";
import { saidDate } from "../texts/date.ts";

/** When each card flies off, in milliseconds after the one before. The last ones go slowly enough to hope for each. */
const PAUSES = [320, 70, 80, 100, 130, 170, 230];
/** The score is on the card's corner now, and the card gives way under it. */
const IMPACT = 400;
/** A card is thrown when it was dragged this part of its width, or let go this fast in pixels per millisecond. */
const [FAR, FAST] = [0.32, 0.25];
const EDGE_LAYERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

interface Deal {
  number: number;
  deck: GameCard[];
  /** How many of them only fly past before one stays. */
  passing: number;
  /** Which card lies on top. */
  at: number;
  /** The first card that stayed. Until then they fly past. */
  stayed: number | null;
  /** The cards that were thrown to the right. All others go to the left. */
  right: number[];
}

/**
 * For everyone who can't decide: the games on this wall become a deck of
 * cards. Some fly off, one stays, and the next ones wait behind it. It only
 * deals what is on the page, so the filters count.
 */
export function PickOne({ games }: { games: GameCard[] }) {
  const side = useSide();
  const dialog = useRef<HTMLDialogElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const stop = useRef<HTMLButtonElement>(null);
  const see = useRef<HTMLAnchorElement>(null);
  const byKeyboard = useRef(false);
  const waits = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [deal, setDeal] = useState<Deal | null>(null);
  const stays = deal !== null && deal.stayed !== null;
  const top = () => deck.current?.querySelector<HTMLElement>('[data-depth="0"]') ?? null;
  const [tilt] = useState(createTilt);
  const next = (way: "left" | "right" = "left") =>
    setDeal((now) => now && { ...now, deck: refill(now.deck, now.at + 1, games), at: now.at + 1, right: way === "right" ? [...now.right, now.at] : now.right });
  const hold = useHold(top, tilt, next);

  // The game's page lies above the wall now, and a dialog would lie above that.
  const isAsleep = useIsAsleep();
  useLayoutEffect(() => {
    if (isAsleep) dialog.current?.close();
  }, [isAsleep]);

  // The button that stopped the cards is gone, so the keyboard goes on at the link in its place.
  useEffect(() => {
    if (stays && !dialog.current!.contains(document.querySelector(".pick :focus"))) focusOn(see.current, byKeyboard.current);
  }, [stays]);

  const pick = deal?.deck[deal.at];
  // The card turns to the mouse, wherever that is. A finger covers what it touches, so on a phone it moves the card itself.
  const follow = (event: Point<HTMLElement>) => {
    const around = deck.current?.getBoundingClientRect();
    if (event.pointerType !== "mouse" || !around || hold.isHeld()) return;
    const part = (at: number, middle: number, whole: number) => Math.max(-1, Math.min(1, (at - middle) / (whole / 2)));
    tilt.toward({
      x: part(event.clientX, around.x + around.width / 2, innerWidth * 0.8),
      y: part(event.clientY, around.y + around.height / 2, innerHeight),
    });
  };

  // A click on the dark around it closes it. Not every Safari knows the attribute for that.
  useEffect(() => {
    const around = dialog.current;
    const close = (event: MouseEvent) => (event.target === around || (event.target as Element).matches(".pick-table")) && around!.close();
    around?.addEventListener("click", close);
    return () => around?.removeEventListener("click", close);
  });
  useEffect(() => () => waits.current.forEach(clearTimeout), []);
  if (games.length < 2) return null;

  const stay = () => {
    waits.current.forEach(clearTimeout);
    setDeal((now) => now && { ...now, stayed: now.stayed ?? now.at });
  };
  const start = (event: Click<HTMLElement>) => {
    byKeyboard.current = event.detail === 0;
    // One without a cover shows its letters at once.
    const { cards, passing } = newDeck(games, { last: pick, isReady: (game) => !game.coverImageId || hasArrived(game.coverImageId) });
    const atOnce = passing === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches;
    const number = (deal?.number ?? 0) + 1;
    tilt.toward(null);
    // Now and not later: an empty dialog would take the focus itself, and there would be nothing to stop.
    flushSync(() => setDeal({ number, deck: cards, passing, at: atOnce ? passing : 0, stayed: atOnce ? passing : null, right: [] }));
    dialog.current!.showModal();
    focusOn(atOnce ? see.current : stop.current, byKeyboard.current);
    if (atOnce) return;
    let time = 0;
    waits.current = PAUSES.map((pause, index) =>
      setTimeout(() => setDeal((now) => now && { ...now, at: index + 1, stayed: index + 1 === passing ? passing : null }), (time += pause)),
    );
  };

  return (
    <>
      <button ref={opener} type="button" className="button pick-button" onClick={start}>
        {say.pickOne}
      </button>
      <dialog
        ref={dialog}
        className="pick"
        aria-label={say.forYou}
        onPointerMove={follow}
        onClose={() => {
          waits.current.forEach(clearTimeout);
          focusOn(opener.current, byKeyboard.current);
        }}
      >
        {deal && pick && (
          <div className="pick-table" data-dealing={stays ? undefined : ""}>
            {stays && pick.coverImageId && <div key={deal.at} className="pick-light" style={coverArt(pick.coverImageId)} />}
            {/* A tap on the flying cards keeps the one on top. Later a tap opens it, and a flick deals the next. */}
            <div
              ref={deck}
              className="deck"
              // Everything it does, the buttons do too.
              role="presentation"
              {...hold.handlers}
              onPointerDown={(event) => {
                if (stays) return hold.handlers.onPointerDown(event);
                stay();
                hold.spend();
              }}
              onClick={(event) => stays && !hold.isSpent() && (event.target as Element).closest('[data-depth="0"]') && event.detail > 0 && see.current?.click()}
            >
              {deal.deck.slice(0, deal.at + WAITING + 2).map((game, index) => {
                const depth = index - deal.at;
                return (
                  depth > -PASSING && (
                    <Card
                      key={`${deal.number} ${index}`}
                      game={game}
                      index={index}
                      depth={depth}
                      passes={index < deal.passing}
                      side={side}
                      tilt={tilt}
                      landed={deal.stayed !== null && index >= deal.stayed && depth <= 0}
                      way={deal.right.includes(index) ? "right" : "left"}
                    />
                  )
                );
              })}
            </div>
            <div className="pick-words" aria-live="polite">
              {stays && (
                <div key={deal.at}>
                  <h2>
                    <Name>{pick.name}</Name>
                  </h2>
                  <p>
                    <Sides game={pick} side={side} />
                  </p>
                  {pick.releaseLabel && <p className="pick-date">{saidDate(pick.releaseLabel)}</p>}
                </div>
              )}
            </div>
            <div className="pick-actions">
              {stays ? (
                <GameLink ref={see} game={pick} list="wall" hangs={() => document.querySelector<HTMLElement>(`.page:not([data-lies]) .wall [data-game="${pick.id}"] .tile`)} flies={top} className="button">
                  {say.seeIt}
                </GameLink>
              ) : (
                <button ref={stop} type="button" className="button" onClick={stay}>
                  {say.stop}
                </button>
              )}
              <button type="button" className="button quiet" onClick={() => next()} disabled={!stays}>
                <Icon name="again" />
                {say.somethingElse}
              </button>
            </div>
            <button type="button" className="close" aria-label={say.close} onClick={() => dialog.current!.close()}>
              <Icon name="close" />
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}

/**
 * Safari doesn't focus a button that is clicked, and then frames whatever
 * gets the focus next as if someone used the keyboard. So say which it was.
 */
function focusOn(target: HTMLElement | null, framed: boolean) {
  // The dialog may have focused it already, and a second time changes nothing.
  if (document.activeElement === target) target?.blur();
  target?.focus({ preventScroll: true, focusVisible: framed });
}

/** Without a number there is nothing to put on the corner, and the words say why. */
function hasNumber(game: GameCard, side: Side): boolean {
  return (side === "both" ? (game.combined ?? game.critics ?? game.players) : game[side]) !== null;
}

interface CardProps {
  game: GameCard;
  index: number;
  /** 0 lies on top, 1 waits behind it, and below 0 it has been thrown. */
  depth: number;
  passes: boolean;
  side: Side;
  tilt: Tilt;
  landed: boolean;
  way: "left" | "right";
}

/** A thick card: its edge is made of layers in its cover's own colors, so it is there from every direction. */
function Card({ game, index, depth, passes, side, tilt, landed, way }: CardProps) {
  const card = useRef<HTMLDivElement>(null);
  const onTop = depth === 0;
  useEffect(() => (onTop ? tilt.take(card.current!) : undefined), [onTop, tilt]);
  const scored = landed && hasNumber(game, side);
  useEffect(() => {
    if (!onTop || !scored) return;
    const impact = setTimeout(() => tilt.push({ x: -95, y: 75 }), IMPACT);
    return () => clearTimeout(impact);
  }, [onTop, scored, tilt]);
  const style = { ...coverArt(game.coverImageId, { sharp: true }), "--lean": `${((index * 37) % 5) - 2}deg`, zIndex: 20 - depth } as CSSProperties;
  return (
    <div ref={card} className="card" data-depth={Math.max(depth, -1)} data-way={way} data-landed={landed || undefined} style={style} aria-hidden="true">
      <div className="card-body">
        {Math.abs(depth) < 2 && EDGE_LAYERS.map((layer) => <i key={layer} style={{ "--layer": layer } as CSSProperties} />)}
        <div className="card-face">
          {passes && depth < 1 && !landed && hasArrived(game.coverImageId) ? (
            <span className="cover" />
          ) : (
            <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 60vw, 380px" first />
          )}
          <div className="card-shine" />
          <div className="card-rim">
            <div className="card-glint" />
          </div>
        </div>
        {scored && (
          <span className="card-score">
            <Score game={game} look="ring" side={side} />
            <Pixels effect="impact" />
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Lets someone take the card on top and throw it. It stays under the finger,
 * flies on as fast as it was let go, and comes back when it wasn't meant.
 */
function useHold(top: () => HTMLElement | null, tilt: Tilt, onThrow: (way: "left" | "right") => void) {
  const held = useRef<{ pointer: number; x: number; y: number; card: HTMLElement; path: { x: number; time: number }[]; moves: boolean } | null>(null);
  /** This press has moved or stopped the cards, so the click at its end opens nothing. */
  const spent = useRef(false);

  const letGo = (event: Point<HTMLElement>, meant: boolean) => {
    const now = held.current;
    if (now?.pointer !== event.pointerId) return;
    held.current = null;
    if (!now.moves) return;
    const { card } = now;
    const across = event.clientX - now.x;
    const first = now.path.find(({ time }) => event.timeStamp - time < 90) ?? now.path.at(-1)!;
    const speed = (event.clientX - first.x) / Math.max(8, event.timeStamp - first.time);
    const thrown = meant && (Math.abs(across) > card.offsetWidth * FAR || (Math.abs(speed) > FAST && speed * across > 0));
    const flight = (card.offsetWidth * 1.5 - Math.abs(across)) / Math.max(Math.abs(speed), 0.5);
    card.style.setProperty("--flight", `${Math.round(Math.max(200, Math.min(420, flight)))}ms`);
    delete card.dataset.held;
    card.style.translate = card.style.rotate = "";
    tilt.toward(null);
    if (thrown) onThrow(across > 0 ? "right" : "left");
  };

  const handlers = {
    onPointerDown(event: Point<HTMLElement>) {
      spent.current = false;
      const card = top();
      if (held.current || !event.isPrimary || event.button !== 0 || !card?.contains(event.target as Node)) return;
      held.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, card, path: [{ x: event.clientX, time: event.timeStamp }], moves: false };
    },
    onPointerMove(event: Point<HTMLElement>) {
      const now = held.current;
      if (now?.pointer !== event.pointerId) return;
      const [x, y] = [event.clientX - now.x, event.clientY - now.y];
      if (!now.moves) {
        if (Math.abs(x) < 7) return;
        now.moves = spent.current = true;
        now.card.dataset.held = "";
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      now.path.push({ x: event.clientX, time: event.timeStamp });
      if (now.path.length > 12) now.path.shift();
      now.card.style.translate = `${x}px ${y * 0.4}px`;
      now.card.style.rotate = `${(x * 0.045).toFixed(2)}deg`;
      tilt.toward({ x: Math.max(-1, Math.min(1, x / 150)), y: Math.max(-1, Math.min(1, y / 220)) });
    },
    onPointerUp: (event: Point<HTMLElement>) => letGo(event, true),
    onPointerCancel: (event: Point<HTMLElement>) => letGo(event, false),
    // Firefox would drag the picture instead of the card.
    onDragStart: (event: { preventDefault(): void }) => event.preventDefault(),
  };
  return { handlers, isHeld: () => held.current?.moves ?? false, isSpent: () => spent.current, spend: () => void (spent.current = true) };
}
