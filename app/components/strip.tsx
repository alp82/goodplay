import type { ReactNode } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { isLastOpened, markOpened } from "../wall/opening.ts";
import { Cover } from "./cover";
import { Name } from "./name";
import { Score, Sides } from "./score";
import { useSide } from "./side";

interface StripProps<Game extends GameCard> {
  games: Game[];
  /** Tells the lists of a page apart. */
  name: string;
  note?: (game: Game) => ReactNode;
  /** The score is what this list is about, so it stands in front and large. */
  large?: boolean;
}

/** Games in short rows, where they are a side matter and a wall would shout. */
export function Strip<Game extends GameCard>({ games, name, note, large = false }: StripProps<Game>) {
  const side = useSide();
  return (
    <ul className="strip" data-large={large || undefined}>
      {games.map((game) => (
        <li key={game.id}>
          <Link
            to={withSide(gamePath(game), side)}
            viewTransition
            data-opened={isLastOpened(name, game.id) || undefined}
            onClick={(event) => markOpened(event.currentTarget, name, game.id)}
          >
            <Cover imageId={game.coverImageId} name={game.name} sizes={large ? "96px" : "60px"} />
            <span className="strip-words">
              <span className="game-name">
                <Name>{game.name}</Name>
              </span>
              <small>
                {game.releaseYear ?? "No date yet"}
                {note?.(game)}
              </small>
              {large ? <Sides game={game} side={side} /> : <Score game={game} />}
            </span>
            {large && <Score game={game} side={side} look="ring" />}
          </Link>
        </li>
      ))}
    </ul>
  );
}
