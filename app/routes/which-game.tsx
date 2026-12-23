import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import { data, Link, redirect } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { readSide, withSide } from "../../core/catalog/query.ts";
import { Cover } from "../components/cover";
import { isTouched, watchTouch } from "../components/feel/flow";
import { PlayCard } from "../components/feel/play-card";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { PageHead } from "../components/page-head";
import { Pixels } from "../components/pixels";
import { useSide } from "../components/side";
import { sql } from "../database.server";
import { canGuess, findRiddle, type Riddle, type RiddleGame } from "../feel/riddle.server.ts";
import { guess, guessPath, keepPlay, newDeck, noteResult, type Play, readPlay, readRound, type Round as RoundName, START, turnOver } from "../feel/rounds.ts";
import { useIsHere } from "../taste/store.ts";
import { withItsNumber } from "../wall/caption.ts";
import type { CoverSize } from "../wall/cover-size.ts";
import { longestPiece } from "../wall/letters.ts";
import { isLastOpened, markOpened } from "../wall/opening.ts";
import type { Route } from "./+types/which-game";
import "../which-game.css";

export async function loader({ url }: Route.LoaderArgs) {
  const [side, asked] = [readSide(url.searchParams), readRound(url.searchParams)];
  const found = (await canGuess(sql)) ? await findRiddle(sql, asked ?? newDeck()) : null;
  // A deck ends some time, and then there is another one.
  if (!found) throw asked ? redirect(guessPath(side)) : data(null, { status: 404 });
  if (asked?.number !== found.round.number) throw redirect(guessPath(side, found.round));
  return found;
}

export default function WhichGame({ loaderData: { round, riddle } }: Route.ComponentProps) {
  useEffect(watchTouch, []);
  return (
    <>
      {/* One address for all rounds, or search engines would keep them without end. */}
      <PageHead title="Which game is it?" description="Six cards say how a well-known game feels, and five covers hang below them. The fewer cards you need, the better." path="/which-game" />
      <Round key={`${round.deck} ${round.number}`} round={round} riddle={riddle} />
    </>
  );
}

/** Six cards about one game. Somebody turns them over until they know which one it is. */
function Round({ round, riddle: { cards, games, answer } }: { round: RoundName; riddle: Riddle }) {
  const side = useSide();
  const isHere = useIsHere();
  const before = useMemo(() => (isHere ? readPlay(round) : null), [isHere, round]);
  const [now, setNow] = useState<Play | null>(null);
  const [best, setBest] = useState<number | null>(null);
  const play = now ?? before ?? START;
  const { up, wrong, isFound } = play;
  const go = (next: Play) => {
    if (next === play) return;
    setNow(next);
    keepPlay(round, next);
  };
  const choose = (id: number) => {
    const next = guess(play, cards.length, id, answer);
    if (next.isFound && !isFound) setBest(noteResult(up.length));
    go(next);
  };
  const right = useRef<HTMLAnchorElement>(null);
  const further = useRef<HTMLAnchorElement>(null);
  const isNews = now?.isFound === true;
  useEffect(() => {
    // The cover that was pressed is a link now, so the keyboard goes on here.
    if (isNews && !isTouched()) further.current!.focus({ preventScroll: true });
  }, [isNews]);
  const game = games[games.findIndex(({ id }) => id === answer)]!;
  const missed = games.find(({ id }) => id === now?.wrong.at(-1));
  /** Once it is found, the other cards turn over by themselves. */
  const order = isFound ? [...up, ...cards.map((_, place) => place).filter((place) => !up.includes(place))] : up;
  const open = () => markOpened(right.current!, LIST, answer);
  return (
    <main id="content" className="guess" data-found={isFound ? (isNews ? "now" : "before") : undefined} data-still={before !== null || undefined}>
      <h1 aria-live="polite">{isFound ? <Name>{game.name}</Name> : "Which game is it?"}</h1>
      <output className="visually-hidden">
        {!isFound && missed && `Not ${missed.name}. `}
        {!isFound && now && cards[up.length - 1]!.text}
      </output>
      <ul className="play-cards">
        {cards.map((card, place) => {
          const turned = order.indexOf(place);
          return (
            <PlayCard
              key={card.key}
              word={turned < 0 ? null : cards[turned]!}
              place={place}
              after={Math.max(0, turned - up.length + 1)}
              still={before !== null && (before.isFound || before.up.includes(place))}
              onTurn={() => go(turnOver(play, cards.length, place))}
            />
          );
        })}
      </ul>
      <div className="guess-next">
        {isFound ? (
          <>
            <p>{resultText(up.length, best)}</p>
            <Link ref={further} to={guessPath(side, { ...round, number: round.number + 1 })} className="button" replace rel="nofollow" data-stop="">
              Next game
              <Icon name="next" />
            </Link>
            <Link to={withSide(gamePath(game), side)} className="button quiet" viewTransition onClick={open} data-stop="">
              See this game
            </Link>
          </>
        ) : (
          up.length < cards.length && (
            <button type="button" className="button quiet" onClick={() => go(turnOver(play, cards.length))} data-stop="">
              <Icon name="plus" />
              Another card
            </button>
          )
        )}
      </div>
      <ul className="guess-games">
        {games.map((one, index) => {
          const isRight = isFound && one.id === answer;
          return (
            <li key={one.id} style={{ "--index": index } as CSSProperties} data-wrong={wrong.includes(one.id) || undefined} data-right={isRight || undefined} data-still={before?.wrong.includes(one.id) || undefined}>
              {isRight ? (
                <Link ref={right} to={withSide(gamePath(one), side)} viewTransition data-opened={isLastOpened(LIST, one.id) || undefined} onClick={open} data-stop="">
                  <Choice game={one} />
                </Link>
              ) : (
                <button type="button" onClick={() => choose(one.id)} aria-disabled={isFound || wrong.includes(one.id) || undefined} data-stop="">
                  <Choice game={one} />
                </button>
              )}
              {isRight && isNews && <Pixels effect="burst" strength={sparksFor(up.length)} />}
            </li>
          );
        })}
      </ul>
    </main>
  );
}

const LIST = "guess";

function Choice({ game }: { game: RiddleGame }) {
  return (
    <>
      <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 20vw, 220px" first />
      <span className="guess-name" style={{ "--letters": longestPiece(withItsNumber(game.name)).toFixed(1) } as CSSProperties}>
        <Name title>{game.name}</Name> {game.releaseYear && <small className="game-year">{game.releaseYear}</small>}
      </span>
    </>
  );
}

function resultText(cards: number, best: number | null): string {
  const found = `Found with ${cards} ${cards === 1 ? "card" : "cards"}`;
  if (best === null) return found;
  return cards < best ? `${found}, your best so far` : `${found}. Your best: ${best}`;
}

/** The fewer cards, the more it sparks, as for a better score. */
const sparksFor = (cards: number) => Math.min(4, Math.max(1, 6 - cards)) as CoverSize;
