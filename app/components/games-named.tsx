import { type MouseEvent, type RefObject, useEffect, useEffectEvent, useState } from "react";
import { useNavigate } from "react-router";
import { type Side, withSide } from "../../core/catalog/query.ts";
import { nameAt } from "../back/beside.ts";
import { GameLink, useOpens } from "../back/game-link";
import { noteEvent } from "../insight.ts";
import type { loader } from "../routes/games-named";
import { SmallCover } from "./cover";
import { staysHere } from "./feel/press.ts";
import { ask, useAnswer } from "./feel/use-answer.ts";
import { Icon } from "./icons";
import { Name } from "./name";
import { Score } from "./score";
import "../games-named.css";
import * as say from "../texts/lists.ts";
import * as frameSay from "../texts/frame.tsx";

/** So long somebody has to stop typing before the server is asked, in milliseconds. A search costs it as much as five pages. */
const PAUSE = 160;

/** Safari gives a pressed button no focus, so the list would be gone before the press counts. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/** Somebody has what they want, also where the next page is the one that they are on. */
function leave(field: HTMLInputElement | null): void {
  if (field) field.value = "";
  (document.activeElement as HTMLElement).blur();
}

type Answer = Awaited<ReturnType<typeof loader>>;
const pathFor = (text: string) => `/games/named?q=${encodeURIComponent(text)}`;

/** The games that somebody may mean, each with its score: often that is all they came for. Enter goes to the first one. */
export default function GamesNamed({ input, side }: { input: RefObject<HTMLInputElement | null>; side: Side }) {
  const typed = useTyped(input);
  const { answer, hurry } = useAnswer<Answer>(typed.length < 2 ? null : pathFor(typed), PAUSE);
  const { games, total, more } = (typed.length >= 2 && answer) || { games: [], total: 0, more: false };
  const [navigate, opens, enter] = [useNavigate(), useOpens(), useEnter()];
  const goes = useEffectEvent((first: (typeof games)[number] | undefined, text: string) => {
    if (first) {
      noteEvent("search_result_opened", { via: "enter", game_id: first.id });
      opens(first, { name: nameAt(input.current!), beside: [], from: "search_enter" });
    } else void navigate(withSide(`/games?q=${encodeURIComponent(text)}`, side));
  });
  useEffect(() => {
    const form = input.current?.form;
    const send = async (event: SubmitEvent) => {
      const text = input.current!.value.trim();
      const signal = enter.begins();
      // The last line of the list goes to all of them, as the form does by itself. The router still asks the button for its form.
      if (text.length < 2 || event.submitter?.matches(".found-all")) return void setTimeout(() => !signal.aborted && leave(input.current));
      event.preventDefault();
      // What stands in the list may still be for a few letters less, and so may what was asked. An Enter is about what stands in the field, until the next edit.
      let said = typed === text ? await hurry() : undefined;
      if (said === undefined && !signal.aborted) said = await ask<Answer>(pathFor(text), signal);
      if (signal.aborted) return;
      noteEvent("search_used", { place: "header", query: text, results: said?.total ?? 0 });
      leave(input.current);
      goes(said?.games[0], text);
    };
    form?.addEventListener("submit", send);
    return () => form?.removeEventListener("submit", send);
  }, [input, typed, hurry, enter]);
  return (
    <>
      <output className="visually-hidden">{games.length > 0 && say.gamesBelow(games.length)}</output>
      {games.length > 0 && (
        <ul className="found" aria-label={frameSay.withThisName}>
          {games.map((game) => (
            <li key={game.id}>
              <GameLink
                game={game}
                from="search_dropdown"
                onMouseDown={keepFocus}
                onClick={(event) => {
                  if (!staysHere(event)) return;
                  noteEvent("search_result_opened", { via: "dropdown", game_id: game.id });
                  leave(input.current);
                }}
              >
                <span className="found-cover">{game.coverImageId && <SmallCover imageId={game.coverImageId} width={36} height={48} />}</span>
                <span className="found-text">
                  <b>
                    <Name>{game.name}</Name> {game.releaseYear && <i>{game.releaseYear}</i>}
                  </b>
                </span>
                <Score game={game} side={side} />
              </GameLink>
            </li>
          ))}
          {total > games.length && (
            <li>
              <button type="submit" className="found-all" onMouseDown={keepFocus}>
                {more ? say.moreGames : say.allGames(total)}
                <Icon name="next" />
              </button>
            </li>
          )}
        </ul>
      )}
    </>
  );
}

/** The Enter whose answer is on its way. It counts until there is another one, or somebody presses something else or Escape. */
class Enter {
  #waits = new AbortController();
  begins(): AbortSignal {
    this.ends();
    this.#waits = new AbortController();
    return this.#waits.signal;
  }
  ends(): void {
    this.#waits.abort();
  }
}
function useEnter(): Enter {
  const [enter] = useState(() => new Enter());
  useEffect(() => {
    const press = () => enter.ends();
    const key = (event: KeyboardEvent) => event.key === "Escape" && enter.ends();
    addEventListener("input", press, true);
    addEventListener("click", press, true);
    addEventListener("keydown", key, true);
    return () => {
      removeEventListener("input", press, true);
      removeEventListener("click", press, true);
      removeEventListener("keydown", key, true);
      enter.ends();
    };
  }, [enter]);
  return enter;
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
    const out = (event: FocusEvent) => {
      if (!form.contains(event.relatedTarget as Node | null)) close();
    };
    /** The arrow keys go from the field into the list and back. */
    const press = (event: KeyboardEvent) => {
      const rows = [...form.querySelectorAll<HTMLElement>(".found :is(a, button)")];
      if (event.key === "Escape") {
        close();
        if (rows.length > 0) field.focus();
        else field.blur();
      }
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
    form.addEventListener("focusout", out, { signal });
    form.addEventListener("keydown", press, { signal });
    return () => used.abort();
  }, [input]);
  return typed;
}
