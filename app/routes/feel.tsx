import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { data, redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { readCatalogQuery, readSide, withSide } from "../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { AllGroups, Group } from "../components/feel/all-words";
import { Answer } from "../components/feel/answer";
import { FeelLine } from "../components/feel/feel-line";
import { watchTouch } from "../components/feel/flow";
import type { Offered } from "../components/feel/offer";
import { saysOf } from "../components/feel/sentence";
import { useChanges } from "../components/feel/use-changes.ts";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { sql } from "../database.server";
import { readBeginning } from "../feel/beginning.server.ts";
import type { FeelAnswer } from "../feel/ideas.server.ts";
import { readChoices } from "../feel/platforms.server.ts";
import { amongParams, EMPTY_MIX, isEmptyMix, type Mix, mixPath, readMix } from "../feel/query.ts";
import { canGuess } from "../feel/riddle.server.ts";
import { CanFly } from "../planet/can-fly";
import { Grip, useGoesThere } from "../planet/grip";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { groupPath, wordPath } from "../word-planet/groups.ts";
import { WordStage } from "../word-planet/stage";
import { isAllOf, seeAll, seenNow } from "../word-planet/seen.ts";
import { isSpoiler } from "../word-planet/spoilers.ts";
import type { Opened, WordPlanet } from "../word-planet/start.ts";
import { UpAtOnce } from "../word-planet/up-at-once";
import { useAddress } from "../word-planet/use-address.ts";
import { useSteps } from "../word-planet/use-steps.ts";
import { useWay } from "../word-planet/use-way.ts";
import { calledThere, examplesOf, type Place, readGround, readPlace, wordsOf } from "../word-planet.server";
import type { Route } from "./+types/feel";
import "../feel.css";
import "../line.css";
import "../word-planet.css";

const WordList = lazy(() => import("../components/feel/word-list"));

const NOTHING: Omit<FeelAnswer, "more" | "less" | "never"> = { games: [], ideas: [], like: [], labels: {}, total: 0, pageCount: 0, searched: 0 };

export async function loader({ url, request, params }: Route.LoaderArgs) {
  const place = readPlace(params.first, params.second, params.third);
  if (!place) throw data(null, { status: 404 });
  const { page } = readCatalogQuery(url.searchParams);
  const mix = place.shows === "start" ? readMix(url.searchParams) : EMPTY_MIX;
  const answers: Mix = place.shows === "word" ? { ...EMPTY_MIX, wishes: place.words.map(({ address }) => ({ key: address, amount: "more" })) } : mix;
  const isAsked = !isEmptyMix(answers) || page > 1 || amongParams(mix.among).length > 0;
  const [answer, options, guesses, ground] = await Promise.all([answerFor(place, { answers, page, isAsked }, request), readChoices(), canGuess(sql), readGround()]);
  const path = pathOf(place);
  stillThere(url, { mix, page, path }, answer);
  const { games, ideas, like, total, pageCount, searched } = answer;
  const labels = { ...answer.labels, ...calledThere([...answers.wishes.map(({ key }) => key), ...Object.keys(answer.labels)]) };
  return {
    shows: isAsked && place.shows === "start" ? ("games" as const) : place.shows, path, at: place.shows === "word" ? place.words.map(({ address }) => address) : [],
    group: place.shows === "group" ? { name: place.group.name, area: place.group.area, words: wordsOf(place.group) } : null,
    mix, answers, page, own: null, games, ideas, like, total, pageCount, searched, labels, shared: { options, guesses, ground },
    // A page that was open when this version came looks for them here.
    platforms: options.platforms, guesses,
  };
}

/** The address of a place on the planet. A search has none, because all of it stands behind the "?". */
const pathOf = (place: Place): string => (place.shows === "word" ? wordPath(place.words.map(({ slug }) => slug)) : place.shows === "group" ? groupPath(place.group.name) : "/feel");

async function answerFor(place: Place, { answers, page, isAsked }: { answers: Mix; page: number; isAsked: boolean }, request: Request) {
  if (place.shows === "group") return NOTHING;
  if (!isAsked) return readBeginning();
  const [only] = answers.wishes;
  const isOne = only?.amount === "more" && answers.wishes.length === 1 && answers.like.length === 0 && amongParams(answers.among).length === 0;
  const stand = place.shows === "word" || isOne ? await examplesOf(answers.wishes.map(({ key }) => key)) : undefined;
  return calculateForPage("feel", { mix: answers, page, examples: stand }, visitorOf(request));
}

/**
 * With "Your taste" the browser asks for the wall itself, because only there
 * somebody's own games are known. The server renders the page for everybody,
 * and where too little is known about them, that wall stays.
 */
export async function clientLoader({ url, request, params, serverLoader }: Route.ClientLoaderArgs) {
  const mix = readMix(url.searchParams);
  const form = formNow();
  const isKnown = params.first === undefined && mix.me && form.games.filter(({ verdict }) => verdict === "loved").length >= ENOUGH_LOVED;
  const { page } = readCatalogQuery(url.searchParams);
  const answer = isKnown ? await askOnce("feel", form, { search: url.search }, request.signal).catch(() => "failed" as const) : null;
  if (!answer || answer === "failed") return { ...(await serverLoader()), own: answer ?? false };
  stillThere(url, { mix, page, path: "/feel" }, answer);
  return { ...answer, shows: "games" as const, path: "/feel", at: [], group: null, mix, answers: mix, page, own: true, shared: null };
}
clientLoader.hydrate = true as const;

/** The last pages of an old link may be gone, or a game that it starts from. The rest of its search is still a good one. */
function stillThere(url: URL, { mix, page, path }: { mix: Mix; page: number; path: string }, { games, like }: { games: unknown[]; like: { id: number }[] }) {
  const isGone = like.length < mix.like.length;
  const side = readSide(url.searchParams);
  if (isGone || (page > 1 && games.length === 0)) throw redirect(path === "/feel" ? mixPath({ ...mix, like: like.map(({ id }) => id) }, { side }) : withSide(path, side));
}

/** Another side changes how big the covers hang, and the browser knows that by itself. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  const [before, next] = [currentUrl, nextUrl].map((url) => withSide(url.pathname + url.search, "both"));
  return before === next && currentUrl.search !== nextUrl.search ? false : defaultShouldRevalidate;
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

const pageOf = ({ path, mix }: Data, page: number, side: Parameters<typeof withSide>[1]) => (path === "/feel" ? mixPath(mix, { side, page }) : withSide(page > 1 ? `${path}?page=${page}` : path, side));

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, shows, path } = loaderData;
  const { options, guesses, ground } = useShared(loaderData);
  const side = useSide();
  const changes = useChanges(answered, loaderData.labels);
  const [offered, setOffered] = useState<Offered[]>([]);
  const [isFlat, setFlat] = useFlat(ground !== null);
  const [list, line] = [useRef<HTMLDivElement>(null), useRef<HTMLElement>(null)];
  useEffect(watchTouch, []);
  // Of somebody whose taste isn't known, "your taste" says nothing.
  const isStranger = answered.me === true && loaderData.own === false;
  const suits = changes.mix.me === true && !isStranger;
  const says = saysOf(changes, loaderData.like, suits);
  const now = useMemo(() => ({ data: loaderData, search: pageOf(loaderData, loaderData.page, "both"), place: pageOf(loaderData, 1, "both"), comesUp: shows === "games" || loaderData.page > 1 }), [loaderData, shows]);
  const { data: listed } = useWay(now, list);
  const goesThere = useGoesThere(list) || now.comesUp;
  const { follow, wasLed } = useAddress(path, shows !== "games");
  const planet = useRef<WordPlanet>(null);
  const goes = useSteps(path, planet);
  const open = useCallback((words: Opened[]) => follow(words.map(({ slug }) => slug).toSorted()), [follow]);
  return (
    <main id="content" className={ground ? "feel on-planet" : "feel"}>
      <Head of={loaderData} says={says} />
      <CanFly />
      {ground && <WordStage ground={ground} path={path} at={loaderData.at} group={loaderData.group?.name ?? null} wasLed={wasLed} words={changes.mix.wishes.map(({ key }) => key)} isStill={now.comesUp} line={line} list={list} onOpen={open} onOffer={setOffered} onLevel={goes} handle={planet} onFail={setFlat} />}
      <FeelLine ref={line} changes={changes} like={loaderData.like} says={says} side={side} options={options} offered={offered} />
      {isFlat && shows === "start" && <Suspense><WordList side={side} /></Suspense>}
      <div className="planet-list" ref={list} data-waits={(ground && !goesThere) || undefined}>
        {ground && <Grip list={list} />}
        {listed.group ? (
          <Group group={listed.group} side={side} />
        ) : (
          <Answer
            answers={listed.answers} answer={listed} page={listed.page} title={titleOf(listed, says)} isTitled={listed.shows !== "games"} guesses={guesses && listed.shows === "start"} changes={changes} platforms={options.platforms}
            taste={{ suits, isStranger, own: ownOf(listed) }} open={listed.at} onLift={() => (planet.current ? planet.current.lift() : seeAll(!isAllOf(seenNow())))} to={(page) => pageOf(listed, page, side)}
          />
        )}
        {listed.shows !== "games" && <AllGroups side={side} />}
      </div>
      {ground && now.comesUp && <UpAtOnce />}
    </main>
  );
}

const neverChanges = () => () => {};
/** True where the planet can't show itself, and the words are the way in. Nobody knows that before the browser has looked. */
function useFlat(hasGround: boolean): [isFlat: boolean, setFlat: () => void] {
  const [hasFailed, setFailed] = useState(false);
  const isBare = useSyncExternalStore(neverChanges, () => !("planet" in document.documentElement.dataset), () => false);
  const isHere = useSyncExternalStore(neverChanges, () => true, () => false);
  return [hasFailed || isBare || (isHere && !hasGround), useCallback(() => setFailed(true), [])];
}

const ASKS = "What do you feel like playing?";

function titleOf({ shows, answers, labels }: Data, says: string): string {
  if (shows === "word") return saysOf({ mix: answers, labels }, [], false);
  return shows === "games" && says ? says : ASKS;
}

/** Every sentence is another page, and there is no end of them, nor of two words together. Search engines know each word, each group, and the page without any. */
function Head({ of, says }: { of: Data; says: string }) {
  const { shows, path, group, page, at, games, total } = of;
  if (group) return <PageHead title={`${group.name}: games by feel`} description={`Games by what is in them and how they feel: ${group.words.slice(0, 12).map(({ text }) => text).join(", ")}${group.words.length > 12 ? " and more" : ""}.`} path={path} />;
  if (shows === "word") {
    const word = titleOf(of, "");
    const names = games.slice(0, 3).map(({ name }) => name).join(", ");
    // A game's name would give its ending away.
    const what = at.some(isSpoiler) ? `${total.toLocaleString("en")} games` : `${names}${total > 3 ? ` and ${(total - 3).toLocaleString("en")} more games` : ""}`;
    return <PageHead title={`${word}: games by feel`} description={`${word}: ${what}, each with one score from critics and players.`} path={at.length === 1 && page === 1 && games.length > 0 ? path : null} />;
  }
  return <PageHead title={says || "Find a game by feel"} description="Start with a game you love, a feeling or a word, and turn it until the right games hang on the wall." path={shows === "start" ? "/feel" : null} />;
}
