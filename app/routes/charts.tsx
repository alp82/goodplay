import { type ReactNode, useLayoutEffect, useMemo, useRef } from "react";
import { Link, type ShouldRevalidateFunctionArgs, useNavigation, useNavigationType } from "react-router";
import { type CatalogQuery, changed, PAGE_SIZE, withoutWord, withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { CHARTS, GAMES, ordersFor } from "../charts/address.ts";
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
import { WithoutFilters } from "../components/filters";
import { many, Others, Without } from "../components/found-count";
import { Icon } from "../components/icons";
import { Line } from "../components/line/line";
import { useWish } from "../components/line/use-wish.ts";
import { PageHead } from "../components/page-head";
import { Pages } from "../components/pages";
import { PickOne } from "../components/pick";
import { SideSwitch, useSide } from "../components/side";
import { Wall } from "../components/wall";
import { isByFeel } from "../feel/path.ts";
import { beforeLeaving } from "../crossing/leaving.ts";
import { hangFromPlanet, keepWall } from "../crossing/wall.ts";
import { readFilterOptions } from "../filter-options.server.ts";
import { Credits } from "../components/credits";
import { WayBack } from "../components/way";
import { CanFly } from "../planet/can-fly";
import { wordPath } from "../word-planet/groups.ts";
import { seeAll, useVeil } from "../word-planet/seen.ts";
import { noteHand } from "../wall/regrow.ts";
import type { Route } from "./+types/charts";
import "../crossing.css";
import "../planet.css";
import "../veil.css";
import "../charts.css";

export async function loader({ request, url }: Route.LoaderArgs) {
  const options = await readFilterOptions();
  const charts = await readCharts(CHARTS.read(url.searchParams), options, request);
  const { query, found, rest, places } = charts;
  // What the page asks for when somebody reads on.
  return { ...charts, options, more: { of: CHARTS.write({ ...query, page: 1 }), page: query.page, games: found.games, rest, places } };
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

export default function Charts({ loaderData }: Route.ComponentProps) {
  const { found, options, years, scene, feels } = loaderData;
  const side = useSide();
  const query = { ...loaderData.query, side };
  const wish = useWish(query, CHARTS);
  const isBack = useNavigationType() === "POP";
  const isBusy = useNavigation().state === "loading";
  const hungFor = CHARTS.write({ ...query, page: 1 });
  const more = useMore(hungFor, { page: query.page, pageCount: found.pageCount });
  const root = useCrossing(useMemo(() => ({ ...loaderData.places, ...more.places }), [loaderData.places, more.places]));
  const title = plain(loaderData.title);
  const to = (change: Partial<CatalogQuery>) => CHARTS.write(changed(wish.query, change));
  const veil = useVeil(feels.words.map(({ address }) => address));
  const { isShut, veiled } = coversOf(veil);
  // The newest games, and those from A to Z, are in an order that nobody has won.
  const isInOrder = query.sort === "best" || query.sort === "popular";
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
  return (
    <main id="content" className="charts">
      <PageHead title={title} description={`${title}, each with one score from critics and players.`} path={first ? plainPath(query) : null} />
      <CanFly />
      <Hung root={root} hungFor={hungFor} isBack={isBack}>
        <div ref={root} className="charts-room">
          <Behind scene={first && veil?.isShut(first.id) ? null : scene} />
          <header className="charts-head">
            <Title parts={loaderData.title} without={(slug) => to({ words: withoutWord(wish.query.words, slug) })} />
            <Found data={loaderData} query={query} />
            {veil && <SpoilerEye isAll={veil.isAll} onPress={() => seeAll(!veil.isAll)} />}
            <div className="charts-tools">
              <nav aria-label="Order">
                {ordersFor(wish.query).map(([sort, name]) => <Link key={sort} to={to({ sort })} aria-current={sort === wish.query.sort || undefined} preventScrollReset data-stop="">{name}</Link>)}
              </nav>
              <SideSwitch onPick={() => noteHand(false)} />
              <PickOne games={found.games} />
            </div>
          </header>
          <Years years={years} at={wish.query.from !== null && wish.query.from === wish.query.to ? wish.query.from : null} isAll={wish.query.from === null && wish.query.to === null} isShut={(id) => veil?.isShut(id) ?? false} to={(year) => to({ from: year, to: year })} />
          <section aria-label="Results" aria-busy={isBusy}>
            {onPodium > 0 && first && <Podium games={found.games.slice(0, onPodium)} side={side} isShut={isShut} veil={veiled} />}
            {wallOf(found.games.slice(onPodium), "charts", isInOrder ? (query.page - 1) * PAGE_SIZE + onPodium + 1 : null)}
            {more.pages.map((games, at) => wallOf(games, `charts-${at}`, isInOrder ? (query.page + at) * PAGE_SIZE + 1 : null))}
            <div ref={more.end} />
            <noscript><Pages page={query.page} count={found.pageCount} more={found.hasMoreThanTotal} to={(page) => CHARTS.write({ ...query, page })} /></noscript>
            {rest.games.length > 0 && <h2 className="charts-rest">Without a complete score</h2>}
            {wallOf(rest.games, "charts-rest", null)}
            {found.games.length === 0 && rest.games.length === 0 && (
              <EmptySpot>
                <h2>Nobody here but a ghost</h2>
                <WithoutFilters query={query} options={options} feels={feels} address={CHARTS} />
                <p><Link to={withSide(CHARTS.base, side)} className="button">The best of all games</Link></p>
              </EmptySpot>
            )}
          </section>
        </div>
      </Hung>
      <Line found={found} text={query.text} wish={wish} options={options} feels={feels} address={CHARTS} way={<WayBack query={wish.query} />} />
      <Credits />
    </main>
  );
}

/** How many games are all of that, and what could be let go when none is. */
function Found({ data: { found, count, others, options, feels }, query }: { data: Route.ComponentProps["loaderData"]; query: CatalogQuery }) {
  return (
    <p>
      <output>{found.without ? "Nothing is all of that." : `${many(count.count, count.isMore)} ${count.count === 1 ? "game" : "games"}`}</output>{" "}
      {others && !found.without && "and "}
      <Others query={query} others={others} address={CHARTS} />
      {others && found.without && " or "}
      {found.without && <Without found={{ ...found, without: found.without }} query={query} options={options} feels={feels} address={CHARTS} />}
    </p>
  );
}

/** Covers that come from a planet hang themselves here, and go back there. `places` has where each of them lies on it. */
function useCrossing(places: Record<number, number>) {
  const root = useRef<HTMLDivElement>(null);
  const placeOf = useRef((_: number): number | null => null);
  useLayoutEffect(() => {
    placeOf.current = (id) => places[id] ?? null;
  });
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    hangFromPlanet(element, (id) => placeOf.current(id));
    const leaves = () => {
      if (location.pathname === GAMES.base || isByFeel(location.pathname)) keepWall(element, (id) => placeOf.current(id));
    };
    beforeLeaving.add(leaves);
    return () => void beforeLeaving.delete(leaves);
  }, []);
  return root;
}

/** Everything that was chosen as one sentence. A press on one of the words takes it back. */
function Title({ parts, without }: { parts: Part[]; without: (slug: string) => string }): ReactNode {
  return (
    <h1>
      {parts.map(({ text, word }, at) => (word ? (
        <Link key={word.slug} to={without(word.slug)} style={colorOf(word.area === "good" ? null : word.area)} title={`Without ${word.text}`} preventScrollReset data-stop="">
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
