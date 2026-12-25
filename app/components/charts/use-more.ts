import { useEffect, useRef, useState } from "react";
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
  places: Record<number, number>;
}
interface Read {
  of: string;
  pages: GameCard[][];
  rest: Rest | null;
  places: Record<number, number>;
}

/** Whoever comes back from a game finds the chart as long as it was. */
let last: Read | null = null;

/** The list goes on where somebody reads on. `from` is the page that the address itself has. */
export function useMore(of: string, { page: from, pageCount }: { page: number; pageCount: number }) {
  const { load, data, state } = useFetcher<{ more: Page }>();
  const end = useRef<HTMLDivElement>(null);
  const isBack = useNavigationType() === "POP";
  const nothing = (): Read => ({ of, pages: [], rest: null, places: {} });
  const [read, setRead] = useState<Read>(() => (isBack && last?.of === of ? last : nothing()));
  if (read.of !== of) setRead(isBack && last?.of === of ? last : nothing());
  const next = from + (read.of === of ? read.pages.length : 0) + 1;
  const more = data?.more;
  if (more && read.of === of && more.of === of && more.page === next) setRead({ of, pages: [...read.pages, more.games], rest: more.rest, places: { ...read.places, ...more.places } });
  useEffect(() => void (last = read), [read]);
  useEffect(() => {
    if (next > pageCount || state !== "idle" || !end.current) return;
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && void load(`${of}${of.includes("?") ? "&" : "?"}page=${next}`), { rootMargin: AHEAD });
    watch.observe(end.current);
    return () => watch.disconnect();
  }, [of, next, state, load, pageCount]);
  return { ...read, end };
}
