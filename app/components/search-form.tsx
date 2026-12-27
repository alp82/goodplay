import { type SubmitEvent, useCallback, useEffect, useRef } from "react";
import { Form, useLocation, useSubmit } from "react-router";
import { HOME, isByFeel } from "../feel/path.ts";
import { Icon } from "./icons";
import { useLate } from "./late.ts";
import { useSide } from "./side";
import * as say from "../texts/frame.tsx";

/** It comes when a hand nears the field or somebody goes there, so that no page waits for it. */
const bringGamesNamed = () => import("./games-named");

/** Leads to a game by its name, from the header of every page. What narrows a view stands in the line below it (`line/line.tsx`). */
export function SearchForm() {
  const { pathname } = useLocation();
  const side = useSide();
  const input = useRef<HTMLInputElement>(null);
  const { Part: GamesNamed, bring } = useLate(bringGamesNamed);
  const submit = useSubmit();
  /** An Enter that came before the part that answers it, valid until the next edit, click or Escape. */
  const waiting = useRef<HTMLFormElement | null>(null);
  const isThere = useRef(false);
  /** Sends the one that waits, if it still counts. */
  const goOn = useCallback((send: (names: HTMLFormElement) => void) => {
    const enter = waiting.current;
    waiting.current = null;
    if (enter?.isConnected) send(enter);
  }, []);
  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    const text = input.current!.value.trim();
    if (isThere.current || text.length < 2) return;
    event.preventDefault();
    waiting.current = event.currentTarget;
    void bring().then((came) => came || goOn(submit));
  };
  useEffect(() => {
    if (!GamesNamed) return;
    isThere.current = true;
    goOn((form) => form.requestSubmit());
  }, [GamesNamed, goOn]);
  useEffect(() => {
    const off = (event: Event) => {
      if (!(event instanceof KeyboardEvent) || event.key === "Escape") waiting.current = null;
    };
    addEventListener("click", off, true);
    addEventListener("keydown", off, true);
    return () => {
      removeEventListener("click", off, true);
      removeEventListener("keydown", off, true);
    };
  }, []);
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
    <search aria-label={say.findGame}>
      {/* A new form for every page, so that nothing stays behind in the field. The planet of words has a new address with each word, and is one page. */}
      <Form key={isByFeel(pathname) ? HOME : pathname} action="/games" className="search-form" onSubmit={onSubmit} onPointerEnter={bring}>
        <Icon name="search" />
        <input ref={input} type="search" name="q" maxLength={100} aria-label={say.findGame} placeholder={say.findGame} enterKeyHint="go" autoComplete="off" autoCorrect="off" spellCheck={false} onFocus={bring} onInput={() => { waiting.current = null; }} />
        {side !== "both" && <input type="hidden" name="side" value={side} />}
        <button type="submit" className="visually-hidden">
          {say.search}
        </button>
        {/* Where the header has no room for the field, it lies over the header while it has the focus. */}
        <button type="button" className="search-close" aria-label={say.closeSearch} onMouseDown={(event) => event.preventDefault()} onClick={() => (document.activeElement as HTMLElement).blur()}>
          <Icon name="close" />
        </button>
        {GamesNamed && <GamesNamed input={input} side={side} />}
      </Form>
    </search>
  );
}
