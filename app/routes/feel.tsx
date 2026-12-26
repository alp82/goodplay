import { lazy, type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { data, redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { getStartPage, type StartPage } from "../../core/catalog/overview.ts";
import { readCatalogQuery, readSide, type Side, withSide } from "../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { CHARTS } from "../charts/address.ts";
import { useAnew } from "../components/anew.ts";
import { Credits } from "../components/credits";
import { Begin } from "../components/feel/begin";
import { FeelLine } from "../components/feel/feel-line";
import { watchTouch } from "../components/feel/flow";
import type { Offered } from "../components/feel/offer";
import { saysOf } from "../components/feel/sentence";
import { useChanges } from "../components/feel/use-changes.ts";
import { Count } from "../components/line/count";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { Nothing, Unplaced } from "../components/unplaced";
import { sql } from "../database.server";
import { readBeginning } from "../feel/beginning.server.ts";
import { foundByFeel, leftByFeel, queryOf } from "../feel/found.server.ts";
import type { FeelAnswer } from "../feel/ideas.server.ts";
import { HOME, SEARCH } from "../feel/path.ts";
import { readChoices } from "../feel/platforms.server.ts";
import { amongParams, EMPTY_MIX, isEmptyMix, type Mix, mixPath, readAmong, readMix } from "../feel/query.ts";
import { canGuess } from "../feel/riddle.server.ts";
import { CanFly } from "../planet/can-fly";
import { OnGround } from "../planet/on-ground";
import { Stage } from "../planet/stage";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { groupPath, wordPath } from "../word-planet/groups.ts";
import { gamesAmong } from "../word-planet/among.server.ts";
import { askQuietly } from "../word-planet/quietly.ts";
import { WordStage } from "../word-planet/stage";
import { isSpoiler } from "../word-planet/spoilers.ts";
import type { Opened, WordPlanet } from "../word-planet/start.ts";
import { useAddress } from "../word-planet/use-address.ts";
import { useSteps } from "../word-planet/use-steps.ts";
import { calledThere, examplesOf, type Place, readGround, readPlace, wordsOf } from "../word-planet.server.ts";
import type { Route } from "./+types/feel";
import "../feel.css";
import "../feel-list.css";
import "../line.css";
import "../veil.css";
import "../word-planet.css";

const FeelList = lazy(() => import("../components/feel/feel-list"));

const NOTHING: Omit<FeelAnswer, "more" | "less" | "never"> = { games: [], ideas: [], like: [], labels: {}, total: 0, pageCount: 0, searched: 0 };

export async function loader({ url, request, params }: Route.LoaderArgs) {
  const place = readPlace(params.first, params.second, params.third);
  if (!place) throw data(null, { status: 404 });
  const side = readSide(url.searchParams);
  const [isSearch, among] = [url.pathname === SEARCH, readAmong(url.searchParams)];
  const mix: Mix = isSearch ? readMix(url.searchParams) : { ...EMPTY_MIX, among };
  const slugs = place.shows === "word" ? place.words.map(({ slug }) => slug) : [];
  const query = queryOf(mix, slugs, side);
  // Below the planet there was a list with many pages. All of its games are in "Top games".
  if (url.pathname !== HOME && readCatalogQuery(url.searchParams).page > 1) throw redirect(CHARTS.write({ ...query, sort: query.words || query.feel ? "best" : "popular", page: 1 }), 301);
  // Asking for no word is the start page, and that has one address.
  if (isSearch && isEmptyMix(mix)) throw redirect(mixPath(mix, { side }), 301);
  const shows = isSearch ? "games" : place.shows;
  const answers: Mix = place.shows === "word" ? { ...mix, wishes: place.words.map(({ address }) => ({ key: address, amount: "more" })) } : mix;
  const visitor = visitorOf(request);
  const [answer, first, options, guesses, ground, found] = await Promise.all([
    answerFor(shows, place, answers, request),
    shows === "start" && amongParams(among).length === 0 ? readFirst(side) : null,
    readChoices(), canGuess(sql), readGround(),
    shows === "games" ? foundByFeel(mix, side, visitor) : leftByFeel(query, visitor).then((left) => ({ query, left, globe: null, hasPlaces: true })),
  ]);
  stillThere(mix, side, answer);
  const { games, ideas, like, total, pageCount, searched } = answer;
  const labels = { ...answer.labels, ...calledThere([...answers.wishes.map(({ key }) => key), ...Object.keys(answer.labels)]) };
  return {
    shows, path: pathOf(place), first, at: place.shows === "word" ? place.words.map(({ address }) => address) : [],
    group: place.shows === "group" ? { name: place.group.name, area: place.group.area, words: wordsOf(place.group) } : null,
    mix, answers, own: null, games, ideas, like, total, pageCount, searched, labels, ...found, shared: { options, guesses, ground },
  };
}

/** The place on the planet that an address names. A search names none, and neither does the start page. */
const pathOf = (place: Place): string => (place.shows === "word" ? wordPath(place.words.map(({ slug }) => slug)) : place.shows === "group" ? groupPath(place.group.name) : HOME);

/** How many of the best hang among the popular ones, so that the wall shows how big a cover can get. */
const BEST_ON_WALL = 3;

/** The lists of the start page. Of the best only those that hang on its wall. */
async function readFirst(side: Side): Promise<StartPage> {
  const { best, ...lists } = await getStartPage(sql, side);
  return { ...lists, best: best.slice(0, BEST_ON_WALL) };
}

async function answerFor(shows: "games" | Place["shows"], place: Place, answers: Mix, request: Request) {
  if (shows === "group") return NOTHING;
  if (shows === "start" && amongParams(answers.among).length === 0) {
    // Without ideas the question is still a good one.
    const { ideas, labels } = await readBeginning().catch(() => NOTHING);
    return { ...NOTHING, ideas, labels };
  }
  const [only] = answers.wishes;
  const isOne = only?.amount === "more" && answers.wishes.length === 1 && answers.like.length === 0;
  const stand = place.shows === "word" || isOne ? await examplesOf(answers.wishes.map(({ key }) => key), await gamesAmong(new URLSearchParams(amongParams(answers.among)))) : undefined;
  return calculateForPage("feel", { mix: answers, page: 1, examples: stand }, visitorOf(request));
}

/**
 * With "Your taste" the browser asks for the games itself, because only there
 * somebody's own games are known. The server renders the page for everybody,
 * and where too little is known about them, that one stays.
 */
export async function clientLoader({ url, request, serverLoader }: Route.ClientLoaderArgs) {
  const mix = readMix(url.searchParams);
  const form = formNow();
  const isKnown = url.pathname === SEARCH && mix.me && form.games.filter(({ verdict }) => verdict === "loved").length >= ENOUGH_LOVED;
  const answer = isKnown ? await askOnce("feel", form, { search: url.search }, request.signal).catch(() => "failed" as const) : null;
  if (!answer || answer === "failed") {
    // A search is a question, and whoever asks hears that there is no answer.
    const said = await (url.pathname === SEARCH ? serverLoader() : askQuietly(serverLoader, request.signal));
    return { ...said, own: answer ?? false };
  }
  stillThere(mix, readSide(url.searchParams), answer);
  return { ...answer, shows: "games" as const, path: HOME, first: null, at: [], group: null, mix, answers: mix, own: true, shared: null };
}
clientLoader.hydrate = true as const;

/** A game that an old link starts from may be gone. The rest of its search is still a good one. */
function stillThere(mix: Mix, side: Side, { like }: { like: { id: number }[] }) {
  if (like.length < mix.like.length) throw redirect(mixPath({ ...mix, like: like.map(({ id }) => id) }, { side }));
}

/** Another side changes which scores one sees, and the browser knows that by itself. The highest scores of the start page are others then. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const [before, next] = [currentUrl, nextUrl].map((url) => withSide(url.pathname + url.search, "both"));
  return before === next && currentUrl.search !== nextUrl.search && nextUrl.pathname !== HOME ? false : defaultShouldRevalidate;
}

type Data = Route.ComponentProps["loaderData"];

/** What the server says once: the planet, and what can be chosen. The wall for somebody's own taste comes without it. */
function useShared({ shared }: Data): NonNullable<Data["shared"]> {
  const [first, setFirst] = useState(shared);
  if (first === null && shared !== null) setFirst(shared);
  return first ?? shared ?? { options: { genres: [], themes: [], platforms: [] }, guesses: false, ground: null };
}

/** Whether the wall for somebody's own taste still comes, or didn't. */
const ownOf = ({ own, answers }: Data): "failed" | "comes" | null => (own === "failed" ? "failed" : answers.me && own === null ? "comes" : null);

/** The games of a sentence, on the planet of all games. Those that have no place there stand before it. */
function Found({ data: { globe, left, hasPlaces, games }, line }: { data: Route.ComponentProps["loaderData"]; line: RefObject<HTMLElement | null> }) {
  return (
    <>
      {globe && <Stage data={globe} tried={null} line={line} />}
      {left !== null && left.count > 0 && !hasPlaces && <Unplaced games={games} />}
    </>
  );
}

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, shows, path, left } = loaderData;
  const { options, guesses, ground } = useShared(loaderData);
  const side = useSide();
  const changes = useChanges(answered, loaderData.labels);
  const [offered, setOffered] = useState<Offered[]>([]);
  const line = useRef<HTMLElement>(null);
  useEffect(watchTouch, []);
  // Of somebody whose taste isn't known, "your taste" says nothing.
  const isStranger = answered.me === true && loaderData.own === false;
  const taste = { suits: changes.mix.me === true && !isStranger, isStranger };
  const says = saysOf(changes, loaderData.like, taste.suits);
  const isSearch = shows === "games";
  const among = String(new URLSearchParams(amongParams(changes.mix.among)));
  const { follow, wasLed, returns } = useAddress(path, { follows: !isSearch, among });
  const planet = useRef<WordPlanet>(null);
  const goes = useSteps(path, isSearch, planet);
  useAnew(() => (planet.current ? planet.current.startOver() : scrollTo({ top: 0, behavior: "instant" })));
  const open = useCallback((words: Opened[]) => follow(words.map(({ slug }) => slug).toSorted()), [follow]);
  const title = titleOf(loaderData, says);
  return (
    <main id="content" className={ground ? "feel on-planet" : "feel"} data-place={placeOf(loaderData, title)}>
      <Head of={loaderData} says={says} />
      <CanFly />
      {ground && isSearch && <Found data={loaderData} line={line} />}
      {ground && !isSearch && <WordStage ground={ground} path={path} at={loaderData.at} group={loaderData.group?.name ?? null} wasLed={wasLed} returns={returns} words={changes.mix.wishes.map(({ key }) => key)} among={among} line={line} onOpen={open} onOffer={setOffered} onLevel={goes} handle={planet} />}
      <FeelLine
        ref={line} changes={changes} like={loaderData.like} says={says} side={side} options={options} offered={offered}
        count={<Count left={left} />} begin={<Begin changes={changes} rows={loaderData.ideas} guesses={guesses} taste={taste} side={side} />}
      />
      {ground && left?.count === 0 && <Nothing text="" />}
      <h1 className="planet-title">{loaderData.group?.name ?? title}</h1>
      <OnGround hasPlanet={ground !== null}>
        <FeelList data={loaderData} changes={changes} platforms={options.platforms} guesses={guesses} taste={{ ...taste, own: ownOf(loaderData) }} />
      </OnGround>
      {ground && <Credits />}
    </main>
  );
}

