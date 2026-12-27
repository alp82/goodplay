import { useEffect, useState } from "react";
import { useFetcher, useNavigationType } from "react-router";
import type { GameCard } from "../../../core/catalog/search.ts";
import type { Rest } from "../../charts/charts.server.ts";

/** What of a chart has to be on the page before somebody reaches its end, in pixels. */
const AHEAD = "1400px";

/** One page of a chart, as its address answers. */
interface Page {
  /** The address without its page. */
  of: string;
  page: number;
  games: GameCard[];
  rest: Rest;
}
interface Read {
  of: string;
  pages: GameCard[][];
  rest: Rest | null;
}

/** Whoever comes back from a game finds the chart as long as it was. */
let last: Read | null = null;

/** The list goes on where somebody reads on. `from` is the page that the address itself has. */
export function useMore(of: string, { page: from, pageCount }: { page: number; pageCount: number }) {
  const { load, data, state } = useFetcher<{ more: Page }>();
  // As a state, because with a computer the end is gone, and without it another one comes.
  const [end, setEnd] = useState<HTMLDivElement | null>(null);
  const isBack = useNavigationType() === "POP";
  const nothing = (): Read => ({ of, pages: [], rest: null });
  const [read, setRead] = useState<Read>(() => (isBack && last?.of === of ? last : nothing()));
  if (read.of !== of) setRead(isBack && last?.of === of ? last : nothing());
  const next = from + (read.of === of ? read.pages.length : 0) + 1;
  const more = data?.more;
  if (more && read.of === of && more.of === of && more.page === next) setRead({ of, pages: [...read.pages, more.games], rest: more.rest });
  useEffect(() => void (last = read), [read]);
  useEffect(() => {
    if (next > pageCount || state !== "idle" || !end) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && void load(`${of}${of.includes("?") ? "&" : "?"}page=${next}`), { rootMargin: AHEAD });
    watch.observe(end);
    return () => watch.disconnect();
  }, [of, next, state, load, pageCount, end]);
  return { ...read, end: setEnd };
}
