import { useCallback, useEffect, useMemo, useRef } from "react";
import { Link, redirect, type ShouldRevalidateFunctionArgs, useNavigation, useRevalidator } from "react-router";
import { readCatalogQuery, readSide, type Side, withSide } from "../../core/catalog/query.ts";
import type { FeelResult } from "../../core/feel/index.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { EmptySpot } from "../components/empty-spot";
import { watchTouch } from "../components/feel/flow";
import { staysHere } from "../components/feel/press.ts";
import { saysOf, Seek } from "../components/feel/seek";
import { useChanges } from "../components/feel/use-changes.ts";
import { Icon } from "../components/icons";
import { PageHead } from "../components/page-head";
import { Pages } from "../components/pages";
import { useSide } from "../components/side";
import { Wall } from "../components/wall";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { sql } from "../database.server";
import { readBeginning } from "../feel/beginning.server.ts";
import type { Idea } from "../feel/ideas.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import { allowed, amongParams, ANY_GAME, isEmptyMix, type Labels, type Mix, mixPath, readMix, withoutGame, withoutWish, wishText } from "../feel/query.ts";
import { canGuess } from "../feel/riddle.server.ts";
import { WORDS } from "../feel/words.ts";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { biggestFirst, coverSize } from "../wall/cover-size.ts";
import { columnsOf, fillWall } from "../wall/layout.ts";
import type { Route } from "./+types/feel";
import "../feel.css";