const ASKS = "What do you feel like playing?";

function titleOf({ shows, answers, labels }: Data, says: string): string {
  if (shows === "word") return saysOf({ mix: answers, labels }, [], false);
  return shows === "games" && says ? says : ASKS;
}

/** The page's name for whoever comes back to it. Open words are called there as the planet calls them (`calledBy`). */
function placeOf({ shows, group, answers, labels }: Data, title: string): string {
  if (shows === "start") return "By feel";
  if (shows === "word") return answers.wishes.map(({ key }) => labels[key] ?? title).join(" + ");
  return group?.name ?? title;
}

/** Every sentence is another page, and there is no end of them, nor of two words together. Search engines know each word, each group, and the page without any. */
function Head({ of, says }: { of: Data; says: string }) {
  const { shows, path, group, at, games, total } = of;
  if (group) return <PageHead title={`${group.name}: games by feel`} description={`Games by what is in them and how they feel: ${group.words.slice(0, 12).map(({ text }) => text).join(", ")}${group.words.length > 12 ? " and more" : ""}.`} path={path} />;
  if (shows === "word") {
    const word = titleOf(of, "");
    const names = games.slice(0, 3).map(({ name }) => name).join(", ");
    // A game's name would give its ending away.
    const what = at.some(isSpoiler) ? `${total.toLocaleString("en")} games` : `${names}${total > 3 ? ` and ${(total - 3).toLocaleString("en")} more games` : ""}`;
    return <PageHead title={`${word}: games by feel`} description={`${word}: ${what}, each with one score from critics and players.`} path={at.length === 1 && amongParams(of.mix.among).length === 0 && games.length > 0 ? path : null} />;
  }
  if (shows === "start") return <PageHead title="GoodPlay: find a game worth playing" description="Search video games of all kinds, with one score from critics and players and where it comes from." path={HOME} />;
  return <PageHead title={says || "Games by feel"} path={null} />;
}
