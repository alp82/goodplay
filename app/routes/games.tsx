import { type RefObject, useLayoutEffect, useRef } from "react";
import { Link, type ShouldRevalidateFunctionArgs, useNavigation, useNavigationType } from "react-router";
import { planetFile } from "../../core/planet/address.ts";
import { canBeUnknown, type CatalogQuery, catalogPath, readCatalogQuery, withSide } from "../../core/catalog/query.ts";
import { cardsOf } from "../../core/catalog/search.ts";
import type { FoundPage, Let } from "../../core/find/index.ts";
import { games as countOf } from "../account/words.ts";
import { EmptySpot } from "../components/empty-spot";
import { chosenFilters, Order, WithoutFilters } from "../components/filters";
import { Line } from "../components/line/line";
import { useWish } from "../components/line/use-wish.ts";
import { PageHead } from "../components/page-head";
import { Pages } from "../components/pages";
import { PickOne } from "../components/pick";
import { SideSwitch, useSide } from "../components/side";
import { Wall } from "../components/wall";
import { onPlanet, planet } from "../planet.server";
import { CanFly } from "../planet/can-fly";
import { Grip, useGoesThere } from "../planet/grip";
import { type PlanetData, Stage } from "../planet/stage";
import { useTried } from "../planet/tried.ts";
import { biggestFirst } from "../wall/cover-size.ts";
import { sql } from "../database.server";
import { readFilterOptions } from "../filter-options.server.ts";
import { findWished } from "../wished.server.ts";
import type { Route } from "./+types/games";

export async function loader({ request, url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const isWanted = planet.shown !== null && looksFor(query);
  const [{ placed, ...result }, options, others, from] = await Promise.all([
    findWished(query, request, isWanted),
    readFilterOptions(),
    canBeUnknown(query.play) ? findWished({ ...query, perhaps: !query.perhaps, page: 1 }, request, false) : null,
    comesFrom(url.searchParams.get("at")),
  ]);
  const { shown } = planet;
  const ground = shown && { file: planetFile(shown.file), start: shown.map.start, from, ...((isWanted && onPlanet(placed)) || { found: null, first: [] }) };
  return { query, result, options, others: others !== null && others.without === null ? { total: others.total, hasMoreThanTotal: others.hasMoreThanTotal } : null, planet: ground };
}

/** Whether somebody looks for certain games. Another order alone finds all of them. */
const looksFor = ({ text, genre, theme, platform, from, to, score, play }: CatalogQuery): boolean => text !== "" || [genre, theme, platform, from, to, score, play].some((filter) => filter !== null);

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
  const line = useRef<HTMLElement>(null);
  const goesThere = useGoesThere(list);
  const side = useSide();
  const query = { ...loaderData.query, side };
  const wish = useWish(query);
  const { tried, onTry, onChoose } = useTried(wish.query, catalogPath(query));
  const busy = useNavigation().state === "loading";
  const chosenBy = catalogPath({ ...query, side: "both" });
  useListInSight(list, chosenBy, query.page);
  // Popularity has no order that anyone could check, so there the wall may open with its biggest cover.
  const games = query.sort === "popular" ? biggestFirst(result.games, side) : result.games;
  const title = titleOf(query, chosenFilters(query, options).map(({ label }) => label));
  return (
    <main id="content" className={ground ? "on-planet" : undefined}>
      <PageHead title={title} description={`${title}, the best known first, each with one score from critics and players.`} path={result.games.length > 0 ? plainListPath(query) : null} />
      <CanFly />
      {ground && <Stage data={ground} tried={tried} line={line} list={list} />}
      <Line ref={line} found={result} text={query.text} wish={wish} options={options} onTry={onTry} onChoose={onChoose} />
      <div className="planet-list" ref={list} data-waits={(ground && !goesThere) || undefined}>
        {ground && <Grip list={list} />}
        <div className="title-line">
          <h1>{title}</h1>
          <p>
            <output>{result.without ? "Nothing is all of that." : countText(result)}</output>
            {result.total > 0 && others?.total && !result.without ? " and " : " "}
            <Others query={query} others={others} />
            {result.without && others?.total ? " or " : ""}
            {result.without && <Without found={{ ...result, without: result.without }} query={query} options={options} />}
          </p>
        </div>
        <section aria-label="Results" aria-busy={busy} className="results">
          {games.length > 0 ? (
            <>
              <div className="list-tools">
                <SideSwitch />
                <Order query={wish.query} onOrder={(sort) => wish.ask({ sort })} />
                <PickOne games={games} />
              </div>
              <Wall games={games} chosenBy={chosenBy} inOrder={query.sort !== "popular"} first={!ground} note={(game) => foundAs(game, query.text)} />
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
          <Pages page={query.page} count={result.pageCount} more={result.hasMoreThanTotal} stays to={(page) => catalogPath({ ...query, page })} />
        </section>
      </div>
    </main>
  );
}

/** Another page of the list begins at its top, and so does another list for whoever has read on in the one before. The planet above would hide it otherwise. */
function useListInSight(list: RefObject<HTMLElement | null>, chosenBy: string, page: number): void {
  const isBack = useNavigationType() === "POP";
  const before = useRef({ chosenBy, page });
  useLayoutEffect(() => {
    const last = before.current;
    before.current = { chosenBy, page };
    if (last.chosenBy === chosenBy || isBack) return;
    const { top } = list.current!.getBoundingClientRect();
    if (last.page !== page || top < 0) list.current!.scrollIntoView({ block: "start", behavior: "instant" });
  }, [list, chosenBy, page, isBack]);
}

/** Nothing is all that was asked for. The list has the games that lack one thing, and this lets go of it. */
function Without({ found: { without: { what, words, query: rest }, total, hasMoreThanTotal }, query, options }: { found: Pick<FoundPage, "total" | "hasMoreThanTotal"> & { without: Let }; query: CatalogQuery; options: Route.ComponentProps["loaderData"]["options"] }) {
  const gone = chosenFilters(query, options).find((chosen) => chosen.what === what)?.label;
  return (
    <Link to={catalogPath({ ...rest, side: query.side })} preventScrollReset>
      {total.toLocaleString("en")}
      {hasMoreThanTotal && "+"} without {words === null ? gone : `“${words}”`}
    </Link>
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
