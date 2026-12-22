import type { ReactNode } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { Score } from "./score";

/** IGDB's covers are 3:4. "cover_big" is 264 pixels wide, "_2x" twice that. */
export function Cover({ imageId, large = false }: { imageId: string | null; large?: boolean }) {
  if (!imageId) return <span className="cover cover-missing">No cover</span>;
  const address = (size: string) => `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;
  return (
    <img
      className="cover"
      src={address("cover_big")}
      srcSet={`${address("cover_big")} 1x, ${address("cover_big_2x")} 2x`}
      width={264}
      height={352}
      // The game's name stands right beside it.
      alt=""
      loading={large ? "eager" : "lazy"}
    />
  );
}

export function GameList<Game extends GameCard>({ games, note }: { games: Game[]; note?: (game: Game) => ReactNode }) {
  return (
    <ul className="game-list">
      {games.map((game) => (
        <li key={game.id} className="game-card">
          <Link to={gamePath(game)}>
            <Cover imageId={game.coverImageId} />
            <span className="game-name">{game.name}</span>
          </Link>
          <span className="game-year">{game.releaseYear ?? "No date yet"}</span>
          <Score game={game} />
          {note?.(game)}
        </li>
      ))}
    </ul>
  );
}
