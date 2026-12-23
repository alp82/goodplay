import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, redirect, type ShouldRevalidateFunctionArgs, useLocation, useNavigate, useNavigation, useRevalidator } from "react-router";
import { readCatalogQuery, readSide, type Side, withSide } from "../../core/catalog/query.ts";
import type { FeelResult } from "../../core/feel/index.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { EmptySpot } from "../components/empty-spot";
import { AmongFilters } from "../components/feel/among";
import { Field } from "../components/feel/field";
import { Flow, isByHand, isTouched, watchTouch } from "../components/feel/flow";
import { Ideas } from "../components/feel/ideas";
import { LineGame, LineWord } from "../components/feel/line";
import { staysHere } from "../components/feel/press.ts";
import { Icon } from "../components/icons";
import { Pages } from "../components/pages";
import { SideSwitch, useNextSide, useSide } from "../components/side";
import { ForMe } from "../components/taste/for-me";
import { Wall } from "../components/wall";
import { calculateForPage, visitorOf } from "../calculating/ask.server.ts";
import { keep } from "../calculating/kept.ts";
import { sql } from "../database.server";
import { canDraw } from "../feel/draw.server.ts";
import type { Idea } from "../feel/ideas.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import { allowed, type Amount, ANY_GAME, EMPTY_MIX, forMe, isEmptyMix, type Labels, type Mix, mixPath, readMix, sentence, turned, withoutGame, withoutWish, withWish, wishText } from "../feel/query.ts";
import { WORDS } from "../feel/words.ts";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { biggestFirst, coverSize } from "../wall/cover-size.ts";
import { columnsOf, fillWall } from "../wall/layout.ts";
import { noteHand } from "../wall/regrow.ts";
import type { Route } from "./+types/feel";
import "../feel.css";

/** The page before anybody asks for something. Everybody begins with the same one. */
const beginning = keep(() => calculateForPage("feel", { mix: EMPTY_MIX, page: 1 }, { isForAll: true }));

export async function loader({ url, request }: Route.LoaderArgs) {
  const mix = readMix(url.searchParams);
  const { page } = readCatalogQuery(url.searchParams);
  const begins = isEmptyMix(mix) && page === 1 && Object.values(mix.among).every((one) => one === null);
  const [answer, platforms, draws] = await Promise.all([begins ? beginning() : calculateForPage("feel", { mix, page }, visitorOf(request)), readPlatforms(), canDraw(sql)]);
  stillThere(url, mix, page, answer);
  return { mix, page, platforms, draws, own: null, ...answer };
}

