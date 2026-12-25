import { useContext, useMemo, useState } from "react";
import { Links, UNSAFE_DataRouterStateContext as StateContext } from "react-router";

type Match = NonNullable<React.ContextType<typeof StateContext>>["matches"][number];

/** All that were there, with the newest of each. What came first stays first, so no rule changes its place. */
function together(seen: Match[], now: Match[]): Match[] {
  const newest = new Map([...seen, ...now].map((match) => [match.route.id, match]));
  const all = [...newest.values()];
  return all.length === seen.length && all.every((match, at) => match === seen[at]) ? seen : all;
}

/**
 * The styles of every page that somebody has been on. The router takes those of a page away as soon as it leaves, but
 * the page may still lie below the next one, and has to look the same when it flies back. Each belongs to its page's own names.
 */
export function Styles() {
  const state = useContext(StateContext);
  const [seen, setSeen] = useState<Match[]>([]);
  const all = together(seen, state?.matches ?? []);
  if (all !== seen) setSeen(all);
  const known = useMemo(() => state && { ...state, matches: all }, [state, all]);
  return (
    <StateContext value={known}>
      <Links />
    </StateContext>
  );
}
