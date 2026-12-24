import { lazy, type MouseEvent, type RefObject, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, redirect, type ShouldRevalidateFunctionArgs, useNavigate, useNavigation } from "react-router";
import { readCatalogQuery, readSide, withSide } from "../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { FeelLine, type Offered } from "../components/feel/feel-line";
import { watchTouch } from "../components/feel/flow";
import { FoundGames } from "../components/feel/found-games";
import { Ideas } from "../components/feel/ideas";
import { staysHere } from "../components/feel/press.ts";
import { saysOf } from "../components/feel/sentence";
import { useChanges } from "../components/feel/use-changes.ts";
import { Icon } from "../components/icons";
import { PageHead } from "../components/page-head";
import { SideSwitch, useSide } from "../components/side";
import { ForMe } from "../components/taste/for-me";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { sql } from "../database.server";
import type { FeelAnswer, Idea } from "../feel/ideas.server.ts";
import { readChoices } from "../feel/platforms.server.ts";
import { amongParams, forMe, isEmptyMix, type Mix, mixPath, readMix, withWish } from "../feel/query.ts";
import { canGuess } from "../feel/riddle.server.ts";
import { guessPath } from "../feel/rounds.ts";
import { CanFly } from "../planet/can-fly";
import { Grip, useGoesThere } from "../planet/grip";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { WordStage } from "../word-planet/stage";
import { UpAtOnce } from "../word-planet/up-at-once";
import { type Listed, useWay } from "../word-planet/use-way.ts";
import { calledThere, readAt, readGround } from "../word-planet.server";
import type { Route } from "./+types/feel";
import "../feel.css";
import "../line.css";
import "../word-planet.css";

const WordList = lazy(() => import("../components/feel/word-list"));

const NOTHING: Omit<FeelAnswer, "more" | "less" | "never"> = { games: [], ideas: [], like: [], labels: {}, total: 0, pageCount: 0, searched: 0 };

export async function loader({ url, request }: Route.LoaderArgs) {
  const mix = readMix(url.searchParams);
  const { page } = readCatalogQuery(url.searchParams);
  const isAsked = !isEmptyMix(mix) || page > 1 || amongParams(mix.among).length > 0;
  const at = isAsked ? [] : readAt(url.searchParams);
  // Below an open word hang its games, and below the whole planet stand all words.
  const answers: Mix = at.length > 0 ? { ...mix, wishes: at.map((key) => ({ key, amount: "more" })) } : mix;
  const [answer, options, guesses, ground] = await Promise.all([isAsked || at.length > 0 ? calculateForPage("feel", { mix: answers, page }, visitorOf(request)) : NOTHING, readChoices(), canGuess(sql), readGround()]);
  if (isAsked) stillThere(url, mix, page, answer);
  const { games, ideas, like, total, pageCount, searched } = answer;
  const labels = { ...answer.labels, ...calledThere([...answers.wishes.map(({ key }) => key), ...Object.keys(answer.labels)]) };
  return { mix, answers, page, at, own: null, games, ideas, like, total, pageCount, searched, labels, shared: { options, guesses, ground } };
}

/**
 * With "Your taste" the browser asks for the wall itself, because only there
 * somebody's own games are known. The server renders the page for everybody,
 * and where too little is known about them, that wall stays.
 */
export async function clientLoader({ url, request, serverLoader }: Route.ClientLoaderArgs) {
  const mix = readMix(url.searchParams);
  const form = formNow();
  const isKnown = mix.me && form.games.filter(({ verdict }) => verdict === "loved").length >= ENOUGH_LOVED;
  const { page } = readCatalogQuery(url.searchParams);
  const answer = isKnown ? await askOnce("feel", form, { search: url.search }, request.signal).catch(() => "failed" as const) : null;
  if (!answer || answer === "failed") return { ...(await serverLoader()), own: answer ?? false };
  stillThere(url, mix, page, answer);
  return { ...answer, mix, answers: mix, page, at: [], own: true, shared: null };
}
clientLoader.hydrate = true as const;

