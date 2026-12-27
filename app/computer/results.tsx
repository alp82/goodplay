import { useEffect, useRef, type ReactNode } from "react";
import { PAGE_SIZE } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { CHARTS } from "../charts/address.ts";
import type { Hanging } from "../charts/charts.server.ts";
import { Place, PODIUM, Podium } from "../components/charts/podium";
import { Wall } from "../components/wall";
import { words } from "./hint.ts";
import type { Verdict } from "../../core/computer/index.ts";
import type { Choice } from "./parts.ts";
import "./results.css";
import { ask } from "./store.ts";
import * as say from "../texts/computer.ts";
import * as lists from "../texts/lists.ts";
import { tryAgain } from "../texts/frame.tsx";

type Card = GameCard & { hint: Verdict };
interface Batch {
  games: Card[];
  more: boolean;
  /** What stands around the list. It comes with the first games. */
  around?: Omit<Hanging, "rest" | "found"> & { found: Omit<Hanging["found"], "games"> };
}
/** What hangs there for a computer. It stays until there is something for the next address or another computer. */
export interface Held {
  pc: Choice;
  path: string;
  batches: Batch[];
  rest: Batch[];
  failed: boolean;
}
interface Props {
  pc: Choice;
  path: string;
  held: Held | null;
  hold: (change: (now: Held | null) => Held | null) => void;
  isShut?: (game: GameCard) => boolean;
  veil?: (game: GameCard) => ReactNode;
  /** What stands there when nothing is found. */
  nobody: ReactNode;
}

function useBatches({ pc, path, held, hold }: Props) {
  const isHere = held?.path === path && held.pc === pc;
  const { batches, rest, failed }: Held = isHere ? held : { pc, path, batches: [], rest: [], failed: false };
  const query = CHARTS.read(new URLSearchParams(path.split("?")[1]));
  const behind = batches.at(-1)?.more === false;
  const done = behind && (query.sort !== "best" || rest.at(-1)?.more === false);
  const count = batches.length + rest.length;
  const offset = (behind ? 0 : (query.page - 1) * PAGE_SIZE) + (behind ? rest : batches).length * PAGE_SIZE;
  const end = useRef<HTMLDivElement>(null);
  /** The first games are asked for at once, and more when somebody reads on. */
  const load = useRef(() => {});
  useEffect(() => {
    if (done || failed) return;
    const controller = new AbortController();
    let isAsked = false;
    const change = (next: (own: Held) => Partial<Held>) => {
      if (controller.signal.aborted) return;
      hold((now) => {
        const own = now?.path === path && now.pc === pc ? now : { pc, path, batches: [], rest: [], failed: false };
        return { ...own, ...next(own) };
      });
    };
    load.current = () => {
      if (isAsked) return;
      isAsked = true;
      const url = path + (path.includes("?") ? "&" : "?") + "offset=" + offset + (behind ? "&rest=1" : "");
      void ask<Batch>(url, pc, controller.signal).then(
        (batch) => change((own) => (behind ? { rest: [...own.rest, batch] } : { batches: [...own.batches, batch] })),
        () => change(() => ({ failed: true })),
      );
    };
    const watch = new IntersectionObserver(([entry]) => entry?.isIntersecting && load.current(), { rootMargin: "900px" });
    if (count === 0) load.current();
    else watch.observe(end.current!);
    return () => {
      controller.abort();
      watch.disconnect();
    };
  }, [pc, path, hold, count, offset, behind, failed, done]);
  return { isHere, done, end, more: () => load.current() };
}

export default function Results(props: Props) {
  const { held, hold, isShut, veil, nobody } = props;
  const { isHere, done, end, more } = useBatches(props);
  // Until the first games are there, what hung before stays.
  if (!held) return null;
  const { batches, rest, failed } = held;
  const query = CHARTS.read(new URLSearchParams(held.path.split("?")[1]));
  const start = (query.page - 1) * PAGE_SIZE;
  const numbered = query.sort === "best" || query.sort === "popular";
  const podium = numbered && start === 0 ? PODIUM : 0;
  const first = batches[0]?.games.slice(0, podium);
  const wall = (games: Card[], name: string, from?: number) => games.length > 0 && (
    <Wall key={name} name={name} games={games} inOrder isShut={isShut} note={(game) => words(game.hint)}
      sign={(game) => <>{numbered && from !== undefined && <Place at={from + games.indexOf(game)} />}{veil?.(game)}</>} />
  );
  return <section className="pc-list" aria-label={lists.results} data-one-row="" aria-busy={!isHere}>
    <output className="visually-hidden">{batches.length > 0 && say.yoursFirst}</output>
    {first && first.length > 0 && <Podium games={first} side={query.side} isShut={isShut} veil={veil} />}
    {batches.map(({ games }, i) => wall(games.slice(i ? 0 : podium), "pc" + i, start + i * PAGE_SIZE + (i ? 0 : podium) + 1))}
    {!!rest[0]?.games.length && <h2 className="charts-rest">{lists.withoutScore}</h2>}
    {rest.map(({ games }, i) => wall(games, "pc-rest" + i))}
    {done && !rest[0]?.games.length && !batches[0]?.games.length && nobody}
    <div ref={end}>
      {failed ? <button className="button pc-next" onClick={() => hold((now) => now && { ...now, failed: false })}>{tryAgain}</button> :
        isHere && !done && (batches.length === 0 ? <output>{say.finding}</output> : <button className="button pc-next" onClick={more}>{lists.moreGames}</button>)}
    </div>
  </section>;
}
