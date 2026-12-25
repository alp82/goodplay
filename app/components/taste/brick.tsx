import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { gamePath } from "../../../core/catalog/names.ts";
import { withSide } from "../../../core/catalog/query.ts";
import type { GameCard } from "../../../core/catalog/search.ts";
import { isLong } from "../../wall/caption.ts";
import { isLastOpened, markOpened } from "../../wall/opening.ts";
import { Cover, coverArt } from "../cover";
import { Corners } from "../../corners/corners";
import { Name } from "../name";
import { useSide } from "../side";
import { outOfTheShelf } from "./flight.ts";

/** The name below a cover at the start. */
export function CoverName({ name }: { name: string }) {
  return (
    <span className="caption">
      <span className="caption-words">
        <span className="game-name" data-long={isLong(name) || undefined} title={name}>
          <Name>{name}</Name>
        </span>
      </span>
    </span>
  );
}

/** How wide the small covers are, as in the `sizes` of an image. */
const SMALL = "(max-width: 760px) 31vw, 180px";

interface BrickProps {
  /** Its name is empty while only the cover is known. */
  game: Pick<GameCard, "id" | "name" | "slug" | "coverImageId">;
  /** Which of the piles it lies in. */
  pile: string;
  /** How wide a browser shows it, where it is a large one. */
  sizes?: string | undefined;
  /** How a game for somebody got to its place, and which one that is. The first ones come all at once, with the third loved game and out of it. */
  came?: "already" | "first" | "later";
  at?: number;
  "data-off"?: boolean | undefined;
}

/** A game at the start that leads to its page and is answered like any other cover. */
export function Brick({ game, pile, sizes = SMALL, came: now, at: place = 0, ...marks }: BrickProps) {
  const side = useSide();
  const { id, name, coverImageId } = game;
  const tile = useRef<HTMLAnchorElement>(null);
  const [[came, at]] = useState([now, place] as const);
  useLayoutEffect(() => (came === "first" ? outOfTheShelf(tile.current!, at) : undefined), [came, at]);
  return (
    <li className="brick" data-game={id} data-size={1} style={coverArt(coverImageId) as CSSProperties} data-came={came} {...marks}>
      <Link ref={tile} to={withSide(gamePath(game), side)} viewTransition className="tile" data-opened={isLastOpened(pile, id) || undefined} onClick={(event) => markOpened(event.currentTarget, pile, id)}>
        <Cover imageId={coverImageId} name={name} sizes={sizes} first={came !== undefined} />
        <CoverName name={name} />
      </Link>
      {name && <Corners game={game} />}
    </li>
  );
}