/** The last pages of an old link may be gone, or a game that it starts from. The rest of its search is still a good one. */
function stillThere(url: URL, mix: Mix, page: number, { games, like }: { games: unknown[]; like: { id: number }[] }) {
  const isGone = like.length < mix.like.length;
  if (isGone || (page > 1 && games.length === 0)) throw redirect(mixPath({ ...mix, like: like.map(({ id }) => id) }, { side: readSide(url.searchParams) }));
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

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, at } = loaderData;
  const { options, guesses, ground } = useShared(loaderData);
  const side = useSide();
  const changes = useChanges(answered, loaderData.labels);
  const [opened, setOpened] = useState<Offered | null>(null);
  const [list, line] = [useRef<HTMLDivElement>(null), useRef<HTMLElement>(null)];
  useEffect(watchTouch, []);
  // Of somebody whose taste isn't known, "your taste" says nothing.
  const isStranger = answered.me === true && loaderData.own === false;
  const suits = changes.mix.me === true && !isStranger;
  const says = saysOf(changes, loaderData.like, suits);
  const now = useMemo((): Listed & { data: Data } => {
    const isAsked = loaderData.page > 1 || mixPath(loaderData.mix) !== "/feel";
    return { shows: isAsked ? "games" : loaderData.at.length > 0 ? "word" : "words", search: `${mixPath(loaderData.mix, { page: loaderData.page })} ${loaderData.at.join()}`, data: loaderData };
  }, [loaderData]);
  const listed = useWay(now, list);
  const goesThere = useGoesThere(list) || now.shows === "games";
  const spoken = at.length > 0 && !says ? saysOf({ mix: loaderData.answers, labels: loaderData.labels }, [], false) : says;
  return (
    <main id="content" className={ground ? "feel on-planet" : "feel"}>
      {/* Every sentence is another page, and there is no end of them. So search engines know only the one without. */}
      <PageHead title={spoken || "Find a game by feel"} description="Start with a game you love, a feeling or a word, and turn it until the right games hang on the wall." path={says ? null : "/feel"} />
      <CanFly />
      {ground && <WordStage ground={ground} at={at[0] ?? null} words={changes.mix.wishes.map(({ key }) => key)} isStill={now.shows === "games"} line={line} list={list} onOpen={setOpened} />}
      <FeelLine ref={line} changes={changes} like={loaderData.like} says={says} side={side} options={options} offered={opened ? [opened] : []} />
      <div className="planet-list" ref={list} data-waits={(ground && !goesThere) || undefined}>
        {ground && <Grip list={list} />}
        {listed.shows === "words" ? (
          <AllWords guesses={guesses} list={list} />
        ) : (
          <Answer data={listed.data} title={listed.shows === "word" ? spoken : null} says={says} changes={changes} platforms={options.platforms} taste={{ suits, isStranger }} />
        )}
      </div>
      {ground && now.shows === "games" && <UpAtOnce />}
    </main>
  );
}

/** The question, and every word that could answer it. A press on one opens it on the planet above. */
function AllWords({ guesses, list }: { guesses: boolean; list: RefObject<HTMLElement | null> }) {
  const side = useSide();
  const navigate = useNavigate();
  const press = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as Element).closest("a");
    if (!link || !list.current || event.button !== 0 || !staysHere(event)) return;
    event.preventDefault();
    void navigate(link.pathname + link.search, { preventScrollReset: true });
  };
  return (
    <>
      <div className="title-line">
        <h1>What do you feel like playing?</h1>
        {guesses && (
          <Link to={guessPath(side)} className="pill" data-stop="">
            <Icon name="cards" />
            Guess the game
          </Link>
        )}
      </div>
      {/* One ear for all of them. The links themselves take the keyboard. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div onClick={press}>
        <Suspense>
          <WordList side={side} />
        </Suspense>
      </div>
    </>
  );
}

interface AnswerProps {
  data: Data;
  /** What stands above the games, when the line doesn't say it. */
  title: string | null;
  says: string;
  changes: ReturnType<typeof useChanges>;
  platforms: { slug: string; name: string }[];
  taste: { suits: boolean; isStranger: boolean };
}

/** The games that were found, with a few ideas for how the search could go on. */
function Answer({ data, title, says, changes, platforms, taste: { suits, isStranger } }: AnswerProps) {
  const { answers, page, games, ideas, like, total, pageCount, searched, own, at } = data;
  const { mix, labels, latest, go, pickSide } = changes;
  const side = useSide();
  const isBusy = useNavigation().state === "loading";
  const { wall, point } = usePointing();
  const to = (number: number) => (at.length > 0 ? withSide(`/feel?at=${at.join()}`, side) : mixPath(answers, { side, page: number }));
  return (
    <>
      <div className="title-line feel-tools">
        <h1 className={title ? undefined : "visually-hidden"}>{title ?? (says || "What do you feel like playing?")}</h1>
        {!title && <Ideas search={mixPath(answers)} rows={ideas} compared={mix.like.length > 0} labels={labels} onTake={(wish) => go(withWish(latest.current, wish))} onPoint={point} />}
        <div className="seek-rest">
          <SideSwitch onPick={pickSide} />
          {!isEmptyMix(mix) && <ForMe on={suits} isStranger={isStranger} side={side} wish={mixPath(forMe(mix, true), { side })} onChange={(on) => go(forMe(latest.current, on))} />}
        </div>
      </div>
      <FoundGames
        ref={wall} mix={answers} page={page} games={games} total={total} pageCount={at.length > 0 ? 1 : pageCount} searched={searched} like={like} labels={labels} platforms={platforms} side={side}
        own={own === "failed" ? "failed" : answers.me && own === null ? "comes" : null} isBusy={isBusy} to={to} onChange={(change) => go(change(latest.current), { focus: null })}
      />
    </>
  );
}

/** What an idea would bring stays bright. Plain DOM, because the wall itself doesn't change. */
function usePointing() {
  const wall = useRef<HTMLDivElement>(null);
  const pointed = useRef<Idea | null>(null);
  const point = useCallback((idea: Idea | null) => {
    if (pointed.current === idea) return;
    pointed.current = idea;
    const has = new Set(idea?.has);
    for (const brick of wall.current?.querySelectorAll<HTMLElement>(".brick[data-game]") ?? []) {
      const fits = idea !== null && has.has(Number(brick.dataset.game)) === (idea.amount === "more" || idea.amount === "lots");
      brick.toggleAttribute("data-away", idea !== null && !fits);
    }
  }, []);
  // "Back" takes away the idea that has the focus, and nothing else says so.
  useEffect(() => {
    const goesBack = () => point(null);
    addEventListener("popstate", goesBack);
    return () => removeEventListener("popstate", goesBack);
  }, [point]);
  return { wall, point };
}
