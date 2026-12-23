import type { MouseEvent } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { type Side, withSide } from "../../core/catalog/query.ts";
import type { loader } from "../routes/games-named";
import { coverAddress } from "./cover";
import { useAnswer } from "./feel/use-answer.ts";
import { Icon } from "./icons";
import { Name } from "./name";
import { Score } from "./score";
import "../found.css";

/** So long somebody has to stop typing before the server is asked, in milliseconds. A search costs it as much as five pages. */
const PAUSE = 160;

/** Safari gives a pressed button no focus, so the list would be gone before the press counts. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** The games that somebody may mean, each with its score: often that is all they came for. */
export default function GamesNamed({ typed, side }: { typed: string; side: Side }) {
  const text = typed.trim();
  const answer = useAnswer<Awaited<ReturnType<typeof loader>>>(text.length < 2 ? null : `/games/named?q=${encodeURIComponent(text)}`, PAUSE);
  const { games, total, more } = (text.length >= 2 && answer) || { games: [], total: 0, more: false };
  return (
    <>
      <output className="visually-hidden">{games.length > 0 && `${games.length} ${games.length === 1 ? "game" : "games"} below`}</output>
      {games.length > 0 && (
        <ul className="found" aria-label="Games with this name">
          {games.map((game) => (
            <li key={game.id}>
              <Link to={withSide(gamePath(game), side)} onMouseDown={keepFocus}>
                <span className="found-cover">{game.coverImageId && <img src={coverAddress(game.coverImageId)} alt="" width={36} height={48} />}</span>
                <span className="found-text">
                  <b>
                    <Name>{game.name}</Name> {game.releaseYear && <i>{game.releaseYear}</i>}
                  </b>
                </span>
                <Score game={game} side={side} />
              </Link>
            </li>
          ))}
          {total > games.length && (
            <li>
              <button type="submit" className="found-all" onMouseDown={keepFocus}>
                {more ? "More games" : `All ${total.toLocaleString("en")} games`}
                <Icon name="next" />
              </button>
            </li>
          )}
        </ul>
      )}
    </>
  );
}
