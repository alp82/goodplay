import { lazy, useRef } from "react";
import { redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import type { Left } from "../../core/catalog/charts.ts";
import { type CatalogQuery, catalogPath, looksFor, readCatalogQuery } from "../../core/catalog/query.ts";
import { normalizeName } from "../../core/catalog/names.ts";
import { cardsOf, type GameCard } from "../../core/catalog/search.ts";
import type { FoundPage } from "../../core/find/index.ts";
import { CHARTS, GAMES, movedToCharts } from "../charts/address.ts";
import { chosenFeel } from "../charts/charts.server.ts";
import { Credits } from "../components/credits";
import { chosenFilters } from "../components/filters";
import { goneOf } from "../components/found-count";
import { Line } from "../components/line/line";
import { useWish } from "../components/line/use-wish.ts";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { Named, Nothing, Unplaced } from "../components/unplaced";
import { WayToCharts } from "../components/way";
import { onPlanet, planet } from "../planet.server";
import { CanFly } from "../planet/can-fly";
import { OnGround } from "../planet/on-ground";
import { type PlanetData, Stage } from "../planet/stage";
import { useTried } from "../planet/tried.ts";
import { sql } from "../database.server";
import { readFilterOptions } from "../filter-options.server.ts";
import { findWished } from "../wished.server.ts";
import type { Route } from "./+types/games";

const GamesList = lazy(() => import("../components/games-list"));

export async function loader({ request, url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const moved = movedToCharts(query);
  if (moved) throw redirect(moved, 301);
  const isWanted = planet.shown !== null && looksFor(query);
  const [{ placed, ...result }, options, feels, from] = await Promise.all([
    findWished(query, request, { withPlaces: isWanted }),
    readFilterOptions(),
    chosenFeel(query),
    comesFrom(url.searchParams.get("at")),
  ]);
  const ground = onPlanet(isWanted ? placed : null);
  const named = isWanted && query.page === 1 ? namedWithoutPlace(query.text, result.games[0], placed) : null;
  return { query, result, options, feels, left: leftOf(result), named, hasPlaces: !isWanted || placed.length > 0, planet: ground && { ...ground, from } };
}

/** What was typed is the name of a game that isn't on the planet. Whoever typed it shouldn't see only others there. */
function namedWithoutPlace(text: string, first: GameCard | undefined, placed: number[]): GameCard | null {
  const name = normalizeName(text);
  return first && placed.length > 0 && !placed.includes(first.id) && name !== "" && normalizeName(first.name).includes(name) ? first : null;
}

/** What stands on the door to Charts. The best known games are here already, and the best ones of them are good enough for it. */
function leftOf({ listed, total, hasMoreThanTotal, games }: Pick<FoundPage, "listed" | "total" | "hasMoreThanTotal" | "games">): Left {
  const best = games.toSorted((a, b) => (b.combined ?? 0) - (a.combined ?? 0));
  return { count: listed ?? total, isMore: listed === null && hasMoreThanTotal, covers: best.flatMap(({ coverImageId }) => coverImageId ?? []).slice(0, 3) };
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
  const { result, options, feels, hasPlaces, named, planet: ground } = loaderData;
  const line = useRef<HTMLElement>(null);
  const side = useSide();
  const query = { ...loaderData.query, side };
  const wish = useWish(query);
  const { tried, onTry, onChoose } = useTried(wish.query, catalogPath(query));
  const title = titleOf(query, chosenFilters(query, options, feels).map(({ label }) => label));
  const without = result.without && goneOf(result.without, query, options, feels);
  return (
    <main id="content" className={ground ? "on-planet" : undefined}>
      <PageHead title={title} description={`${title}, the best known first, each with one score from critics and players.`} path={result.games.length > 0 ? knownAs(query) : null} />
      <CanFly />
      {ground && <Stage data={ground} tried={tried} line={line} />}
      <Line ref={line} found={result} text={query.text} wish={wish} options={options} feels={feels} address={GAMES} onTry={onTry} onChoose={onChoose} way={<WayToCharts query={wish.query} left={loaderData.left} without={without} />} />
      {ground && !hasPlaces && result.games.length > 0 && <Unplaced games={result.games} />}
      {ground && named && <Named game={named} />}
      {ground && result.games.length === 0 && <Nothing text={query.text} />}
      <h1 className="planet-title">{title}</h1>
      <OnGround hasPlanet={ground !== null}><GamesList data={loaderData} query={query} order={wish.query.sort} /></OnGround>
      {ground && <Credits />}
    </main>
  );
}

const ALL_BY: Record<CatalogQuery["sort"], string> = {
  popular: "All games",
  relevance: "All games",
  best: "The highest scores",
  newest: "The newest games",
  name: "All games from A to Z",
};

/** The address that search engines keep. One genre, theme, platform or wish for company is a list that somebody may look for, and Charts have it. A search, or two filters at once, are endless. */
function knownAs({ genre, theme, platform, play, ...rest }: CatalogQuery): string | null {
  const chosen = [genre, theme, platform, play].filter((filter) => filter !== null);
  const isPlain = catalogPath({ ...rest, genre: null, theme: null, platform: null, play: null, side: "both" }) === GAMES.base;
  if (!isPlain || chosen.length > 1) return null;
  return chosen.length === 0 ? GAMES.base : CHARTS.write({ ...rest, genre, theme, platform, play, sort: "best", side: "both" });
}

/** What someone is looking at, in the words of their own choices. */
function titleOf({ text, sort, from, to }: CatalogQuery, chosen: string[]): string {
  if (text) return `Games for "${text}"`;
  if (chosen.length === 1 && from !== null && from === to) return `Games of ${from}`;
  return chosen.length > 0 ? chosen.join(", ") : ALL_BY[sort];
}
