import type { ReactNode } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { isLastOpened, markOpened } from "../wall/opening.ts";
import { Cover } from "./cover";
import { Score } from "./score";

/** Games in short rows, where they are a side matter and a wall would shout. */
export function Strip<Game extends GameCard>({ games, note }: { games: Game[]; note?: (game: Game) => ReactNode }) {
  return (
    <ul className="strip">
      {games.map((game) => (
        <li key={game.id}>
          <Link
            to={gamePath(game)}
            viewTransition
            data-opened={isLastOpened(game.id) || undefined}
            onClick={(event) => markOpened(event.currentTarget, game.id)}
          >
            <Cover imageId={game.coverImageId} name={game.name} sizes="60px" />
            <span className="strip-words">
              <span className="game-name">{game.name}</span>
              <small>
                {game.releaseYear ?? "No date yet"}
                {note?.(game)}
              </small>
              <Score game={game} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
