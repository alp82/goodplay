import type { CSSProperties } from "react";
import { Link } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { GameLink } from "../back/game-link";
import { Cover, SmallCover } from "./cover";
import { Name } from "./name";
import { Score } from "./score";
import { useSide } from "./side";

const MOST = 5;

/** Games were found, but none of them has a place on the planet. They stand before it. */
export function Unplaced({ games }: { games: GameCard[] }) {
  const side = useSide();
  return (
    <ul className="unplaced" style={{ "--many": Math.min(MOST, games.length) } as CSSProperties}>
      {games.slice(0, MOST).map((game) => (
        <li key={game.id}>
          <GameLink game={game} list="unplaced">
            <Cover imageId={game.coverImageId} name={game.name} sizes="300px" />
            <strong><Name>{game.name}</Name></strong>
            <span>{game.releaseYear} <Score game={game} side={side} /></span>
          </GameLink>
        </li>
      ))}
    </ul>
  );
}

/** The game that was named has no place, while others that were found have one. It stands beside the planet. */
export function Named({ game }: { game: GameCard }) {
  const side = useSide();
  return (
    <GameLink game={game} list="named" className="named">
      {game.coverImageId && <SmallCover imageId={game.coverImageId} width={48} height={64} />}
      <span>
        <strong><Name>{game.name}</Name></strong>
        <span>{game.releaseYear} <Score game={game} side={side} /></span>
      </span>
    </GameLink>
  );
}

/** The one thing that can end in nothing: words that no game knows, with nothing left to leave out. */
export function Nothing({ text }: { text: string }) {
  const side = useSide();
  return (
    <div className="unplaced nothing">
      <p>{text ? "We know no game like that" : "No game is all of that"}</p>
      <Link to={withSide("/games", side)} className="button">All games</Link>
    </div>
  );
}
