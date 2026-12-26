import type { CSSProperties } from "react";
import { Link } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { GameLink } from "../back/game-link";
import { Cover, SmallCover } from "./cover";
import { Icon } from "./icons";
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

/** Nothing fits. `without` takes away what was asked for last, where that can help. */
export function Nothing({ text, without = null }: { text: string; without?: { text: string; go: () => void } | null }) {
  const side = useSide();
  return (
    <div className="unplaced nothing">
      <p>{text ? "We know no game like that" : "No game is all of that"}</p>
      {without && (
        <button type="button" className="pill" onClick={without.go}>
          <Icon name="close" />
          <span className="visually-hidden">Without </span>
          {without.text}
        </button>
      )}
      <Link to={withSide("/games", side)} className="button">All games</Link>
    </div>
  );
}
