import { lazy, type RefObject, Suspense, useEffect, useRef, useState } from "react";
import { Form, useLocation } from "react-router";
import { Icon } from "./icons";
import { useSide } from "./side";

/** It comes when somebody goes to the field, so that no page waits for it. */
const GamesNamed = lazy(() => import("./games-named"));

/** "/" jumps to the search, on every page. */
export function useSlash(input: RefObject<HTMLInputElement | null>): void {
  useEffect(() => {
    const jump = (event: KeyboardEvent) => {
      const typing = event.target instanceof HTMLElement && event.target.closest("input, select, textarea");
      if (event.key !== "/" || typing || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    addEventListener("keydown", jump);
    return () => removeEventListener("keydown", jump);
  }, [input]);
}

/** The search for a name. It is on every page but "All games", which has one of its own (`line/line.tsx`). */
export function SearchForm() {
  const { pathname } = useLocation();
  const side = useSide();
  const input = useRef<HTMLInputElement>(null);
  const [isUsed, setIsUsed] = useState(false);
  useSlash(input);

  return (
    <search>
      {/* A new form for every page, so that nothing stays behind in the field. */}
      <Form key={pathname} action="/games" className="search-form">
        <label htmlFor="search">
          <Icon name="search" />
          <span className="visually-hidden">Search for a game</span>
        </label>
        <input ref={input} id="search" type="search" name="q" maxLength={100} placeholder="Find a game" autoComplete="off" onFocus={() => setIsUsed(true)} />
        {side !== "both" && <input type="hidden" name="side" value={side} />}
        <button type="submit" className="visually-hidden">
          Search
        </button>
        {isUsed && (
          <Suspense>
            <GamesNamed input={input} side={side} />
          </Suspense>
        )}
      </Form>
    </search>
  );
}
