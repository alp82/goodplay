import { useEffect, useRef, useState, type ReactNode } from "react";
import { PAGE_SIZE, type CatalogQuery } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { CHARTS, GAMES } from "../charts/address.ts";
import { Place, PODIUM, Podium } from "../components/charts/podium";
import { Wall } from "../components/wall";
import { words } from "./hint.ts";
import type { Hint } from "./stand-in.ts";
import { ask, type Computer } from "./store.ts";

type Card = GameCard & { hint: Hint };
interface Batch { games: Card[]; more: boolean }
interface Props {
  pc: Computer;
  query: CatalogQuery;
  charts?: boolean;
  isShut?: (game: GameCard) => boolean;
  veil?: (game: GameCard) => ReactNode;
}

export default function Results(props: Props) {
  const { charts, query, pc } = props;
  const path = (charts ? CHARTS : GAMES).write(query);
  return <Sorted key={path + pc.parts.join()} {...props} path={path} />;
}

type RequestProps = Props & { path: string };

function useBatches({ pc, query, charts, path }: RequestProps) {
  const [batches, show] = useState<Batch[]>([]);
  const [rest, unscored] = useState<Batch[]>([]);
  const [failed, fail] = useState(false);
  const [next, load] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  const start = (query.page - 1) * PAGE_SIZE;
  const best = charts && query.sort === "best";
  const behind = batches.at(-1)?.more === false;
  const done = behind && (!best || rest.at(-1)?.more === false);
  const count = batches.length + rest.length;
  const offset = (behind ? 0 : start) + (behind ? rest : batches).length * PAGE_SIZE * 3;
  useEffect(() => {
    if (done || failed) return;
    if (count > next) {
      const watch = new IntersectionObserver(([entry]) => {
        if (entry?.isIntersecting) load(count);
      }, { rootMargin: "900px" });
      watch.observe(end.current!);
      return () => watch.disconnect();
    }
    const controller = new AbortController();
    const url = path + (path.includes("?") ? "&" : "?") + "offset=" + offset + (behind ? "&rest=1" : "");
    void ask<Batch>(url, pc, controller.signal).then((batch) => {
      if (!controller.signal.aborted) (behind ? unscored : show)((all) => [...all, batch]);
    }).catch(() => { if (!controller.signal.aborted) fail(true); });
    return () => controller.abort();
  }, [pc, path, count, next, offset, behind, failed, done]);

  return { batches, rest, start, best, failed, fail, done, count, next, load, end };
}

function Sorted(props: RequestProps) {
  const { charts, query, isShut, veil } = props;
  const { batches, rest, start, best, failed, fail, done, count, next, load, end } = useBatches(props);
  const numbered = !!charts && (best || query.sort === "popular");
  const podium = numbered && start === 0 ? PODIUM : 0;
  const first = batches[0]?.games.slice(0, podium);
  const wall = (games: Card[], name: string, from?: number) => games.length > 0 && (
    <Wall key={name} name={name} games={games} inOrder isShut={isShut} note={(game) => words(game.hint)}
      sign={(game) => <>{numbered && from !== undefined && <Place at={from + games.indexOf(game)} />}{veil?.(game)}</>} />
  );
  return <section aria-label="Results" data-one-row="">
    <output className="visually-hidden">{count > 0 && "Games for your computer first"}</output>
    {first && first.length > 0 && <Podium games={first} side={query.side} isShut={isShut} veil={veil} />}
    {batches.map(({ games }, i) => wall(games.slice(i ? 0 : podium), "pc" + i, start + i * PAGE_SIZE * 3 + (i ? 0 : podium) + 1))}
    {!!rest[0]?.games.length && <h2 className="charts-rest">Without a complete score</h2>}
    {rest.map(({ games }, i) => wall(games, "pc-rest" + i))}
    {done && !rest[0]?.games.length && !batches[0]?.games.length && <p>No games found</p>}
    <div ref={end}>
      {failed ? <button className="button pc-next" onClick={() => fail(false)}>Try again</button> :
        !done && (count === next ? <output>Finding games…</output> : <button className="button pc-next" onClick={() => load(count)}>More games</button>)}
    </div>
  </section>;
}
