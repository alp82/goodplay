import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { markOpened } from "../wall/opening.ts";
import { Cover, coverAddress } from "./cover";
import { Icon } from "./icons";
import { Name } from "./name";
import { Pixels } from "./pixels";
import { Score, Sides } from "./score";

/** How many covers run past before one stays. */
const PASSING = 14;
const RUN = 1_500;
/** Fast off, long out: the last covers pass slowly enough to hope for each. */
const EASE_REEL = "cubic-bezier(0.22, 0.72, 0.3, 1)";

/**
 * For everyone who can't decide: the covers on this wall run past and one
 * stays. It only picks what is on the page, so the filters count.
 */
export function PickOne({ games }: { games: GameCard[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const reel = useRef<HTMLDivElement>(null);
  const see = useRef<HTMLAnchorElement>(null);
  const [round, setRound] = useState<{ number: number; covers: GameCard[]; landed: boolean } | null>(null);
  const landed = round?.landed ?? false;
  // The button that stopped the covers is gone, so the keyboard goes on at the link in its place.
  useEffect(() => {
    if (landed && !dialog.current!.contains(document.querySelector(".pick :focus"))) see.current!.focus();
  }, [landed]);
  // A click on the dark around it closes it. Not every Safari knows the attribute for that.
  useEffect(() => {
    const around = dialog.current;
    const close = (event: MouseEvent) => event.target === around && around!.close();
    around?.addEventListener("click", close);
    return () => around?.removeEventListener("click", close);
  });
  if (games.length < 2) return null;

  const run = () => {
    const last = round?.covers.at(-1);
    const covers = draw(games, last);
    const number = (round?.number ?? 0) + 1;
    setRound({ number, covers, landed: false });
    if (!dialog.current!.open) dialog.current!.showModal();
    // After React has put the covers in.
    requestAnimationFrame(() => {
      const strip = reel.current!;
      const land = () => setRound((now) => (now?.number === number ? { ...now, landed: true } : now));
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return land();
      const passing = strip.animate(
        [{ transform: "translateY(0)" }, { transform: `translateY(${(-100 * (covers.length - 1)) / covers.length}%)` }],
        { duration: RUN, easing: EASE_REEL, fill: "backwards" },
      );
      passing.onfinish = land;
    });
  };
  const skip = () => reel.current?.getAnimations().forEach((animation) => animation.finish());
  const pick = round?.covers.at(-1);

  return (
    <>
      <button type="button" className="button pick-button" onClick={run}>
        Pick one for me
      </button>
      <dialog
        ref={dialog}
        className="pick"
        aria-label="A game for you"
        onClose={() => reel.current?.getAnimations().forEach((animation) => animation.cancel())}
      >
        {round && pick && (
          <div className="pick-card" data-landed={round.landed || undefined}>
            {round.landed && pick.coverImageId && (
              <div className="pick-light" style={{ "--art": `url(${coverAddress(pick.coverImageId)})` } as CSSProperties} />
            )}
            {/* A tap on the running covers ends the wait. */}
            <div className="reel" onPointerDown={skip}>
              <div ref={reel} key={round.number} className="reel-strip" style={{ "--count": round.covers.length } as CSSProperties}>
                {round.covers.map((game, index) => (
                  <PickCover key={`${round.number} ${index}`} game={game} />
                ))}
              </div>
            </div>
            <div className="pick-words" aria-live="polite">
              {round.landed && (
                <>
                  <span className="pick-score">
                    <Score game={pick} look="ring" />
                    <Pixels effect="burst" />
                  </span>
                  <h2>
                    <Name>{pick.name}</Name>
                  </h2>
                  <p>
                    <Sides game={pick} />
                  </p>
                </>
              )}
            </div>
            <div className="pick-actions">
              {round.landed ? (
                <Link
                  ref={see}
                  to={gamePath(pick)}
                  viewTransition
                  className="button"
                  onClick={() => markOpened(reel.current!.querySelector<HTMLElement>(".reel-cover:last-child")!, "wall", pick.id)}
                >
                  See this game
                </Link>
              ) : (
                <button type="button" className="button" onClick={skip}>
                  Stop
                </button>
              )}
              <button type="button" className="button quiet" onClick={run} disabled={!round.landed}>
                <Icon name="again" />
                Another one
              </button>
            </div>
            <button type="button" className="close" aria-label="Close" onClick={() => dialog.current!.close()}>
              <Icon name="close" />
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}

function PickCover({ game }: { game: GameCard }) {
  const style = game.coverImageId ? ({ "--art": `url(${coverAddress(game.coverImageId)})` } as CSSProperties) : undefined;
  return (
    <div className="reel-cover" style={style}>
      <Cover imageId={game.coverImageId} name={game.name} sizes="360px" first />
    </div>
  );
}

/** Random covers to run past, never the same twice in a row, and never the last pick again. */
function draw(games: GameCard[], last: GameCard | undefined): GameCard[] {
  const covers: GameCard[] = last ? [last] : [];
  while (covers.length < PASSING) {
    const next = games[Math.floor(Math.random() * games.length)]!;
    if (next.id === covers.at(-1)?.id) continue;
    if (covers.length === PASSING - 1 && next.id === last?.id && games.length > 2) continue;
    covers.push(next);
  }
  return covers;
}