export async function loader({ url, request }: Route.LoaderArgs) {
  const mix = readMix(url.searchParams);
  const { page } = readCatalogQuery(url.searchParams);
  const begins = isEmptyMix(mix) && page === 1 && amongParams(mix.among).length === 0;
  const [answer, platforms, guesses] = await Promise.all([begins ? readBeginning() : calculateForPage("feel", { mix, page }, visitorOf(request)), readPlatforms(), canGuess(sql)]);
  stillThere(url, mix, page, answer);
  return { mix, page, platforms, guesses, own: null, ...answer };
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
  return { mix, page, guesses: false, own: true, ...answer };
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

/** Every sentence is another page, and there is no end of them. So search engines know only the one without. */
const Head = ({ says }: { says: string }) => (
  <PageHead title={says || "Find a game by feel"} description="Start with a game you love, a feeling or a word, and turn it until the right games hang on the wall." path={says ? null : "/feel"} />
);

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, page, platforms, guesses, ideas, like, total, pageCount, searched, own } = loaderData;
  const side = useSide();
  const navigation = useNavigation();
  const changes = useChanges(answered, loaderData.labels);
  const { mix, labels, latest, go } = changes;
  useEffect(watchTouch, []);

  const wall = useRef<HTMLDivElement>(null);
  const pointed = useRef<Idea | null>(null);
  /** What an idea would bring stays bright. Plain DOM, because the wall itself doesn't change. */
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

  // Of somebody whose taste isn't known, "your taste" says nothing.
  const isStranger = answered.me === true && own === false;
  const suits = mix.me === true && !isStranger;
  const search = mixPath(answered);
  const free = isEmptyMix(answered);
  const forBoth = useMemo(() => (free ? fullWall(loaderData.games, "both") : loaderData.games), [loaderData.games, free]);
  const games = useMemo(
    () => (free && side !== "both" ? fullWall(loaderData.games, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk")) : forBoth),
    [loaderData.games, free, side, forBoth],
  );
  return (
    <main id="content" className="feel">
      <Head says={saysOf(changes, like, suits)} />
      <Seek changes={changes} answered={answered} ideas={ideas} like={like} platforms={platforms} guesses={guesses} taste={{ suits, isStranger }} onPoint={point} />
      <section aria-label="Games" aria-busy={navigation.state === "loading"} className="results feel-wall" data-waits={(answered.me && own === null) || undefined} ref={wall}>
        <OwnWallMissing isMissing={own === "failed"} />
        {games.length > 0 ? (
          <Wall games={games} forBoth={forBoth} chosenBy={`${search} ${page}`} first noteLines={3} note={(game) => noteFor(game, answered, labels, platforms)} />
        ) : (
          <NothingFits mix={answered} side={side} from={like} labels={labels} onChange={(change) => go(change(latest.current), { focus: null })} />
        )}
        <Pages page={page} count={pageCount} to={(number) => mixPath(answered, { side, page: number })} />
        {games.length > 0 && <p className="searched">{howMany({ fit: free ? null : total, shown: games.length, searched })}</p>}
      </section>
    </main>
  );
}

/** With hardly any that fit, the wall also has those that come closest, and nobody should take them for more. */
function howMany({ fit, shown, searched }: { fit: number | null; shown: number; searched: number }): string {
  const all = `${searched.toLocaleString("en")} games`;
  if (fit === null) return all;
  if (fit === 0) return `None of ${all} has all of it. These come closest.`;
  return `${fit.toLocaleString("en")} of ${all} ${fit === 1 ? "fits" : "fit"}.${fit < shown ? " The others come closest." : ""}`;
}

/** The wall for somebody didn't come, and the one for everybody hangs in its place. */
function OwnWallMissing({ isMissing }: { isMissing: boolean }) {
  const { revalidate } = useRevalidator();
  if (!isMissing) return null;
  return (
    <p className="taste-failed" role="alert">
      Your games didn’t arrive.{" "}
      <button type="button" className="link" onClick={() => void revalidate()}>
        Try again
      </button>
    </p>
  );
}

/** Where nothing is asked for, the wall ends where it is full. */
function fullWall(games: FeelResult[], side: Side, columns?: number): FeelResult[] {
  const all = biggestFirst(games, side);
  return fillWall(all.map((game) => coverSize(game, side)), { keep: 8, least: 19 }, { columns }).map((index) => all[index]!);
}

/** Everything that was asked for, each a press away from being gone. */
function NothingFits({ mix, side, from: games, labels, onChange }: { mix: Mix; side: Side; from: { id: number; name: string }[]; labels: Labels; onChange: (change: (mix: Mix) => Mix) => void }) {
  const asked = [
    ...games.map(({ id, name }) => ({ key: String(id), text: name, without: (to: Mix) => withoutGame(to, id) })),
    ...mix.wishes.map((wish) => ({ key: wish.key, text: wishText(wish, games.length > 0, labels), without: (to: Mix) => withoutWish(to, wish.key) })),
  ];
  return (
    <EmptySpot>
      <h2>Nobody here but a ghost</h2>
      <ul className="without">
        {asked.map(({ key, text, without }) => (
          <li key={key}>
            <button type="button" className="pill" onClick={() => onChange(without)} data-stop="">
              <Icon name="close" />
              <span className="visually-hidden">Without </span>
              {text}
            </button>
          </li>
        ))}
      </ul>
      {amongParams(mix.among).length > 0 && (
        <p>
          <Link
            to={mixPath({ ...mix, among: ANY_GAME }, { side })}
            className="button"
            onClick={(event) => {
              if (!staysHere(event)) return;
              event.preventDefault();
              onChange((to) => ({ ...to, among: ANY_GAME }));
            }}
            data-stop=""
          >
            Among all games
          </Link>
        </p>
      )}
    </EmptySpot>
  );
}

/** Why it hangs here, in the words of the sentence. What nobody could tell about it is said too. */
function noteFor({ reasons, lacks, unsure, outside, releaseYear }: FeelResult, { wishes, among }: Mix, labels: Labels, platforms: { slug: string; name: string }[]): string | null {
  const word = ({ address, label }: { address: string; label: string }) => WORDS.get(address)?.text ?? labels[address] ?? label.toLowerCase();
  const has = reasons
    .filter(({ because }) => because !== "less")
    .map((reason) => (reason.because === "more" && reason.score !== null && reason.score >= 9 && WORDS.get(reason.address)?.byDegree ? wishText({ key: reason.address, amount: "lots" }, false, labels) : word(reason)))
    .join(", ");
  const [lack] = lacks;
  const missing = [
    ...outside.map((filter) => (filter === "years" ? `from ${releaseYear}` : `not for ${platforms.find(({ slug }) => slug === among.platform)?.name ?? "it"}`)),
    ...(lack ? [wishText({ key: lack.address, amount: allowed(lack.address, "less") }, false, { [lack.address]: word(lack) })] : []),
  ].join(", ");
  const but = missing && (has && ", but ") + missing;
  const unwanted = unsure.find(({ address }) => wishes.some(({ key, amount }) => key === address && amount === "never"));
  const maybe = unwanted ? `${has || but ? ", " : ""}maybe ${word(unwanted)}` : "";
  const all = has + but + maybe;
  return all ? all[0]!.toUpperCase() + all.slice(1) : null;
}
