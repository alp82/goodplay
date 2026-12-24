import { useRef } from "react";
import { Link, type ShouldRevalidateFunctionArgs, useNavigation } from "react-router";
import { planetFile } from "../../core/planet/address.ts";
import { canBeUnknown, type CatalogQuery, catalogPath, readCatalogQuery, withSide } from "../../core/catalog/query.ts";
import { cardsOf, findGames } from "../../core/catalog/search.ts";
import { games as countOf } from "../account/words.ts";
import { EmptySpot } from "../components/empty-spot";
import { chosenFilters, Filters, WithoutFilters } from "../components/filters";
import { PageHead } from "../components/page-head";
import { Pages } from "../components/pages";
import { PickOne } from "../components/pick";
import { SideSwitch, useSide } from "../components/side";
import { Wall } from "../components/wall";
import { planet } from "../planet.server";
import { CanFly } from "../planet/can-fly";
import { Grip, useFilterInSight, useGoesThere } from "../planet/grip";
import { type PlanetData, Stage } from "../planet/stage";
import { biggestFirst } from "../wall/cover-size.ts";
import { sql } from "../database.server";
import { readFilterOptions } from "../filter-options.server.ts";
import type { Route } from "./+types/games";

export async function loader({ url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const isWanted = planet.shown !== null && looksFor(query);
  const [{ placed, ...result }, options, others, from] = await Promise.all([
    findGames(sql, query, undefined, { withPlaces: isWanted }),
    readFilterOptions(),
    canBeUnknown(query.play) ? findGames(sql, { ...query, perhaps: !query.perhaps, page: 1 }) : null,
    comesFrom(url.searchParams.get("at")),
  ]);
  const ground = groundFor(result.games.map(({ id }) => id), isWanted ? placed : null);
  return { query, result, options, others: others && { total: others.total, hasMoreThanTotal: others.hasMoreThanTotal }, planet: ground && { ...ground, from } };
}

/** Whether somebody looks for certain games. Another order alone finds all of them. */
const looksFor = ({ text, genre, theme, platform, from, to, score, play }: CatalogQuery): boolean => text !== "" || [genre, theme, platform, from, to, score, play].some((filter) => filter !== null);

/** What the browser needs to show the list on the planet, or null as long as there is none. */
function groundFor(listed: number[], placed: number[] | null): Omit<PlanetData, "from"> | null {
  const { shown } = planet;
  if (!shown) return null;
  const { file, index, map } = shown;
  const numbers = placed?.flatMap((id) => index.get(id) ?? []) ?? null;
  const bits = Buffer.alloc(Math.ceil(index.size / 8));
  for (const number of numbers ?? []) bits[number >> 3]! |= 1 << (number & 7);
  return {
    file: planetFile(file), start: map.start, best: numbers?.[0] ?? null,
    found: numbers && bits.toString("base64"),
    places: Object.fromEntries(listed.map((id) => [id, index.get(id)]).filter(([, place]) => place !== undefined)),
  };
}

/** The game whose page somebody comes from, when it has a place. */
async function comesFrom(id: string | null): Promise<PlanetData["from"]> {
  const { shown } = planet;
  const index = shown?.index.get(Number(id));
  if (!shown || index === undefined) return null;
  const [card] = await cardsOf(sql, [Number(id)]);
  return { index, image: card?.coverImageId ?? null, tall: shown.grid.height * (shown.map.places[index]!.isLarge ? 2 : 1) };
}

/** Another side needs other games only where scores choose or sort them. Otherwise the wall changes without asking the server. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const before = readCatalogQuery(currentUrl.searchParams);
  const next = readCatalogQuery(nextUrl.searchParams);
  const sameGames = catalogPath({ ...before, side: "both" }) === catalogPath({ ...next, side: "both" });
  const byScore = next.sort === "best" || next.score !== null;
  return before.side !== next.side && sameGames && !byScore ? false : defaultShouldRevalidate;
}

export default function Games({ loaderData }: Route.ComponentProps) {
  const { result, options, others, planet: ground } = loaderData;
  const list = useRef<HTMLDivElement>(null);
  const goesThere = useGoesThere(list);
  useFilterInSight(list);
  const side = useSide();
  const query = { ...loaderData.query, side };
  const busy = useNavigation().state === "loading";
  // Popularity has no order that anyone could check, so there the wall may open with its biggest cover.
  const games = query.sort === "popular" ? biggestFirst(result.games, side) : result.games;
  const title = titleOf(query, chosenFilters(query, options).map(({ label }) => label));
  // Whoever asks for something gets it beside the planet. Everybody else begins with the planet alone.
  const isBeside = catalogPath({ ...query, side: "both" }) !== "/games";
  return (
    <main id="content" className={ground ? "on-planet" : undefined} data-beside={(ground && isBeside) || undefined}>
      <PageHead title={title} description={`${title}, the best known first, each with one score from critics and players.`} path={result.games.length > 0 ? plainListPath(query) : null} />
      <CanFly />
      {ground && <Stage data={ground} list={list} />}
      <div className="planet-list" ref={list} data-waits={(ground && !isBeside && !goesThere) || undefined}>
        {ground && !isBeside && <Grip list={list} />}
        <div className="title-line">
          <h1>{title}</h1>
          <p>
            <output>{countText(result)}</output>
            {result.total > 0 && others?.total ? " and " : " "}
            <Others query={query} others={others} />
          </p>
        </div>
        <Filters query={query} options={options}>
          <PickOne games={games} />
        </Filters>
        <section aria-label="Results" aria-busy={busy} className="results">
          {games.length > 0 ? (
            <>
              <SideSwitch />
              <Wall games={games} inOrder={query.sort !== "popular"} first={!ground || isBeside} note={(game) => foundAs(game, query.text)} />
            </>
          ) : (
            <EmptySpot>
              <h2>Nobody here but a ghost</h2>
              <WithoutFilters query={query} options={options} />
              <p>
                <Others query={query} others={others} className="button" />{" "}
                <Link to={withSide("/games", side)} className={others?.total ? "button quiet" : "button"}>
                  Show all games
                </Link>
              </p>
            </EmptySpot>
          )}
          <Pages page={query.page} count={result.pageCount} more={result.hasMoreThanTotal} to={(page) => catalogPath({ ...query, page })} />
        </section>
      </div>
    </main>
  );
}

interface OthersProps {
  query: CatalogQuery;
  others: Route.ComponentProps["loaderData"]["others"];
  className?: string;
}

/**
 * For most games nobody says how many can play, or where. Such a list says at
 * its top that there may be more, and leads to them. Those have the way back.
 */
function Others({ query, others, className }: OthersProps) {
  if (!others?.total) return null;
  return (
    <Link to={catalogPath({ ...query, perhaps: !query.perhaps, page: 1 })} className={className}>
      {others.total.toLocaleString("en")}
      {others.hasMoreThanTotal && "+"} {query.perhaps ? "for sure" : "perhaps"}
    </Link>
  );
}

const ALL_BY: Record<CatalogQuery["sort"], string> = {
  popular: "All games",
  relevance: "All games",
  best: "The highest scores",
  newest: "The newest games",
  name: "All games from A to Z",
};

/** One genre, theme, platform or wish for company is a list that somebody may look for. A search, an order or two filters at once are endless. */
function plainListPath({ genre, theme, platform, play, ...rest }: CatalogQuery): string | null {
  const chosen = [genre, theme, platform, play].filter((filter) => filter !== null);
  const isPlain = catalogPath({ ...rest, genre: null, theme: null, platform: null, play: null, side: "both" }) === "/games";
  return isPlain && chosen.length <= 1 ? catalogPath({ ...rest, genre, theme, platform, play, side: "both" }) : null;
}

/** What someone is looking at, in the words of their own choices. */
function titleOf({ text, sort, side, from, to }: CatalogQuery, chosen: string[]): string {
  if (text) return `Games for "${text}"`;
  if (chosen.length === 1 && from !== null && from === to) return `Games of ${from}`;
  if (chosen.length === 0 && sort === "best" && side !== "both") return `${ALL_BY.best} from ${side}`;
  return chosen.length > 0 ? chosen.join(", ") : ALL_BY[sort];
}

/**
 * Another name that led to a game. It explains nothing when the game's own
 * name has the words too. There is little room, so the game's own name is left
 * out of the other one: LEGO Dimensions was found as "… Gollum Fun Pack".
 */
function foundAs({ name, matchedName }: { name: string; matchedName: string | null }, text: string): string | null {
  const own = name.toLowerCase();
  const obvious = text.toLowerCase().split(/\s+/).every((word) => own.includes(word));
  if (!matchedName || obvious) return null;
  const at = matchedName.toLowerCase().indexOf(own);
  const rest = at < 0 ? "" : matchedName.slice(at + own.length).replace(/^[\s:,–—-]+/, "");
  return rest ? `Found as … ${rest}` : `Found as ${matchedName}`;
}

function countText({ games, total, hasMoreThanTotal, listed }: Route.ComponentProps["loaderData"]["result"]): string {
  if (total === 0) return "No game matches.";
  if (games.length === 0) return "There is nothing on this page.";
  if (listed !== null) return countOf(listed);
  if (hasMoreThanTotal) return `More than ${total.toLocaleString("en")} games`;
  return countOf(total);
}
