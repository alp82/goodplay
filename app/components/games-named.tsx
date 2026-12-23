import { type MouseEvent, type RefObject, useEffect, useState } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { type Side, withSide } from "../../core/catalog/query.ts";
import type { loader } from "../routes/games-named";
import { coverAddress } from "./cover";
import { useAnswer } from "./feel/use-answer.ts";
import { Icon } from "./icons";
import { Name } from "./name";
import { Score } from "./score";
import "../games-named.css";

/** So long somebody has to stop typing before the server is asked, in milliseconds. A search costs it as much as five pages. */
const PAUSE = 160;

/** Safari gives a pressed button no focus, so the list would be gone before the press counts. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** The games that somebody may mean, each with its score: often that is all they came for. */
export default function GamesNamed({ input, side }: { input: RefObject<HTMLInputElement | null>; side: Side }) {
  const typed = useTyped(input);
  const { answer } = useAnswer<Awaited<ReturnType<typeof loader>>>(typed.length < 2 ? null : `/games/named?q=${encodeURIComponent(typed)}`, PAUSE);
  const { games, total, more } = (typed.length >= 2 && answer) || { games: [], total: 0, more: false };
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

/** What somebody types, and nothing once they leave or have what they want. */
function useTyped(input: RefObject<HTMLInputElement | null>): string {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    const field = input.current;
    const form = field?.form;
    if (!form) return;
    const read = () => setTyped(field.value.trim());
    const close = () => setTyped("");
    const leave = (event: FocusEvent) => {
      if (!form.contains(event.relatedTarget as Node | null)) close();
    };
    /** The arrow keys go from the field into the list and back. */
    const press = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        field.focus();
      }
      const rows = [...form.querySelectorAll<HTMLElement>(".found :is(a, button)")];
      const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
      if (!step || rows.length === 0) return;
      event.preventDefault();
      const next = rows.indexOf(document.activeElement as HTMLElement) + step;
      (next < -1 ? rows.at(-1)! : (rows[next] ?? field)).focus();
    };
    // Somebody may have typed before all this was here.
    if (field.value !== field.defaultValue) read();
    const used = new AbortController();
    const { signal } = used;
    form.addEventListener("input", read, { signal });
    // Not at once, because the router still asks the button for its form.
    form.addEventListener("submit", () => setTimeout(close), { signal });
    form.addEventListener("focusout", leave, { signal });
    form.addEventListener("keydown", press, { signal });
    return () => used.abort();
  }, [input]);
  return typed;
}
