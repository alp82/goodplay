import { type FocusEvent, type KeyboardEvent, lazy, Suspense, useEffect, useRef, useState } from "react";
import { Form, useLocation } from "react-router";
import type { Side } from "../../core/catalog/query.ts";
import { Icon } from "./icons";
import { useSide } from "./side";

/** It comes when somebody goes to the field, so that no page waits for it. */
const loadList = () => import("./games-named");
const GamesNamed = lazy(loadList);

/** The search for a name. It is on every page, and "/" jumps to it. */
export function SearchForm() {
  const { pathname, search } = useLocation();
  const side = useSide();
  const text = pathname === "/games" ? (new URLSearchParams(search).get("q") ?? "") : "";
  return (
    <search>
      {/* A new field for every page and search, so that it follows the URL when someone goes back. */}
      <Field key={`${pathname} ${text}`} text={text} side={side} />
    </search>
  );
}

function Field({ text, side }: { text: string; side: Side }) {
  const input = useRef<HTMLInputElement>(null);
  /** What is typed while somebody is here. The list below goes when they leave. */
  const [typed, setTyped] = useState<string | null>(null);

  useEffect(() => {
    const jump = (event: globalThis.KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest("input, select, textarea");
      if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    addEventListener("keydown", jump);
    return () => removeEventListener("keydown", jump);
  }, []);

  const leave = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) setTyped(null);
  };
  /** The arrow keys go from the field into the list and back. */
  const press = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      setTyped(null);
      input.current!.focus();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(".found :is(a, button)")];
    if (rows.length === 0) return;
    event.preventDefault();
    const next = rows.indexOf(document.activeElement as HTMLElement) + (event.key === "ArrowDown" ? 1 : -1);
    (next < -1 ? rows.at(-1)! : (rows[next] ?? input.current!)).focus();
  };

  return (
    <Form action="/games" className="search-form" onKeyDown={press} onBlur={leave} onSubmit={() => setTyped(null)}>
      <label htmlFor="search">
        <Icon name="search" />
        <span className="visually-hidden">Search for a game</span>
      </label>
      <input
        ref={input}
        id="search"
        type="search"
        name="q"
        defaultValue={text}
        maxLength={100}
        placeholder="Find a game"
        autoComplete="off"
        spellCheck={false}
        onFocus={() => void loadList()}
        onChange={(event) => setTyped(event.target.value)}
      />
      {side !== "both" && <input type="hidden" name="side" value={side} />}
      <button type="submit" className="visually-hidden">
        Search
      </button>
      {typed !== null && (
        <Suspense>
          <GamesNamed typed={typed} side={side} />
        </Suspense>
      )}
    </Form>
  );
}
