import type { ReactNode } from "react";
import type { GameCard } from "../../core/catalog/search.ts";
import { GameLink } from "../back/game-link";
import { Cover } from "./cover";
import { Name } from "./name";
import { Score, Sides } from "./score";
import { useSide } from "./side";
import { both } from "../../core/language.ts";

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
          <GameLink game={game} list={name}>
            <Cover imageId={game.coverImageId} name={game.name} sizes={large ? "96px" : "60px"} />
            <span className="strip-words">
              <span className="game-name">
                <Name>{game.name}</Name>
              </span>
              <small>
                {game.releaseYear ?? both("No date yet", "Noch kein Termin")}
                {note?.(game)}
              </small>
              {large ? <Sides game={game} side={side} /> : <Score game={game} />}
            </span>
            {large && <Score game={game} side={side} look="ring" />}
          </GameLink>
        </li>
      ))}
    </ul>
  );
}
