import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, redirect, type ShouldRevalidateFunctionArgs, useLocation, useNavigate, useNavigation } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { getFilterOptions } from "../../core/catalog/overview.ts";
import { readCatalogQuery, readSide, type Side, withSide } from "../../core/catalog/query.ts";
import type { FeelResult } from "../../core/feel/index.ts";
import { ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { coverAddress } from "../components/cover";
import { EmptySpot } from "../components/empty-spot";
import { AmongFilters } from "../components/feel/among";
import { Field } from "../components/feel/field";
import { Flow, isByHand, isTouched, watchTouch } from "../components/feel/flow";
import { Hand } from "../components/feel/hand";
import { Word } from "../components/feel/word";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { Pages } from "../components/pages";
import { useSide } from "../components/side";
import { SizeRule } from "../components/size-rule";
import { ForMeButton, ForMeSays, ForMeWord } from "../components/taste/for-me";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import { askByFeel, type FeelCard } from "../feel/cards.server.ts";
import { type Amount, ANY_GAME, forMe, isEmptyMix, type Labels, type Mix, mixPath, readMix, sentence, turned, withoutGame, withoutWish, withWish, wishText } from "../feel/query.ts";
import { WORDS } from "../feel/words.ts";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import { biggestFirst, coverSize } from "../wall/cover-size.ts";
import { columnsOf, fillWall } from "../wall/layout.ts";
import { noteHand } from "../wall/regrow.ts";
import type { Route } from "./+types/feel";
import "../feel.css";

export async function loader({ url }: Route.LoaderArgs) {
  const mix = readMix(url.searchParams);
  const { page } = readCatalogQuery(url.searchParams);
  const [answer, { platforms }] = await Promise.all([askByFeel(sql, mix, page), getFilterOptions(sql)]);
  // The last pages of an old link may be gone. Its search is still a good one.
  if (page > 1 && answer.games.length === 0) throw redirect(mixPath(mix, { side: readSide(url.searchParams) }));
  return { mix, page, platforms, own: null, ...answer };
}

/**
 * With "and for me" the browser asks for the wall itself, because only there
 * somebody's own games are known. The server renders the page for everybody,
 * and where too little is known about them, that wall stays.
 */
export async function clientLoader({ url, request, serverLoader }: Route.ClientLoaderArgs) {
  const mix = readMix(url.searchParams);
  const form = formNow();
  const isKnown = mix.me && form.games.filter(({ verdict }) => verdict === "loved").length >= ENOUGH_LOVED;
  const { page } = readCatalogQuery(url.searchParams);
  const answer = isKnown ? await askOnce("feel", form, { search: url.search }, request.signal).catch(() => null) : null;
  if (!answer) return { ...(await serverLoader()), own: false };
  if (page > 1 && answer.games.length === 0) throw redirect(mixPath(mix, { side: readSide(url.searchParams) }));
  return { mix, page, own: true, ...answer };
}
clientLoader.hydrate = true as const;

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
  const { mix: answered, page, platforms, cards, examples, like, total, pageCount, searched, own } = loaderData;
  const side = useSide();
  const navigation = useNavigation();
  // The words answer at once. The wall follows when the search has.
  const next = navigation.location?.pathname === "/feel" ? navigation.location.search : null;
  const mix = useMemo(() => (next === null ? answered : readMix(new URLSearchParams(next))), [next, answered]);
  const { latest, go, learned } = useChanges(mix, answered, side);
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
  const suitMe = (on: boolean) => go(forMe(latest.current, on), { focus: on ? undefined : (latest.current.wishes.at(-1)?.key ?? null) });
  const backspace = () => {
    const { like: games, wishes, me } = latest.current;
    if (me) suitMe(false);
    else if (wishes.length > 0) go(withoutWish(latest.current, wishes.at(-1)!.key));
    else if (games.length > 0) go(withoutGame(latest.current, games.at(-1)!));
  };

  const wall = useRef<HTMLDivElement>(null);
  const pointed = useRef<FeelCard | null>(null);
  /** What a card would bring stays bright. Plain DOM, because the wall itself doesn't change. */
  const point = useCallback((card: FeelCard | null) => {
    if (pointed.current === card) return;
    pointed.current = card;
    const has = new Set(card?.has);
    for (const brick of wall.current?.querySelectorAll<HTMLElement>(".brick[data-game]") ?? []) {
      const fits = card !== null && has.has(Number(brick.dataset.game)) === (card.amount === "more" || card.amount === "lots");
      brick.toggleAttribute("data-away", card !== null && !fits);
    }
  }, []);

  const empty = isEmptyMix(mix);
  const compared = mix.like.length > 0;
  const says = sentence(mix, like.map(({ name }) => name), labels) + (mix.me ? ", and for me" : "");
  const search = mixPath(answered);
  const free = isEmptyMix(answered);
  const forBoth = useMemo(() => (free ? fullWall(loaderData.games, "both") : loaderData.games), [loaderData.games, free]);
  const games = useMemo(
    () => (free && side !== "both" ? fullWall(loaderData.games, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk")) : forBoth),
    [loaderData.games, free, side, forBoth],
  );
  const follow = { preventScrollReset: true, state: CHANGED, "data-stop": "", onClick: () => noteHand(isByHand()) };
  return (
    <main id="content" className="feel">
      <title>{`${says || "Find a game by feel"} - Goodplay`}</title>
      <meta name="description" content="Start with a game you love, a feeling or a word, and turn it until the right games hang on the wall." />
      <header className="mix" data-empty={empty || undefined}>
        <h1 className={empty ? "headline" : "visually-hidden"}>{empty ? "What do you feel like playing?" : says}</h1>
        <Flow className="sentence" says={says}>
          {mix.like.map((id, index) => {
            const game = like.find((one) => one.id === id);
            return (
              <li key={id} className="word start" data-amount="more">
                <span className="lead" data-flow={`${id} lead`} aria-hidden="true">
                  {index === 0 ? "Like" : "and"}
                </span>
                {game && (
                  <Link to={withSide(gamePath(game), side)} className="start-game" data-flow={id} data-scales="" data-stop="" style={{ "--letters": game.name.length } as CSSProperties}>
                    {game.coverImageId && <img src={coverAddress(game.coverImageId)} alt="" />}
                    <span>
                      <Name>{game.name}</Name>
                      {mix.wishes.length > 0 && index === mix.like.length - 1 && ","}
                    </span>
                  </Link>
                )}
                <span className="turner">
                  <button type="button" data-turn="away" onClick={() => dropGame(id)} aria-label={`Take away: ${game?.name}`}>
                    <Icon name="close" />
                  </button>
                </span>
              </li>
            );
          })}
          {compared && mix.wishes.length > 0 && (
            <li className="but" data-flow="but" aria-hidden="true">
              but
            </li>
          )}
          {mix.wishes.map((wish, index) => (
            <Word key={wish.key} goesOn={index < mix.wishes.length - 1} wish={wish} compared={compared} labels={labels} onTurn={turn} onSet={set} onDrop={drop} />
          ))}
          {mix.me && <ForMeWord side={side} onDrop={() => suitMe(false)} />}
          <Field mix={mix} alone={empty} onChange={(to, names) => go(to, { names })} onBackspace={backspace} />
        </Flow>
        <div className="below-mix">
          {!empty && (
            <p className="mix-hint">
              {mix.me && own !== null ? <ForMeSays own={own} side={side} /> : <span>The bigger the word, the more of it. Pull a word to change it.</span>}
              <Link to={mixPath({ like: [], wishes: [], among: mix.among }, { side })} {...follow}>
                <Icon name="again" />
                Start over
              </Link>
            </p>
          )}
          {empty && examples.length > 0 && (
            <p className="examples">
              <span>Or start here:</span>
              {examples.map(({ says: words, wishes }) => (
                <Link key={words} to={mixPath({ like: [], wishes, among: mix.among }, { side })} {...follow}>
                  {words}
                </Link>
              ))}
            </p>
          )}
          {!empty && <ForMeButton on={mix.me === true} onChange={suitMe} />}
          <AmongFilters mix={mix} side={side} platforms={platforms} onChange={(among) => go({ ...latest.current, among })} />
        </div>      </header>
      <Hand search={search} cards={cards} compared={compared} labels={labels} onPlay={(wish) => go(withWish(latest.current, wish))} onPoint={point} />
      <section aria-label="Games" aria-busy={navigation.state === "loading"} className="results feel-wall" data-waits={(answered.me && own === null) || undefined} ref={wall}>
        {games.length > 0 ? (
          <>
            <SizeRule games={games} />
            <Wall games={games} forBoth={forBoth} chosenBy={`${search} ${page}`} first noteLines={3} note={(game) => noteFor(game, answered, labels)} />
          </>
        ) : (
          <NothingFits mix={answered} side={side} />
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

/** Changes the search. Every change is a step that "back" and Ctrl+Z take back. */
function useChanges(mix: Mix, answered: Mix, side: Side) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const navigation = useNavigation();
  const [learned, setLearned] = useState<Labels>({});
  // Whoever is faster than the page changes what they asked for last, and not what the page shows.
  const latest = useRef(mix);
  const steps = useRef(0);
  /** The last change, until the page shows it. */
  const underway = useRef<number | null>(null);
  const shownStep = ((navigation.location?.state ?? state) as Step)?.step;
  const focus = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const goesBack = () => void (underway.current = null);
    addEventListener("popstate", goesBack);
    return () => removeEventListener("popstate", goesBack);
  }, []);
  useEffect(() => {
    // The page shows one step while the next one is already asked for. Taking it for the newest would lose that one.
    if (underway.current !== null && shownStep !== undefined && shownStep !== underway.current) return;
    underway.current = null;
    latest.current = mix;
    const wanted = focus.current;
    focus.current = undefined;
    // On a phone the field would open the keyboard.
    if (wanted === undefined || document.activeElement !== document.body || isTouched()) return;
    const word = wanted && document.querySelector<HTMLElement>(`[data-word="${wanted}"] input`);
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
      focus.current = focusOn;
      if (names) setLearned((known) => ({ ...known, ...names }));
      noteHand(isByHand());
      steps.current += 1;
      underway.current = steps.current;
      void navigate(mixPath(to, { side }), { replace, preventScrollReset: true, state: { ...CHANGED, step: steps.current } satisfies Step });
    },
    [navigate, side],
  );

  const canUndo = (state as Step)?.changed === true;
  useEffect(() => {
    const undo = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || !canUndo) return;
      // In a field with words in it, it takes back what was typed.
      if (event.target instanceof HTMLInputElement && event.target.type !== "range" && event.target.value !== "") return;
      event.preventDefault();
      turns.current = null;
      noteHand(false);
      void navigate(-1);
    };
    addEventListener("keydown", undo);
    return () => removeEventListener("keydown", undo);
  }, [canUndo, navigate]);

  return { latest, go, learned };
}

/** Where nothing is asked for, the wall ends where it is full. */
function fullWall(games: FeelResult[], side: Side, columns?: number): FeelResult[] {
  const all = biggestFirst(games, side);
  return fillWall(all.map((game) => coverSize(game, side)), { keep: 8, least: 19 }, { columns }).map((index) => all[index]!);
}

function NothingFits({ mix, side }: { mix: Mix; side: Side }) {
  const { platform, from, to } = mix.among;
  const filtered = platform !== null || from !== null || to !== null;
  return (
    <EmptySpot>
      <h2>Nobody here but a ghost</h2>
      <p>No game that we know this well has all of it. {isEmptyMix(mix) ? "" : "Make a word smaller, or take one away."}</p>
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
  const but = lacks[0] ? `${has ? ", but" : "Only"} little ${word(lacks[0])}` : "";
  const unwanted = unsure.find(({ address }) => wishes.some(({ key, amount }) => key === address && amount === "never"));
  const maybe = unwanted ? `${has || but ? ", " : ""}maybe ${word(unwanted)}` : "";
  const all = has + but + maybe;
  return all ? all[0]!.toUpperCase() + all.slice(1) : null;
}
