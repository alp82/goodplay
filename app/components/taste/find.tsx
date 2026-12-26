import { type FocusEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { EMPTY_FORM } from "../../../core/taste/verdicts.ts";
import type { Answers } from "../../routes/taste";
import { askOnce } from "../../taste/ask.ts";
import { useTaste } from "../../taste/store.ts";
import { SAYS } from "../../taste/words.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { Failed } from "./failed";

/** So long somebody has to stop typing before the server is asked, in milliseconds. */
const PAUSE = 90;

/** For a loved game that doesn't lie on the table: somebody types a few letters of its name and takes it. */
export function FindGame({ onPick }: { onPick: (game: Pick<GameCard, "id" | "name" | "coverImageId">) => void }) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const around = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const status = useId();
  const { verdicts } = useTaste();
  const [data, setData] = useState<Answers["named"] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const typed = text.trim();
  // A name that somebody types here is one that they are about to say something about, so it stands in no address.
  useEffect(() => {
    if (typed.length < 2 || failed === typed) return;
    const stop = new AbortController();
    const wait = setTimeout(() => askOnce("named", EMPTY_FORM, { text: typed }, stop.signal).then(
      (answer) => !stop.signal.aborted && setData(answer),
      () => !stop.signal.aborted && setFailed(typed),
    ), PAUSE);
    return () => {
      clearTimeout(wait);
      stop.abort();
    };
  }, [typed, failed]);

  const games = data?.text === typed ? data.games : [];
  const shown = open && typed.length >= 2;
  const take = (game: (typeof games)[number] | undefined) => {
    if (!game || input.current?.value.trim() !== typed) return;
    onPick(game);
    setText("");
    input.current!.focus();
  };
  const again = () => {
    input.current?.focus();
    setFailed(null);
  };
  const leave = (event: FocusEvent) => setOpen(around.current!.contains(event.relatedTarget));
  const press = (event: KeyboardEvent) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && rows.length > 0) {
      event.preventDefault();
      const next = at + (event.key === "ArrowDown" ? 1 : -1);
      (next < -1 ? rows.at(-1)! : (rows[next] ?? input.current!)).focus();
    } else if (event.key === "Escape") {
      setText("");
      input.current!.focus();
    } else if (at < 0 && event.key === "Enter") {
      event.preventDefault();
      take(games[0]);
    }
  };

  return (
    <div className="find-game" ref={around}>
      <Icon name="heart" />
      <input
        ref={input}
        value={text}
        onChange={(event) => {
          setFailed(null);
          if (event.target.value.trim() !== typed) setData(null);
          setText(event.target.value);
          setOpen(true);
        }}
        onKeyDown={press}
        onFocus={() => setOpen(true)}
        onBlur={leave}
        placeholder={verdicts.size > 0 ? "Add another game" : "Add a game"}
        aria-label="The name of a game"
        aria-describedby={status}
        autoComplete="off"
        spellCheck={false}
        maxLength={100}
        enterKeyHint="done"
        data-stop=""
      />
      <output id={status} className="visually-hidden">
        {shown && games[0] && `${games.length} ${games.length === 1 ? "game" : "games"} below. Enter takes ${games[0].name}.`}
      </output>
      {shown && (
        <ul ref={list} className="found" aria-label="Games with this name">
          {games.map((game) => {
            const said = verdicts.get(game.id);
            return (
              <li key={game.id}>
                <button
                  type="button"
                  onKeyDown={press}
                  onBlur={leave}
                  // The field keeps the focus, and with it a phone keeps its keyboard.
                  onPointerDown={(event) => event.preventDefault()}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => take(game)}
                  data-stop=""
                >
                  <span className="found-cover">{game.coverImageId && <SmallCover imageId={game.coverImageId} width={36} height={48} />}</span>
                  <span className="found-text">
                    {(said || !game.known) && <small>{said ? `you said: ${SAYS[said].text.toLowerCase()}` : "nobody has described it yet"}</small>}
                    <b>
                      <Name>{game.name}</Name> {game.releaseYear && <i>{game.releaseYear}</i>}
                    </b>
                  </span>
                </button>
              </li>
            );
          })}
          {failed === typed ? (
            <li>
              <Failed onBlur={leave} answer={{ failed: true, again }}>The games</Failed>
            </li>
          ) : games.length === 0 && <li className="found-none">{data?.text === typed ? "No game with this name." : "Looking …"}</li>}
        </ul>
      )}
    </div>
  );
}
