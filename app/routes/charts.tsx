import { Early } from "../computer/early";
import { Results } from "../computer/lazy-results";
import { useOwn } from "../computer/own.ts";
import { useComputer } from "../computer/store.ts";
import { type ReactNode, useEffect, useRef } from "react";
import { noteNothing, noteSearch } from "../insight.ts";
import { Link, type ShouldRevalidateFunctionArgs, useNavigation, useNavigationType } from "react-router";
import { type CatalogQuery, changed, PAGE_SIZE, withoutWord, withSide } from "../../core/catalog/query.ts";
import type { FoundPage } from "../../core/find/index.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { CHARTS, ordersFor } from "../charts/address.ts";
import { readCharts } from "../charts/charts.server.ts";
import { type Part, plain } from "../charts/title.ts";
import { Behind } from "../components/charts/behind";
import { Hung } from "../components/charts/hung";
import { Podium, PODIUM, Place } from "../components/charts/podium";
import { useMore } from "../components/charts/use-more.ts";
import { Years } from "../components/charts/years";
import { EmptySpot } from "../components/empty-spot";
import { colorOf } from "../components/feel/area";
import { SpoilerEye, Unveil } from "../components/feel/veil";
import { listDescription, WithoutFilters } from "../components/filters";
import { many, Others, Without } from "../components/found-count";
import { Icon } from "../components/icons";
import { Line } from "../components/line/line";
import { useWish } from "../components/line/use-wish.ts";
import { PageHead } from "../components/page-head";
import { Pages } from "../components/pages";
import { PickOne } from "../components/pick";
import { SideSwitch, useSide } from "../components/side";
import { Wall } from "../components/wall";
import { readFilterOptions } from "../filter-options.server.ts";
import { Credits } from "../components/credits";
import { CanFly } from "../planet/can-fly";
import { wordPath } from "../word-planet/groups.ts";
import { seeAll, useVeil } from "../word-planet/seen.ts";
import { noteHand } from "../wall/regrow.ts";
import type { Route } from "./+types/charts";
import "../planet.css";
import "../veil.css";
import "../charts.css";
import * as say from "../texts/lists.ts";
import { topGames } from "../texts/frame.tsx";

export async function loader({ request, url }: Route.LoaderArgs) {
  const options = await readFilterOptions();
  const charts = await readCharts(CHARTS.read(url.searchParams), options, request);
  const { query, found, rest } = charts;
  // What the page asks for when somebody reads on.
  return { ...charts, options, more: { of: CHARTS.write({ ...query, page: 1 }), page: query.page, games: found.games, rest } };
}

/** Another side only makes other covers larger where scores don't choose or sort the games. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const [before, next] = [CHARTS.read(currentUrl.searchParams), CHARTS.read(nextUrl.searchParams)];
  const isOnlySide = before.side !== next.side && CHARTS.write({ ...before, side: "both" }) === CHARTS.write({ ...next, side: "both" });
  return isOnlySide && next.sort === "popular" && next.score === null ? false : defaultShouldRevalidate;
}

/** What a wall has to know about covers that give a story away. */
function coversOf(veil: ReturnType<typeof useVeil>) {
  if (!veil) return {};
  return {
    isShut: ({ id }: { id: number }) => veil.isShut(id),
    veiled: ({ id }: { id: number }) => <Unveil isShut={veil.isShut(id)} onLift={() => veil.lift(id)} />,
  };
}

type IsShut = ReturnType<typeof coversOf>["isShut"];
const isFirstShut = ([first]: GameCard[], isShut: IsShut) => first !== undefined && isShut?.(first);
const openOf = (games: GameCard[], isShut: IsShut) => (isShut ? games.filter((game) => !isShut(game)) : games);

