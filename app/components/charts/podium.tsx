import { words } from "../../computer/hint.ts";
import type { Hint } from "../../computer/stand-in.ts";
import type { ReactNode } from "react";
import { type Side } from "../../../core/catalog/query.ts";
import type { GameCard } from "../../../core/catalog/search.ts";
import { GameLink } from "../../back/game-link";
import { Corners } from "../../corners/corners";
import { Cover } from "../cover";
import { Name } from "../name";
import { Score, Sides } from "../score";

/** So many stand on it. */
export const PODIUM = 5;
const LIST = "podium";

interface PodiumProps {
  games: GameCard[];
  side: Side;
  /** Something lies over its cover, because that would give a story away. */
  isShut: ((game: GameCard) => boolean) | undefined;
  veil: ((game: GameCard) => ReactNode) | undefined;
}

/** The first games of a chart, each larger than the next. */
export function Podium({ games, side, isShut, veil }: PodiumProps) {
  return (
    <ol className="podium">
      {games.map((game, at) => <First key={game.id} game={game} place={at + 1} side={side} hasCorners={!isShut?.(game)} veil={veil?.(game)} />)}
    </ol>
  );
}

function First({ game, place, side, hasCorners, veil }: { game: GameCard & { hint?: Hint }; place: number; side: Side; hasCorners: boolean; veil: ReactNode }) {
  return (
    <li data-game={game.id}>
      <GameLink game={game} list={LIST} className="tile">
        <Cover imageId={game.coverImageId} name={game.name} sizes={place === 1 ? "(max-width: 760px) 56vw, 26vw" : "(max-width: 760px) 46vw, 18vw"} first />
        <span className="caption">
          <b className="podium-place">{place}</b>
          <span>
            <strong><Name>{game.name}</Name> <small>{game.releaseYear}</small></strong>
            {import.meta.env.DEV && game.hint !== undefined && <span className="pc-caption">{words(game.hint)}</span>}
            {place === 1 && <Sides game={game} side={side} />}
          </span>
          <Score game={game} side={side} look="ring" />
        </span>
      </GameLink>
      {veil}
      {hasCorners && <Corners game={game} />}
    </li>
  );
}

/** Where a game stands in its chart. */
export const Place = ({ at }: { at: number }) => <b className="place">{at}</b>;
