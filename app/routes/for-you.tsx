import { type ReactNode, useEffect, useEffectEvent, useMemo, useState } from "react";
import { createPath, Link, useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { readSide, type Side, withSide } from "../../core/catalog/query.ts";
import { changesBetween, hasChanges } from "../../core/taste/changes.ts";
import { ENOUGH_LOVED, idsIn, playedIn, type TasteForm } from "../../core/taste/verdicts.ts";
import { useIsArriving } from "../account/keep.ts";
import { SaveThemOnce } from "../components/account/save-them";
import { SmallCover } from "../components/cover";
import { EmptySpot } from "../components/empty-spot";
import { AmongFilters } from "../components/feel/among";
import { isByHand, watchTouch } from "../components/feel/flow";
import { Icon, Mark } from "../components/icons";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { Failed } from "../components/taste/failed";
import { FirstOnes } from "../components/taste/first-ones";
import { KnownBefore } from "../components/taste/known-before";
import { LovedOnes, OwnPortrait } from "../components/taste/portrait";
import { Start } from "../components/taste/start";
import { SaidList, useHung, YourGames } from "../components/taste/your-games";
import { BESIDE, Wall } from "../components/wall";
import { sql } from "../database.server";
import { readPlatforms } from "../feel/platforms.server.ts";
import { type Among, amongParams, ANY_GAME, EMPTY_MIX, readAmong } from "../feel/query.ts";
import { canLearn, type OwnGame } from "../taste/answers.server.ts";
import { useAnswer } from "../taste/ask.ts";
import { firstTable } from "../taste/first-table.server.ts";
import { clearStep, useIsHere, useTaste } from "../taste/store.ts";
import { wantedIn } from "../taste/own-lists.ts";
import { useWayBack } from "../taste/way-back.ts";
import { LEVEL_WORDS, moreLovedText, whyText } from "../taste/words.ts";
import { coverSize } from "../wall/cover-size.ts";
import { fillWall } from "../wall/layout.ts";
import { noteHand } from "../wall/regrow.ts";
import { useRouter } from "../word-planet/use-router.ts";
import type { Route } from "./+types/for-you";

/** The same for everybody: who they are is only known in the browser, and what is for them comes from `taste.ts`. */
export async function loader() {
  const [first, platforms, learns] = await Promise.all([firstTable(), readPlatforms(), canLearn(sql)]);
  return { first, platforms, learns };
}

/** Another address of this page shows other games, and the browser asks for those itself. */
export const shouldRevalidate = () => false;

const VIEWS = { games: "Games for you", want: "Want to play", rated: "Your games" } as const;
type View = keyof typeof VIEWS;

/** They opened a game from the start, and find the start again when they come back from it. */
let wasStarting = false;

/** Somebody else's list, or one that has just arrived from an account, begins the page anew. */
export default function ForYou(props: Route.ComponentProps) {
  const { link } = useTaste();
  return <Page key={link?.is === "in" ? link.account : (link?.is ?? "guest")} {...props} />;
}

function Page({ loaderData, matches }: Route.ComponentProps) {
  const { first, platforms, learns } = loaderData;
  const isHere = useIsHere();
  const isArriving = useIsArriving(matches[0].loaderData);
  const { form } = useTaste();
  const here = useLocation();
  const [params] = useSearchParams();
  const place = useMemo(() => readPlace(params), [params]);
  const { starts, setRating } = useStart(form, place, isHere && !isArriving);
  useEffect(watchTouch, []);
  const back = useWayBack();
  const navigate = useNavigate();
  const asked = useAsked();
  const goOn = (to: boolean) => {
    // The note about the last game has nothing to do with what comes now.
    clearStep();
    setRating(to);
    const { at, next, path: latest, place: last, side } = asked();
    const path = last.view === "games" ? latest : pathOf({ ...last, view: "games", kind: null }, side);
    if (path !== next) void navigate(path, { replace: path === at, state: here.state });
    scrollTo({ top: 0 });
  };

  return (
    <main id="content" data-place="For you" className="for-you" data-server={!isHere || undefined} suppressHydrationWarning>
      <PageHead title="Games for you" description="Say what you think of a few games you have played, and GoodPlay finds the ones for you." path="/for-you" />
      {!isHere && <KnownBefore />}
      {learns && (
        <noscript>
          <style>{".taste-start { display: none }"}</style>
          <EmptySpot>
            <h1>Games for you need JavaScript</h1>
            <p>
              <Link to="/" className="button">
                Games by feel
              </Link>
            </p>
          </EmptySpot>
        </noscript>
      )}
      {!learns ? (
        <NothingToLearnFrom />
      ) : isArriving ? (
        <h1 className="headline">Getting your games …</h1>
      ) : starts ? (
        <>
          {isHere && <ViewsAtStart form={form} place={place} />}
          <Start first={first} onward={back?.says ?? "See all"} onDone={back?.go ?? (() => goOn(false))} />
        </>
      ) : (
        <Own form={form} place={place} platforms={platforms} onRate={() => goOn(true)} />
      )}
    </main>
  );
}

/** Whether the start is what somebody sees. `knows` once it is known what they have said. */
function useStart(form: TasteForm, place: Place, knows: boolean) {
  /** The start stays until somebody has seen enough of it, also when three games are said. */
  const [rating, setRating] = useState<boolean | null>(null);
  /** Whoever comes to a list without any games gets the start, and keeps it when they say the first one. */
  const [isLed, setLed] = useState(false);
  const cameBack = useNavigationType() === "POP";
  const hasNothing = idsIn(form).size === 0;
  const isStart = place.view === "games";
  if (knows && rating === null) {
    setRating(form.games.filter(({ verdict }) => verdict === "loved").length < ENOUGH_LOVED || (cameBack && wasStarting));
    setLed(hasNothing);
  }
  if (isLed && isStart) setLed(false);
  /** The lists of what somebody has said are there from the first game on. */
  const starts = (rating ?? true) && (isStart || isLed || hasNothing);
  useEffect(() => {
    if (rating !== null) wasStarting = starts;
  }, [rating, starts]);
  const navigate = useNavigate();
  const side = useSide();
  // The start has an address of its own, and whoever comes back from a game finds it there.
  const lead = useEffectEvent(() => navigate(pathOf({ ...place, view: "games" }, side), { replace: true }));
  useEffect(() => {
    if (isLed) void lead();
  }, [isLed]);
  return { starts, setRating };
}

/** What this page can show, and how much of it there is. */
function Views({ form, place: { view, among } }: { form: TasteForm; place: Place }) {
  const side = useSide();
  const counts: Record<View, number> = { games: 0, want: wantedIn(form).length, rated: playedIn(form).size };
  return (
    <nav className="views" aria-label="What to show">
      {(Object.keys(VIEWS) as View[]).filter((one) => one !== "want" || one === view || counts.want > 0).map((one) => (
        <Link key={one} to={pathOf({ view: one, among, kind: null }, side)} preventScrollReset aria-current={one === view ? "page" : undefined} data-stop="">
          {one === "games" && <Mark />}
          {VIEWS[one]}
          {counts[one] > 0 && <small>{counts[one].toLocaleString("en")}</small>}
        </Link>
      ))}
    </nav>
  );
}
/** The loved games lie on the shelf there. Whoever comes with others finds the way to them, and it never comes up while they answer, because that would push the covers away. */
function ViewsAtStart({ form, place }: { form: TasteForm; place: Place }) {
  const [hasMore] = useState(() => hasMoreThanLoved(form));
  return hasMore && <Views form={form} place={{ ...place, view: "games" }} />;
}
const hasMoreThanLoved = ({ games, states = [] }: TasteForm) => states.length > 0 || games.some(({ verdict }) => verdict !== "loved");

interface OwnProps {
  form: TasteForm;
  place: Place;
  platforms: Route.ComponentProps["loaderData"]["platforms"];
  onRate: () => void;
}

/** Further down than this, other games begin at their first row again. */
const STILL_AT_THE_TOP = 200;

function Own({ form, place, platforms, onRate }: OwnProps) {
  const navigate = useNavigate();
  const side = useSide();
  const asked = useAsked();
  const { view, among, kind } = place;
  const search = amongSearch(among);
  /**
   * The wall hangs for what was said when somebody came, or asked for it. It
   * must not change under their hands while they say something about its games.
   */
  const [hungFor, setHungFor] = useState(form);
  const traits = JSON.stringify(form.traits);
  if (JSON.stringify(hungFor.traits) !== traits) setHungFor(form);
  const changed = hasChanges(changesBetween(hungFor, form, 1, 0));
  const answer = useAnswer("games", hungFor, { search, kind });
  const said = useHung(form);
  const wanted = wantedIn(said);
  const go = (to: Partial<Place>) => {
    noteHand(isByHand());
    const last = asked();
    void navigate(pathOf({ ...last.place, view, ...to }, last.side), { preventScrollReset: scrollY < STILL_AT_THE_TOP });
  };
  const hangAnew = () => {
    setHungFor(form);
    // With more games the kinds are others.
    go({ kind: null });
  };

  const { data } = answer;
  const loved = form.games.filter(({ verdict }) => verdict === "loved").length;
  const lovedOnes = <LovedOnes loved={loved} to={pathOf({ view: "rated", among, kind: null }, side)} />;
  return (
    <div className="own" data-view={view}>
      <h1 className="visually-hidden">{VIEWS[view]}</h1>
      <Views form={form} place={place} />
      {view === "games" && (
        <>
          <AmongFilters action="/for-you" mix={{ ...EMPTY_MIX, among }} side={side} platforms={platforms} onChange={(to) => go({ among: to })} />
          {data ? <OwnPortrait portrait={data.portrait} kind={kind !== null && data.portrait.kinds.length > Math.max(1, kind) ? kind : null} onKind={(to) => go({ kind: to })} onRate={onRate}>{lovedOnes}</OwnPortrait> : !answer.failed && <PortraitToCome>{lovedOnes}</PortraitToCome>}
        </>
      )}
      <Failed answer={answer}>Your games</Failed>
      {view === "games" && data && (
        <GamesForYou key={search} games={data.games} hungFor={answer.asked ?? ""} waiting={answer.waiting} missing={ENOUGH_LOVED - data.portrait.loved} onRate={onRate} onWiden={search ? () => go({ among: ANY_GAME, kind: null }) : undefined} />
      )}
      {view === "want" && (wanted.length > 0 ? <SaidList form={said} name="want" said={wanted} /> : <EmptySpot><h2>Nothing saved yet</h2></EmptySpot>)}
      {view === "rated" && <YourGames form={said} portrait={data?.portrait} onRate={onRate} />}
      <FirstOnes beside={view} from={data} form={said} to={pathOf({ view: "games", among, kind: null }, side)} />
      <div className="hang-anew" data-shown={(view === "games" && changed) || undefined} inert={!(view === "games" && changed)}>
        <button type="button" className="button" onClick={hangAnew} data-stop="">
          <Icon name="again" />
          Show new games
        </button>
      </div>
    </div>
  );
}

/** Keeps the place of the tiles, so that the wall doesn't jump when they arrive. */
function PortraitToCome({ children }: { children: ReactNode }) {
  return (
    <div className="portrait">
      {children}
      <ul aria-hidden="true">
        <li className="taste" />
      </ul>
    </div>
  );
}

/** So many covers hang at first, and so many more come at a time. */
const [AT_FIRST, MORE] = [48, 48];
/** More games that could go either way than these are no help. */
const MOST_UNSURE = 24;

interface GamesForYouProps {
  games: OwnGame[];
  hungFor: string;
  waiting: boolean;
  /** How many loved games are still missing before a wall can hang. */
  missing: number;
  onRate: () => void;
  /** Takes the filters away, where there are any. */
  onWiden: (() => void) | undefined;
}

function GamesForYou({ games, hungFor, waiting, missing, onRate, onWiden }: GamesForYouProps) {
  const [most, setMost] = useState(AT_FIRST);
  const [sure, unsure] = useMemo(() => [games.filter((game) => !game.unsure), games.filter((game) => game.unsure).slice(0, MOST_UNSURE)], [games]);
  const shown = useMemo(() => {
    const some = sure.slice(0, most);
    const sizes = some.map((game) => coverSize(game, "both"));
    return sure.length <= most ? some : fillWall(sizes, { keep: 12, least: Math.min(some.length, most - 8) }, { withNotes: true, ...BESIDE }).map((index) => some[index]!);
  }, [sure, most]);
  if (games.length === 0) {
    return (
      <EmptySpot>
        {missing > 0 ? (
          <>
            <h2>{moreLovedText(missing)}, and GoodPlay finds games for you</h2>
            <p>
              <button type="button" className="button" onClick={onRate}>
                Pick games
              </button>
            </p>
          </>
        ) : (
          <>
            <h2>Nothing here for you</h2>
            {onWiden && (
              <p>
                <button type="button" className="button" onClick={onWiden}>
                  Among all games
                </button>
              </p>
            )}
          </>
        )}
      </EmptySpot>
    );
  }
  return (
    <>
      <SaveThemOnce />
      <section className="results own-wall" aria-label="Games for you" aria-busy={waiting}>
        {shown.length > 0 && <OwnWall games={shown} name="for-you" hungFor={hungFor} first />}
        {sure.length > shown.length && (
          <p className="more">
            <button type="button" className="button" onClick={() => setMost((count) => count + MORE)} data-stop="">
              More games
            </button>
          </p>
        )}
        {sure.length === shown.length && unsure.length > 0 && (
          <>
            <h2>{LEVEL_WORDS.open}</h2>
            <OwnWall games={unsure} name="for-you-unsure" hungFor={hungFor} first={shown.length === 0} />
          </>
        )}
      </section>
    </>
  );
}

function OwnWall({ games, name, hungFor, first }: { games: OwnGame[]; name: string; hungFor: string; first: boolean }) {
  const side = useSide();
  return (
    <Wall
      games={games}
      name={name}
      first={first}
      beside
      noteLines={3}
      chosenBy={hungFor}
      // A game that is unlike all others isn't like one of them either.
      note={(game) => (game.longShot ? whyText({ like: [], shared: game.why.shared.slice(0, 2), but: [] }) : whyText(game.why, coverSize(game, side) === 1))}
      more={(game) =>
        coverSize(game, side) > 2 && !game.longShot && (
          <span className="because" aria-hidden="true">
            {game.why.like.map(({ id, coverImageId }) => coverImageId && <SmallCover key={id} imageId={coverImageId} />)}
          </span>
        )
      }
      sign={(game) =>
        game.longShot && (
          <span className="long-shot">
            <Icon name="wild" />
            Surprise
          </span>
        )
      }
    />
  );
}

function NothingToLearnFrom() {
  return (
    <EmptySpot>
      <h1>Nobody has described these games yet</h1>
    </EmptySpot>
  );
}

/** Where somebody is on this page. All of it stands in the address, so that Back goes one step back. Nothing in it says what they love. */
interface Place {
  view: View;
  among: Among;
  /** Which kind of game the wall is kept to, by its place in the portrait. */
  kind: number | null;
}

/**
 * What somebody has asked this page for last. They may still be on the way
 * there, or there already while the page draws what was before. Whatever they
 * press next builds on it. `at` is the address where they are, and `next` the
 * one where they are going, which may be another page.
 */
function useAsked() {
  const router = useRouter();
  const here = useLocation();
  return () => {
    const { location: at, navigation } = router.state;
    const next = navigation.location ?? at;
    const { pathname, search } = next.pathname === here.pathname ? next : here;
    const params = new URLSearchParams(search);
    return { at: createPath(at), next: createPath(next), path: pathname + search, place: readPlace(params), side: readSide(params) };
  };
}

function readPlace(params: URLSearchParams): Place {
  const [view, kind] = [params.get("show"), Number(params.get("kind"))];
  return { view: view === "want" || view === "rated" ? view : "games", among: readAmong(params), kind: Number.isInteger(kind) && kind > 0 ? kind - 1 : null };
}

function amongSearch(among: Among): string {
  const params = new URLSearchParams(amongParams(among));
  return params.size > 0 ? `?${params}` : "";
}

function pathOf({ view, among, kind }: Place, side: Side): string {
  const next = new URLSearchParams(amongParams(among));
  if (view !== "games") next.set("show", view);
  else if (kind !== null) next.set("kind", String(kind + 1));
  return withSide(`/for-you${next.size > 0 ? `?${next}` : ""}`, side);
}
