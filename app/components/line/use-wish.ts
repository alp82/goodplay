import { useCallback, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigation } from "react-router";
import { type CatalogQuery, changed } from "../../../core/catalog/query.ts";
import { type Address, GAMES } from "../../charts/address.ts";
import { withoutRoot } from "../../../core/language.ts";

/** What somebody changes. What depends on the wish so far asks for that one, because several changes can come before the page follows. */
export type Change = Partial<CatalogQuery> | ((last: CatalogQuery) => Partial<CatalogQuery>);

export interface Wish {
  /** What is asked for now, also while its page is still on the way. */
  query: CatalogQuery;
  /** Changes a part of it, and leaves the rest as it was asked for last. `isTyped` is for what somebody may still be typing. Gives back what is asked for then. */
  ask: (change: Change, isTyped?: boolean) => CatalogQuery;
  /** What was typed is meant so. The next letters are another wish, and "back" leads to this one. */
  settle: () => void;
}

/**
 * What somebody asks for on "All games" and in "Top games". The address says it. Each change adds
 * to the last one, whether its page has arrived or not, so nobody has to wait
 * between two of them. Letters that follow each other are one step in the
 * history of the browser, and everything else is one of its own.
 */
export function useWish(shown: CatalogQuery, { base, read, write }: Address = GAMES): Wish {
  const navigate = useNavigate();
  const here = useLocation();
  const next = useNavigation().location;
  const query = next && withoutRoot(next.pathname) === base ? read(new URLSearchParams(next.search)) : shown;
  const last = useRef(query);
  const now = useRef(here);
  const typed = useRef(0);
  const path = write(query);
  const before = useRef(path);
  useLayoutEffect(() => {
    now.current = here;
    if (before.current === path) return;
    before.current = path;
    last.current = query;
  });
  const ask = useCallback((change: Change, isTyped = false) => {
    const wished = changed(last.current, typeof change === "function" ? change(last.current) : change);
    const to = write(wished);
    if (to === write(last.current)) return wished;
    last.current = wished;
    if (!isTyped) typed.current += 1;
    const isSame = isTyped && (now.current.state as { typed?: number } | null)?.typed === typed.current;
    void navigate(to, { replace: isSame, state: isTyped ? { typed: typed.current } : null, preventScrollReset: true });
    return wished;
  }, [navigate, write]);
  const settle = useCallback(() => void (typed.current += 1), []);
  return { query, ask, settle };
}
