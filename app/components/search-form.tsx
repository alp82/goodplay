import { useEffect, useRef } from "react";
import { Form, useLocation } from "react-router";
import { HOME, isByFeel } from "../feel/path.ts";
import { Icon } from "./icons";
import { useLate } from "./late.ts";
import { useSide } from "./side";

/** It comes when somebody goes to the field, so that no page waits for it. */
const bringGamesNamed = () => import("./games-named");

/** Leads to a game by its name, from the header of every page. What narrows a view stands in the line below it (`line/line.tsx`). */
export function SearchForm() {
  const { pathname } = useLocation();
  const side = useSide();
  const input = useRef<HTMLInputElement>(null);
  const { Part: GamesNamed, bring } = useLate(bringGamesNamed);
  // "/" jumps here, on every page.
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
  }, []);

  return (
    <search aria-label="Find a game">
      {/* A new form for every page, so that nothing stays behind in the field. The planet of words has a new address with each word, and is one page. */}
      <Form key={isByFeel(pathname) ? HOME : pathname} action="/games" className="search-form">
        <Icon name="search" />
        <input ref={input} type="search" name="q" maxLength={100} aria-label="Find a game" placeholder="Find a game" enterKeyHint="go" autoComplete="off" autoCorrect="off" spellCheck={false} onFocus={bring} />
        {side !== "both" && <input type="hidden" name="side" value={side} />}
        <button type="submit" className="visually-hidden">
          Search
        </button>
        {/* Where the header has no room for the field, it lies over the header while it has the focus. */}
        <button type="button" className="search-close" aria-label="Close the search" onMouseDown={(event) => event.preventDefault()} onClick={() => (document.activeElement as HTMLElement).blur()}>
          <Icon name="close" />
        </button>
        {GamesNamed && <GamesNamed input={input} side={side} />}
      </Form>
    </search>
  );
}
