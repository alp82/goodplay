import { lazy, useCallback, useEffect, useRef, useState } from "react";
import { again } from "../components/again.ts";
import { data, redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { getStartPage, type StartPage } from "../../core/catalog/overview.ts";
import { readCatalogQuery, readSide, type Side, withSide } from "../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { CHARTS } from "../charts/address.ts";
import { useAnew } from "../components/anew.ts";
import type { Choice } from "../computer/parts.ts";
import { useForComputer } from "../computer/use-for.ts";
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
import { Nothing } from "../components/unplaced";
import { sql } from "../database.server";
import { readBeginning } from "../feel/beginning.server.ts";
import { leftByFeel, queryOf, wordDetails } from "../feel/found.server.ts";
import type { FeelAnswer } from "../feel/ideas.server.ts";
import { HOME, SEARCH } from "../feel/path.ts";
import { readChoices } from "../feel/platforms.server.ts";
import { amongParams, EMPTY_MIX, forMe, isEmptyMix, type Mix, mixPart, mixPath, readAmong, readMix, wishText, withoutGame, withoutWish } from "../feel/query.ts";
import { canGuess } from "../feel/riddle.server.ts";
import { CanFly, useCanFly } from "../planet/can-fly";
import { OnGround, usePlanet } from "../planet/on-ground";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { GROUP, groupPath, wordPath } from "../word-planet/groups.ts";
import { gamesAmong } from "../word-planet/among.server.ts";
import { askQuietly } from "../word-planet/quietly.ts";
import { WordStage } from "../word-planet/stage";
import { isSpoiler } from "../word-planet/spoilers.ts";
import type { Opened, WordPlanet } from "../word-planet/start.ts";
import { useAddress } from "../word-planet/use-address.ts";
import { useSteps } from "../word-planet/use-steps.ts";
import { calledThere, examplesOf, movedGroup, type Place, readGround, readPlace, wordsOf } from "../word-planet.server.ts";
import type { Route } from "./+types/feel";
import "../feel.css";
import "../feel-list.css";
import "../line.css";
import "../veil.css";
import "../word-planet.css";
import * as say from "../texts/feel.ts";
import { inOwnTitles } from "../titles.server.ts";
import { whatToPlay } from "../texts/feel.ts";
import { byFeel } from "../texts/frame.tsx";
import { withoutRoot } from "../../core/language.ts";
import { noteNothing } from "../insight.ts";

const FeelList = lazy(again(() => import("../components/feel/feel-list")));

const NOTHING: Omit<FeelAnswer, "more" | "less" | "never"> = { games: [], ideas: [], like: [], labels: {}, total: 0, pageCount: 0, searched: 0 };

export async function loader({ url, request, params }: Route.LoaderArgs) {
  const moved = movedGroup(params.first, params.second, params.third);
  if (moved) throw redirect(moved + url.search, 301);
  const place = readPlace(params.first, params.second, params.third);
  if (!place) throw data(null, { status: 404 });
  const side = readSide(url.searchParams);
  const isSearch = withoutRoot(url.pathname) === SEARCH;
  const mix: Mix = withoutRoot(url.pathname) === HOME ? { ...EMPTY_MIX, among: readAmong(url.searchParams) } : readMix(url.searchParams);
  const slugs = place.shows === "word" ? place.words.map(({ slug }) => slug) : [];
  const query = queryOf(mix, slugs, side);
  // Below the planet there was a list with many pages. All of its games are in "Top games".
  if (withoutRoot(url.pathname) !== HOME && readCatalogQuery(url.searchParams).page > 1) throw redirect(CHARTS.write({ ...query, sort: query.words || query.feel ? "best" : "popular", page: 1 }), 301);
  // Asking for no word is the start page, and that has one address.
  if (isSearch && isEmptyMix(mix)) throw redirect(mixPath(mix, { side }), 301);
  const shows = isSearch ? "games" : place.shows;
  const at = place.shows === "word" ? place.words.map(({ address }) => address) : [];
  // What is open belongs to what the page answers, and not to the line.
  const answers: Mix = { ...mix, wishes: [...at.map((key) => ({ key, amount: "more" as const })), ...mix.wishes.filter(({ key }) => !at.includes(key))] };
  const visitor = visitorOf(request);
  const [answer, first, options, guesses, ground, left] = await Promise.all([
    answerFor(shows, place, { mix, answers }, request),
    shows === "start" && amongParams(mix.among).length === 0 ? readFirst(side) : null,
    readChoices(), canGuess(sql), readGround(),
    leftByFeel(query, visitor),
  ]);
  stillThere(mix, side, answer);
  const { games, ideas, like, total, pageCount, searched } = answer;
  const details = shows === "word" && left ? await wordDetails(query, visitor, left, games, at.some(isSpoiler)) : null;
  const labels = { ...answer.labels, ...calledThere([...answers.wishes.map(({ key }) => key), ...Object.keys(answer.labels)]) };
  return {
    shows, path: pathOf(place), first, at, details,
    group: place.shows === "group" ? { name: place.group.name, area: place.group.area, words: wordsOf(place.group) } : null,
    mix, answers, own: null, games, ideas, like, total, pageCount, searched, labels, query, left, shared: { options, guesses, ground },
  };
}

/** The place on the planet that an address names. A search names none, and neither does the start page. */
const pathOf = (place: Place): string => (place.shows === "word" ? wordPath(place.words.map(({ slug }) => slug)) : place.shows === "group" ? groupPath(place.group.en) : HOME);

/** How many of the best hang among the popular ones, so that the wall shows how big a cover can get. */
const BEST_ON_WALL = 3;

/** The lists of the start page. Of the best only those that hang on its wall. */
async function readFirst(side: Side): Promise<StartPage> {
  const { best, ...lists } = await inOwnTitles(await getStartPage(sql, side));
  return { ...lists, best: best.slice(0, BEST_ON_WALL) };
}

async function answerFor(shows: "games" | Place["shows"], place: Place, { mix, answers }: { mix: Mix; answers: Mix }, request: Request) {
  if (shows === "group") return NOTHING;
  if (shows === "start" && amongParams(answers.among).length === 0) {
    // Without ideas the question is still a good one.
    const { ideas, labels } = await readBeginning().catch(() => NOTHING);
    return { ...NOTHING, ideas, labels };
  }
  const visitor = visitorOf(request);
  const [only] = answers.wishes;
  const isOne = only?.amount === "more" && answers.wishes.length === 1 && answers.like.length === 0;
  const open = place.shows === "word" ? place.words.map(({ address }) => address) : isOne ? [only.key] : null;
  const stand = open ? await examplesOf(open, await gamesAmong(mix, visitor)) : undefined;
  return calculateForPage("feel", { mix: answers, page: 1, examples: stand }, visitor);
}

/**
 * With "Your taste" the browser asks for the games itself, because only there
 * somebody's own games are known. The server renders the page for everybody,
 * and where too little is known about them, that one stays.
 */
export async function clientLoader({ url, request, params, serverLoader }: Route.ClientLoaderArgs) {
  const mix = readMix(url.searchParams);
  const form = formNow();
  const isSearch = withoutRoot(url.pathname) === SEARCH;
  const isKnown = withoutRoot(url.pathname) !== HOME && mix.me && form.games.filter(({ verdict }) => verdict === "loved").length >= ENOUGH_LOVED;
  const open = params.first === GROUP ? [] : [params.first, params.second, params.third].filter((slug) => slug !== undefined);
  const asks = isKnown ? askOnce("feel", form, { search: url.search, open }, request.signal).catch(() => "failed" as const) : null;
  // A word or a group that is open is the same for everybody. Only how many of its games are left isn't.
  const place = isSearch ? null : askQuietly(serverLoader, request.signal);
  const answer = (await asks) || null;
  if (place && answer && answer !== "failed") return { ...(await place), own: true, left: answer.left };
  if (!answer || answer === "failed") {
    // A search is a question, and whoever asks hears that there is no answer.
    const page = await (place ?? serverLoader());
    // How many everybody has left says nothing about them.
    return { ...page, own: answer ?? false, left: answer ? null : page.left };
  }
  stillThere(mix, readSide(url.searchParams), answer);
  return { ...answer, shows: "games" as const, details: null, path: HOME, first: null, at: [], group: null, mix, answers: mix, own: true, shared: null };
}
clientLoader.hydrate = true as const;

/** A game that an old link starts from may be gone. The rest of its search is still a good one. */
function stillThere(mix: Mix, side: Side, { like }: { like: { id: number }[] }) {
  if (like.length < mix.like.length) throw redirect(mixPath({ ...mix, like: like.map(({ id }) => id) }, { side }));
}

/** Another side changes which scores one sees, and the browser knows that by itself. The highest scores of the start page are others then. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const [before, next] = [currentUrl, nextUrl].map((url) => withSide(url.pathname + url.search, "both"));
  return before === next && currentUrl.search !== nextUrl.search && withoutRoot(nextUrl.pathname) !== HOME ? false : defaultShouldRevalidate;
}

type Data = Route.ComponentProps["loaderData"];

/** What the server says once: the planet, and what can be chosen. The wall for somebody's own taste comes without it. */
function useShared({ shared }: Data): NonNullable<Data["shared"]> {
  const [first, setFirst] = useState(shared);
  if (first === null && shared !== null) setFirst(shared);
  return first ?? shared ?? { options: { genres: [], themes: [], platforms: [] }, guesses: false, ground: null };
}

type Mine = Pick<Data, "left"> & Partial<Pick<Data, "games" | "pageCount">>;

/** With a computer other games are left. Those of the list are only asked for where it is seen. */
function useForMine(page: Data, isOnGround: boolean): Data {
  const canFly = useCanFly();
  const { mix, own, query } = page;
  const params = new URLSearchParams(mixPart(mix));
  if (query.words) params.set("of", query.words.join(","));
  if (isOnGround || !canFly) params.set("list", "1");
  const search = params.toString();
  const open = page.shows === "word" ? page.path.split("/").slice(2) : [];
  const isTheirs = own === true;
  const words = open.join();
  const by = useCallback(async ({ computer }: Choice, signal: AbortSignal) => {
    const answer = await askOnce("feel", formNow(), { search: `?${search}`, open: words.split(",").filter(Boolean), computer }, signal);
    return { left: answer?.left ?? null, ...(answer && { games: answer.games }) };
  }, [search, words]);
  const { own: mine } = useForComputer<Mine>(`/feel?${search}`, isTheirs ? by : null);
  return mine ? { ...page, ...mine } : page;
}

/** Whether the wall for somebody's own taste still comes, or didn't. */
const ownOf = ({ own, answers }: Data): "failed" | "comes" | null => (own === "failed" ? "failed" : answers.me && own === null ? "comes" : null);

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, path } = loaderData;
  const { options, guesses, ground: map } = useShared(loaderData);
  const { ground, switcher } = usePlanet(map);
  const own = useForMine(loaderData, ground === null);
  const { left } = own;
  const side = useSide();
  const changes = useChanges(answered, loaderData.labels);
  const [offered, setOffered] = useState<Offered[]>([]);
  const line = useRef<HTMLElement>(null);
  useEffect(watchTouch, []);
  // Of somebody whose taste isn't known, "your taste" says nothing.
  const isStranger = answered.me === true && loaderData.own === false;
  const taste = { suits: changes.mix.me === true && !isStranger, isStranger };
  const says = saysOf(changes, loaderData.like, taste.suits);
  const filter = mixPart(isStranger ? forMe(changes.mix, false) : changes.mix);
  const { follow, wasLed, returns } = useAddress(path, changes.mix);
  const planet = useRef<WordPlanet>(null);
  const goes = useSteps(path, planet);
  useAnew(() => (planet.current ? planet.current.startOver() : scrollTo({ top: 0, behavior: "instant" })));
  const open = useCallback((words: Opened[]) => follow(words.map(({ slug }) => slug).toSorted()), [follow]);
  const title = titleOf(loaderData, says);
  const isEmpty = left?.count === 0 || (own.shows === "games" && own.total === 0);
  useEffect(() => {
    if (isEmpty) noteNothing("feel", says || filter || path, 0);
  }, [isEmpty, says, filter, path]);
  return (
    <main id="content" className={ground ? "feel on-planet" : "feel"} data-place={placeOf(loaderData, title)}>
      <Head of={loaderData} says={says} />
      <CanFly />
      {switcher}
      {ground && <WordStage ground={ground} path={path} at={loaderData.at} group={loaderData.group?.name ?? null} wasLed={wasLed} returns={returns} words={changes.mix.wishes.map(({ key }) => key)} filter={filter} line={line} onOpen={open} onOffer={setOffered} onLevel={goes} handle={planet} />}
      <FeelLine
        ref={line} changes={changes} like={loaderData.like} says={says} side={side} options={options} isStart={loaderData.shows === "start"} offered={offered}
        count={<Count left={left} />} begin={<Begin changes={changes} rows={loaderData.ideas} guesses={guesses} taste={taste} side={side} />}
      />
      {ground && left?.count === 0 && <Nothing text="" without={lastOf(changes, loaderData)} />}
      <h1 className="planet-title">{loaderData.group?.name ?? title}</h1>
      <OnGround hasPlanet={ground !== null}>
        <FeelList data={own} changes={changes} platforms={options.platforms} guesses={guesses} taste={{ ...taste, own: ownOf(loaderData) }} />
      </OnGround>
      {ground && <Credits />}
    </main>
  );
}

