import { lazy, useEffect, useMemo, useRef } from "react";
import { again } from "../components/again.ts";
import { noteNothing, noteSearch } from "../insight.ts";
import { redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { type CatalogQuery, catalogPath, readCatalogQuery } from "../../core/catalog/query.ts";
import { cardsOf } from "../../core/catalog/search.ts";
import { CHARTS, GAMES, movedToCharts } from "../charts/address.ts";
import { chosenFeel } from "../charts/charts.server.ts";
import { useComputer } from "../computer/store.ts";
import { useForComputer } from "../computer/use-for.ts";
import { Credits } from "../components/credits";
import { chosenFilters, listDescription } from "../components/filters";
import { goneOf } from "../components/found-count";
import { Count } from "../components/line/count";
import { Line } from "../components/line/line";
import { useWish } from "../components/line/use-wish.ts";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { Named, Nothing, Unplaced } from "../components/unplaced";
import { planet } from "../planet.server";
import { CanFly } from "../planet/can-fly";
import { OnGround, usePlanet } from "../planet/on-ground";
import { type PlanetData, Stage } from "../planet/stage";
import { useTried } from "../planet/tried.ts";
import { sql } from "../database.server";
import { readFilterOptions } from "../filter-options.server.ts";
import { readFound } from "../found.server.ts";
import type { Route } from "./+types/games";
import * as say from "../texts/pages.ts";

const GamesList = lazy(again(() => import("../components/games-list")));

export async function loader({ request, url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const moved = movedToCharts(query);
  if (moved) throw redirect(moved, 301);
  const [{ planet: ground, ...found }, options, feels, from] = await Promise.all([
    readFound(query, request),
    readFilterOptions(),
    chosenFeel(query),
    comesFrom(url.searchParams.get("at")),
  ]);
  return { query, ...found, options, feels, planet: ground && { ...ground, from } };
}

/** The game whose page somebody comes from, when it has a place. */
async function comesFrom(id: string | null): Promise<PlanetData["from"]> {
  const { shown } = planet;
  const index = shown?.index.get(Number(id));
  if (!shown || index === undefined) return null;
  const [card] = await cardsOf(sql, [Number(id)]);
  return { index, image: card?.coverImageId ?? null, tall: shown.grid.height * (shown.map.places[index]!.isLarge ? 2 : 1) };
}

/** Another side needs other games only where scores choose them. Otherwise the page changes without asking the server. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const before = readCatalogQuery(currentUrl.searchParams);
  const next = readCatalogQuery(nextUrl.searchParams);
  const sameGames = catalogPath({ ...before, side: "both" }) === catalogPath({ ...next, side: "both" });
  return before.side !== next.side && sameGames && next.score === null ? false : defaultShouldRevalidate;
}

export default function Games({ loaderData }: Route.ComponentProps) {
  const { options, feels } = loaderData;
  const pc = useComputer();
  const { own, shown, waits } = useForComputer<Awaited<ReturnType<typeof readFound>>>(catalogPath(loaderData.query));
  const data = useMemo(() => (own ? { ...loaderData, ...own, planet: own.planet && { ...own.planet, from: loaderData.planet?.from ?? null } } : loaderData), [own, loaderData]);
  const { result, hasPlaces, named } = data;
  const { text } = loaderData.query;
  const asked = catalogPath(loaderData.query);
  useEffect(() => {
    if (text) noteSearch("games", text, result.total);
    else noteNothing("games", asked, result.total);
  }, [text, asked, result.total]);
  const { ground, switcher } = usePlanet(data.planet);
  const line = useRef<HTMLElement>(null);
  const side = useSide();
  const query = { ...loaderData.query, side };
  const wish = useWish(query);
  const { tried, onTry, onChoose } = useTried(wish.query, own ? shown : catalogPath(query), pc);
  const title = titleOf(query, chosenFilters(query, options, feels).map(({ label }) => label));
  const without = result.without && goneOf(result.without, query, options, feels);
  return (
    <main id="content" className={ground ? "on-planet" : undefined} data-place={query.text || undefined}>
      <PageHead title={title} description={listDescription(title, side)} path={result.games.length > 0 ? knownAs(query) : null} />
      <CanFly />
      {switcher}
      {ground && <Stage data={ground} waits={waits} tried={tried} line={line} />}
      <Line ref={line} found={result} text={query.text} wish={wish} options={options} feels={feels} address={GAMES} onTry={onTry} onChoose={onChoose} count={<Count left={data.left} without={without} />} />
      {ground && !hasPlaces && result.games.length > 0 && <Unplaced games={result.games} />}
      {ground && named && <Named game={named} />}
      {ground && result.games.length === 0 && <Nothing text={query.text} />}
      <h1 className="planet-title">{title}</h1>
      <OnGround hasPlanet={ground !== null}><GamesList data={data} query={query} order={wish.query.sort} /></OnGround>
      {ground && <Credits />}
    </main>
  );
}

/** The address that search engines keep. One genre, theme, platform or wish for company is a list that somebody may look for, and "Top games" has it. A search, or two filters at once, are endless. */
function knownAs({ genre, theme, platform, play, ...rest }: CatalogQuery): string | null {
  const chosen = [genre, theme, platform, play].filter((filter) => filter !== null);
  const isPlain = catalogPath({ ...rest, genre: null, theme: null, platform: null, play: null, side: "both" }) === GAMES.base;
  if (!isPlain || chosen.length > 1) return null;
  return chosen.length === 0 ? GAMES.base : CHARTS.write({ ...rest, genre, theme, platform, play, sort: "best", side: "both" });
}

/** What someone is looking at, in the words of their own choices. */
function titleOf({ text, sort, from, to }: CatalogQuery, chosen: string[]): string {
  if (text) return say.gamesFor(text);
  if (chosen.length === 1 && from !== null && from === to) return say.gamesOf(from);
  return chosen.length > 0 ? chosen.join(", ") : say.allBy[sort];
}