/**
 * With "For me" the browser asks for the wall itself, because only there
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
  return { mix, page, draws: false, own: true, ...answer };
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

/** Turns of one word that follow each other this fast are one step back. */
const ONE_TURN = 1500;
/** Marks an entry of the history that came from a change on this page, so that taking it back stays here. */
const CHANGED = { changed: true };

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, page, platforms, draws, ideas, like, total, pageCount, searched, own } = loaderData;
  const side = useSide();
  const navigation = useNavigation();
  // The words answer at once. The wall follows when the search has.
  const next = navigation.location?.pathname === "/feel" ? navigation.location.search : null;
  const mix = useMemo(() => (next === null ? answered : readMix(new URLSearchParams(next))), [next, answered]);
  const { latest, go, pickSide, learned } = useChanges(mix, answered, useNextSide());
  const labels = useMemo(() => ({ ...learned, ...loaderData.labels }), [learned, loaderData.labels]);
  useEffect(watchTouch, []);

  const set = useCallback((key: string, amount: Amount) => go(withWish(latest.current, { key, amount }), { turning: key }), [go, latest]);
  const turn = useCallback(
    (key: string, steps: number) => {
      const wish = latest.current.wishes.find((one) => one.key === key);
      if (wish && turned(wish, steps) !== wish.amount) set(key, turned(wish, steps));
    },
    [set, latest],
  );
  const drop = useCallback(
    (key: string) => {
      const { wishes } = latest.current;
      const at = wishes.findIndex((wish) => wish.key === key);
      go(withoutWish(latest.current, key), { focus: (wishes[at + 1] ?? wishes[at - 1])?.key ?? null });
    },
    [go, latest],
  );
  const dropGame = (id: number) => go(withoutGame(latest.current, id), { focus: latest.current.wishes[0]?.key ?? null });
  const backspace = () => {
    const { like: games, wishes } = latest.current;
    if (wishes.length > 0) go(withoutWish(latest.current, wishes.at(-1)!.key));
    else if (games.length > 0) go(withoutGame(latest.current, games.at(-1)!));
  };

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

  const empty = isEmptyMix(mix);
  const compared = mix.like.length > 0;
  // Of somebody whose taste isn't known, "for me" says nothing.
  const isStranger = answered.me === true && own === false;
  const suits = mix.me === true && !isStranger;
  const says = sentence(mix, like.map(({ name }) => name), labels) + (suits ? ", and for me" : "");
  const from = mix.like.flatMap((id) => like.find((game) => game.id === id) ?? []);
  const search = mixPath(answered);
  const free = isEmptyMix(answered);
  const forBoth = useMemo(() => (free ? fullWall(loaderData.games, "both") : loaderData.games), [loaderData.games, free]);
  const games = useMemo(
    () => (free && side !== "both" ? fullWall(loaderData.games, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk")) : forBoth),
    [loaderData.games, free, side, forBoth],
  );
  return (
    <main id="content" className="feel">
      <title>{`${says || "Find a game by feel"} - Goodplay`}</title>
      <meta name="description" content="Start with a game you love, a feeling or a word, and turn it until the right games hang on the wall." />
      <header className="seek" data-empty={empty || undefined}>
        <h1 className={empty ? "seek-asks" : "visually-hidden"}>{empty ? "What do you feel like playing?" : says}</h1>
        <Flow className="line" says={says}>
          {from.map((game, index) => (
            <LineGame
              key={game.id}
              game={game}
              lead={index === 0 ? "Like" : "and"}
              after={mix.wishes.length > 0 && index === from.length - 1 ? "but" : ""}
              side={side}
              onDrop={() => dropGame(game.id)}
            />
          ))}
          {mix.wishes.map((wish) => (
            <LineWord key={wish.key} wish={wish} compared={compared} labels={labels} onTurn={turn} onSet={set} onDrop={drop} />
          ))}
          <Field mix={mix} alone={empty} onChange={(to, names) => go(to, { names })} onBackspace={backspace} />
        </Flow>
        <div className="seek-below">
          {empty && draws && (
            <Link to={withSide("/draw", side)} className="pill" data-stop="">
              <Icon name="cards" />
              Draw three cards
            </Link>
          )}
          <Ideas search={search} rows={ideas} compared={compared} labels={labels} onTake={(wish) => go(withWish(latest.current, wish))} onPoint={point} />
          <div className="seek-rest">
            {!empty && (
              <Link
                to={mixPath({ like: [], wishes: [], among: mix.among }, { side })}
                className="pill seek-again"
                onClick={(event) => {
                  if (!staysHere(event)) return;
                  event.preventDefault();
                  go({ like: [], wishes: [], among: latest.current.among }, { focus: null });
                }}
                data-stop=""
              >
                <Icon name="again" />
                Start over
              </Link>
            )}
            <SideSwitch onPick={pickSide} />
            <AmongFilters mix={mix} side={side} platforms={platforms} onChange={(among) => go({ ...latest.current, among })} />
            {!empty && <ForMe on={suits} isStranger={isStranger} side={side} onChange={(on) => go(forMe(latest.current, on))} />}
          </div>
        </div>
      </header>
      <section aria-label="Games" aria-busy={navigation.state === "loading"} className="results feel-wall" data-waits={(answered.me && own === null) || undefined} ref={wall}>
        <OwnWallMissing isMissing={own === "failed"} />
        {games.length > 0 ? (
          <Wall games={games} forBoth={forBoth} chosenBy={`${search} ${page}`} first noteLines={3} note={(game) => noteFor(game, answered, labels)} />
        ) : (
          <NothingFits mix={answered} side={side} from={like} labels={labels} onChange={(to) => go(to, { focus: null })} />
        )}
        <Pages page={page} count={pageCount} to={(number) => mixPath(answered, { side, page: number })} />
        <p className="searched">
          {!free && total > 0 && `${total.toLocaleString("en")} ${total === 1 ? "game fits" : "games fit"}. `}
          {searched.toLocaleString("en")} games can be found by feel so far, the best known first. More join every hour.
        </p>
      </section>
    </main>
  );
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

interface Change {
  /** The word that is being turned. Several sizes in a row are one step back. */
  turning?: string;
  /** Where the keyboard goes on when what it was on is gone: at this word, or in the field. */
  focus?: string | null;
  /** What to call words that this page hasn't heard of. */
  names?: Labels;
}

/** What a change leaves in the history. */
type Step = Partial<typeof CHANGED & { step: number }> | null;
/** The step that the browser stands at. It knows that before the page shows it, and React Router keeps it under this name. */
const standsAt = () => (history.state as { usr?: Step } | null)?.usr;

/** Changes the search. Every change is a step that "back" and Ctrl+Z take back. */
function useChanges(mix: Mix, answered: Mix, side: Side) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const navigation = useNavigation();
  const [learned, setLearned] = useState<Labels>({});
  // Whoever is faster than the page changes what they asked for last, and not what the page shows.
  const latest = useRef(mix);
  // It counts on from a step of an earlier visit.
  const steps = useRef((state as Step)?.step ?? 0);
  /** The last change, until the page shows it. */
  const underway = useRef<number | null>(null);
  /** The last change, until the history has it. */
  const coming = useRef<number | null>(null);
  /** The side that was picked last. The page may still show the one before it. */
  const picked = useRef(side);
  useEffect(() => void (picked.current = side), [side]);
  const shownStep = ((navigation.location?.state ?? state) as Step)?.step;
  /** Where the keyboard goes once this step shows. */
  const focus = useRef<{ step: number; on: string | null } | null>(null);
  useEffect(() => {
    // The page shows one step while the next one is already asked for. Taking it for the newest would lose that one.
    if (underway.current !== null && shownStep !== undefined && shownStep !== underway.current) return;
    underway.current = null;
    latest.current = mix;
    const wanted = focus.current;
    if (wanted === null || wanted.step !== shownStep) return;
    focus.current = null;
    // On a phone the field would open the keyboard.
    if (isTouched()) return;
    const at = document.activeElement;
    if (at !== document.body && !at?.closest(".without")) return;
    const word = wanted.on && document.querySelector<HTMLElement>(`[data-word="${wanted.on}"] button`);
    (word || document.querySelector<HTMLElement>(".field input"))?.focus({ preventScroll: true });
  }, [mix, shownStep]);
  const shown = useRef("");
  useEffect(() => void (shown.current = mixPath(answered)), [answered]);
  const turns = useRef<{ key: string; at: number; paths: Set<string> } | null>(null);

  const go = useCallback(
    (to: Mix, { turning, focus: focusOn, names }: Change = {}) => {
      const before = turns.current;
      const goesOn = turning !== undefined && before?.key === turning && performance.now() - before.at < ONE_TURN;
      const paths = goesOn ? before.paths : new Set<string>();
      // Only a step that is already in the history can be replaced.
      const replace = goesOn && paths.has(shown.current);
      turns.current = turning === undefined ? null : { key: turning, at: performance.now(), paths: paths.add(mixPath(to)) };
      latest.current = to;
      if (names) setLearned((known) => ({ ...known, ...names }));
      noteHand(isByHand());
      steps.current += 1;
      focus.current = focusOn === undefined ? null : { step: steps.current, on: focusOn };
      underway.current = coming.current = steps.current;
      void navigate(mixPath(to, { side: picked.current }), { replace, preventScrollReset: true, state: { ...CHANGED, step: steps.current } satisfies Step });
    },
    [navigate],
  );

  /** A side leaves the search as it is, but not while the page doesn't show yet what was asked for last. */
  const pickSide = (event: MouseEvent, to: Side) => {
    if (!staysHere(event)) return;
    picked.current = to;
    if (underway.current === null) return;
    event.preventDefault();
    go(latest.current, { focus: focus.current?.on });
  };

  /** So often somebody pressed Ctrl+Z and nothing was taken back for it yet. */
  const undoes = useRef(0);
  const isGoingBack = useRef(false);
  const undoNext = useCallback(() => {
    const at = standsAt();
    if (coming.current === at?.step) coming.current = null;
    if (undoes.current === 0 || isGoingBack.current || coming.current !== null) return;
    undoes.current = at?.changed ? undoes.current - 1 : 0;
    if (!at?.changed) return;
    isGoingBack.current = true;
    turns.current = null;
    noteHand(false);
    void navigate(-1);
  }, [navigate]);
  useEffect(undoNext, [state, undoNext]);
  useEffect(() => {
    const goesBack = () => {
      underway.current = coming.current = null;
      if (!isGoingBack.current) undoes.current = 0;
      isGoingBack.current = false;
      undoNext();
    };
    const undo = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return;
      // In a field with words in it, it takes back what was typed.
      if (event.target instanceof HTMLInputElement && event.target.value !== "") return;
      if (coming.current === null && !standsAt()?.changed) return;
      event.preventDefault();
      undoes.current += 1;
      undoNext();
    };
    addEventListener("popstate", goesBack);
    addEventListener("keydown", undo);
    return () => {
      removeEventListener("popstate", goesBack);
      removeEventListener("keydown", undo);
    };
  }, [undoNext]);

  return { latest, go, pickSide, learned };
}