/** What somebody asked for last, to take it away again: a word or a game. What else they have chosen has its cross in the line. */
function lastOf({ mix, labels, go }: ReturnType<typeof useChanges>, { like }: Data): { text: string; go: () => void } | null {
  const [wish, game] = [mix.wishes.at(-1), mix.like.at(-1)];
  if (wish) return { text: wishText(wish, mix.like.length > 0, labels), go: () => go(withoutWish(mix, wish.key)) };
  const name = like.find(({ id }) => id === game)?.name;
  return game === undefined || name === undefined ? null : { text: name, go: () => go(withoutGame(mix, game)) };
}

function titleOf({ shows, at, labels }: Data, says: string): string {
  if (shows === "word") return saysOf({ mix: { ...EMPTY_MIX, wishes: at.map((key) => ({ key, amount: "more" })) }, labels }, [], false);
  return shows === "games" && says ? says : whatToPlay;
}

/** The page's name for whoever comes back to it. Open words are called there as the planet calls them (`calledBy`). */
function placeOf({ shows, group, at, labels }: Data, title: string): string {
  if (shows === "start") return byFeel;
  if (shows === "word") return at.map((key) => labels[key] ?? title).join(" + ");
  return group?.name ?? title;
}

/** Every sentence is another page, and there is no end of them, nor of two words together. Search engines know each word, each group, and the page without any. */
function Head({ of, says }: { of: Data; says: string }) {
  const { shows, path, group, at, games, details } = of;
  if (group) return <PageHead title={say.wordByFeel(group.name)} description={say.groupIs(group.words.slice(0, 12).map(({ text }) => text), group.words.length > 12)} path={path} />;
  if (shows === "word") {
    const word = titleOf(of, "");
    return <PageHead title={say.wordByFeel(word)} description={details ? `${word}: ${details.description}` : undefined} path={at.length === 1 && mixPart(of.mix) === "" && games.length > 0 ? path : null} />;
  }
  if (shows === "start") return <PageHead title={say.start.title} description={say.start.is} path={HOME} />;
  return <PageHead title={says || say.gamesByFeel} path={null} />;
}