export default function Charts({ loaderData }: Route.ComponentProps) {
  const { found, options, feels } = loaderData;
  const { text } = loaderData.query;
  const asked = CHARTS.write(loaderData.query);
  useEffect(() => {
    if (text) noteSearch("charts", text, found.total);
    else noteNothing("charts", asked, found.total);
  }, [text, asked, found.total]);
  const pc = useComputer();
  const side = useSide();
  const query = { ...loaderData.query, side };
  const wish = useWish(query, CHARTS);
  const isBack = useNavigationType() === "POP";
  const hungFor = CHARTS.write({ ...query, page: 1 });
  const own = useOwn(pc, { path: CHARTS.write(query), hungFor, isBack });
  const { years, scene, count, others, found: shown } = own.around ?? loaderData;
  const isBusy = useNavigation().state === "loading";
  const more = useMore(hungFor, { page: query.page, pageCount: found.pageCount });
  const root = useRef<HTMLDivElement>(null);
  const title = plain(loaderData.title);
  const to = (change: Partial<CatalogQuery>) => CHARTS.write(changed(wish.query, change));
  const veil = useVeil(feels.words.map(({ address }) => address));
  const { isShut, veiled } = coversOf(veil);
  // The newest games, and those from A to Z, are in an order that nobody has won.
  const isInOrder = ["best", "popular"].includes(query.sort);
  const isFirst = query.page === 1;
  const onPodium = isInOrder && isFirst ? PODIUM : 0;
  const rest = more.rest ?? loaderData.rest;
  const [first] = found.games;
  const wallOf = (games: GameCard[], name: string, placesFrom: number | null) => games.length > 0 && (
    <Wall key={name} games={games} name={name} inOrder isShut={isShut} first={isFirst && onPodium === 0 && name === "charts"} sign={(game) => (
      <>
        {placesFrom !== null && <Place at={placesFrom + games.indexOf(game)} />}
        {veiled?.(game)}
      </>
    )} />
  );
  const nobody = (
    <EmptySpot>
      <h2>{say.onlyGhost}</h2>
      <WithoutFilters query={query} options={options} feels={feels} address={CHARTS} />
      <p><Link to={withSide(CHARTS.base, side)} className="button">{say.bestOfAll}</Link></p>
    </EmptySpot>
  );
  return (
    <main id="content" data-place={topGames} className="charts">
      <PageHead title={title} description={listDescription(title, side)} path={first ? plainPath(query) : null} />
      <CanFly />
      <Early />
      <Hung root={root} hungFor={own.hungFor} isBack={isBack}>
        <div ref={root} className="charts-room" data-pc={own.state}>
          <Behind scene={own.state === "waits" || isFirstShut(shown.games, isShut) ? null : scene} />
          <header className="charts-head">
            <Title parts={loaderData.title} without={(slug) => to({ words: withoutWord(wish.query.words, slug) })} />
            <Found data={{ found: shown, count, others, options, feels }} query={query} />
            {veil && <SpoilerEye isAll={veil.isAll} onPress={() => seeAll(!veil.isAll)} />}
            <div className="charts-tools">
              <nav aria-label={say.order}>
                {ordersFor(wish.query).map(([sort, name]) => <Link key={sort} to={to({ sort })} aria-current={sort === wish.query.sort || undefined} preventScrollReset data-stop="">{name}</Link>)}
              </nav>
              <SideSwitch onPick={() => noteHand(false)} />
              <PickOne games={openOf(shown.games, isShut)} />
            </div>
          </header>
          <Years years={years} at={wish.query.from !== null && wish.query.from === wish.query.to ? wish.query.from : null} isAll={wish.query.from === null && wish.query.to === null} isShut={(id) => veil?.isShut(id) ?? false} pc={own.name} to={(year) => to({ from: year, to: year })} />
          {pc && <Results pc={pc} path={CHARTS.write(query)} held={own.held} hold={own.hold} isShut={isShut} veil={veiled} nobody={nobody} />}
          {!own.held && <section className="charts-usual" data-one-row="" aria-label={say.results} aria-busy={isBusy}>
            {onPodium > 0 && first && <Podium games={found.games.slice(0, onPodium)} side={side} isShut={isShut} veil={veiled} />}
            {wallOf(found.games.slice(onPodium), "charts", isInOrder ? (query.page - 1) * PAGE_SIZE + onPodium + 1 : null)}
            {more.pages.map((games, at) => wallOf(games, `charts-${at}`, isInOrder ? (query.page + at) * PAGE_SIZE + 1 : null))}
            <div ref={more.end} />
            <noscript><Pages page={query.page} count={found.pageCount} more={found.hasMoreThanTotal} to={(page) => CHARTS.write({ ...query, page })} /></noscript>
            {rest.games.length > 0 && <h2 className="charts-rest">{say.withoutScore}</h2>}
            {wallOf(rest.games, "charts-rest", null)}
            {found.games.length === 0 && rest.games.length === 0 && nobody}
          </section>}
        </div>
      </Hung>
      <Line found={{ ...found, without: shown.without }} text={query.text} wish={wish} options={options} feels={feels} address={CHARTS} />
      <Credits />
    </main>
  );
}

type AroundList = Pick<Route.ComponentProps["loaderData"], "count" | "others" | "options" | "feels"> & { found: Pick<FoundPage, "total" | "hasMoreThanTotal" | "without"> };

/** How many games are all of that, and what could be let go when none is. */
function Found({ data: { found, count, others, options, feels }, query }: { data: AroundList; query: CatalogQuery }) {
  return (
    <p>
      <output>{found.without ? say.nothingIsAll : `${many(count.count, count.isMore)} ${say.gamesLeft(count.count, false)}`}</output>{" "}
      {others && !found.without && say.and}
      <Others query={query} others={others} address={CHARTS} />
      {others && found.without && say.or}
      {found.without && <Without found={{ ...found, without: found.without }} query={query} options={options} feels={feels} address={CHARTS} />}
    </p>
  );
}

/** Everything that was chosen as one sentence. A press on one of the words takes it back. */
function Title({ parts, without }: { parts: Part[]; without: (slug: string) => string }): ReactNode {
  return (
    <h1>
      {parts.map(({ text, word }, at) => (word ? (
        <Link key={word.slug} to={without(word.slug)} style={colorOf(word.area === "good" ? null : word.area)} title={say.without(word.text)} preventScrollReset data-stop="">
          {text}
          <Icon name="close" />
        </Link>
      ) : <span key={`${at} ${text}`}>{text}</span>))}
    </h1>
  );
}

/** One genre, theme, platform or wish for company is a list that somebody may look for. One word has a page of its own on the planet of words. */
function plainPath({ genre, theme, platform, play, words, ...rest }: CatalogQuery): string | null {
  const chosen = [genre, theme, platform, play].filter((filter) => filter !== null);
  const none = { genre: null, theme: null, platform: null, play: null, words: null, side: "both" } as const;
  if (CHARTS.write({ ...rest, ...none }) !== CHARTS.base) return null;
  if (words) return chosen.length === 0 && words.length === 1 ? wordPath(words) : null;
  return chosen.length <= 1 ? CHARTS.write({ ...rest, ...none, genre, theme, platform, play }) : null;
}