/** Where nothing is asked for, the wall ends where it is full. */
function fullWall(games: FeelResult[], side: Side, columns?: number): FeelResult[] {
  const all = biggestFirst(games, side);
  return fillWall(all.map((game) => coverSize(game, side)), { keep: 8, least: 19 }, { columns }).map((index) => all[index]!);
}

/** Everything that was asked for, each a press away from being gone. */
function NothingFits({ mix, side, from: games, labels, onChange }: { mix: Mix; side: Side; from: { id: number; name: string }[]; labels: Labels; onChange: (to: Mix) => void }) {
  const { platform, from, to } = mix.among;
  const filtered = platform !== null || from !== null || to !== null;
  const asked = [
    ...games.map(({ id, name }) => ({ key: String(id), text: name, without: withoutGame(mix, id) })),
    ...mix.wishes.map((wish) => ({ key: wish.key, text: wishText(wish, games.length > 0, labels), without: withoutWish(mix, wish.key) })),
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
      {filtered && (
        <p>
          <Link to={mixPath({ ...mix, among: ANY_GAME }, { side })} className="button" data-stop="">
            On any platform, from any year
          </Link>
        </p>
      )}
    </EmptySpot>
  );
}

/** Why it hangs here, in the words of the sentence. What nobody could tell about it is said too. */
function noteFor({ reasons, lacks, unsure }: FeelResult, { wishes }: Mix, labels: Labels): string | null {
  const word = ({ address, label }: { address: string; label: string }) => WORDS.get(address)?.text ?? labels[address] ?? label.toLowerCase();
  const has = reasons
    .filter(({ because }) => because !== "less")
    .map((reason) => (reason.because === "more" && reason.score !== null && reason.score >= 9 && WORDS.get(reason.address)?.byDegree ? wishText({ key: reason.address, amount: "lots" }, false, labels) : word(reason)))
    .join(", ");
  const [lack] = lacks;
  const but = lack ? (has && ", but ") + wishText({ key: lack.address, amount: allowed(lack.address, "less") }, false, { [lack.address]: word(lack) }) : "";
  const unwanted = unsure.find(({ address }) => wishes.some(({ key, amount }) => key === address && amount === "never"));
  const maybe = unwanted ? `${has || but ? ", " : ""}maybe ${word(unwanted)}` : "";
  const all = has + but + maybe;
  return all ? all[0]!.toUpperCase() + all.slice(1) : null;
}
