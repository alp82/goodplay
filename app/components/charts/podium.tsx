import type { ReactNode } from "react";
import { Link } from "react-router";
import { gamePath } from "../../../core/catalog/names.ts";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import type { GameCard } from "../../../core/catalog/search.ts";
import { isLastOpened, markOpened } from "../../wall/opening.ts";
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

function First({ game, place, side, hasCorners, veil }: { game: GameCard; place: number; side: Side; hasCorners: boolean; veil: ReactNode }) {
  return (
    <li data-game={game.id}>
      <Link to={withSide(gamePath(game), side)} viewTransition className="tile" data-opened={isLastOpened(LIST, game.id) || undefined} onClick={({ currentTarget }) => markOpened(currentTarget, LIST, game.id)}>
        <Cover imageId={game.coverImageId} name={game.name} sizes={place === 1 ? "(max-width: 760px) 56vw, 26vw" : "(max-width: 760px) 46vw, 18vw"} first />
        <span className="caption">
          <b className="podium-place">{place}</b>
          <span>
            <strong><Name>{game.name}</Name> <small>{game.releaseYear}</small></strong>
            {place === 1 && <Sides game={game} side={side} />}
          </span>
          <Score game={game} side={side} look="ring" />
        </span>
      </Link>
      {veil}
      {hasCorners && <Corners game={game} />}
    </li>
  );
}

/** Where a game stands in its chart. */
export const Place = ({ at }: { at: number }) => <b className="place">{at}</b>;
