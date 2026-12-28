import { lazy, Suspense, useEffect, useEffectEvent, useMemo, useState } from "react";
import { again } from "../components/again.ts";
import { createPath, Link, useLocation, useNavigate, useNavigationType, useSearchParams } from "react-router";
import { readSide, type Side, withSide } from "../../core/catalog/query.ts";
import { ENOUGH_LOVED, idsIn, playedIn, type TasteForm } from "../../core/taste/verdicts.ts";
import { isJoining } from "../account/keep.ts";
import { EmptySpot } from "../components/empty-spot";
import { watchTouch } from "../components/feel/flow";
import { Mark } from "../components/icons";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { KnownBefore } from "../components/taste/known-before";
import { SteamButton, useSteam } from "../components/taste/steam";
import { canBringSteam } from "../taste/steam.server.ts";
import { Start } from "../components/taste/start";
import { sql } from "../database.server";
import { readPlatforms } from "../feel/platforms.server.ts";
import { type Among, amongParams, readAmong } from "../feel/query.ts";
import { canLearn } from "../taste/answers.server.ts";
import { firstTable } from "../taste/first-table.server.ts";
import { fromSteam } from "../taste/imported.ts";
import { remembered } from "../taste/remembered.ts";
import { clearStep, ownerOf, useIsHere, useTaste } from "../taste/store.ts";
import { wantedIn } from "../taste/own-lists.ts";
import { useWayBack } from "../taste/way-back.ts";
import { useRouter } from "../word-planet/use-router.ts";
import type { Route } from "./+types/for-you";
import * as say from "../texts/taste.tsx";
import * as frameSay from "../texts/frame.tsx";
import { forYou } from "../texts/frame.tsx";
import { inDigits, placeWithoutRoot } from "../../core/language.ts";

/** The same for everybody: who they are is only known in the browser, and what is for them comes from `taste.ts`. */
export async function loader() {
  const [first, platforms, learns] = await Promise.all([firstTable(), readPlatforms(), canLearn(sql)]);
  return { first, platforms, learns, steam: canBringSteam() };
}

/** Another address of this page shows other games, and the browser asks for those itself. */
export const shouldRevalidate = () => false;

// Returning players need the wall before hydration. A new player only needs the start.
const loadWall = again(() => import("../components/taste/own"));
const Own = typeof document !== "undefined" && document.querySelector(".for-you[data-known]") ? (await loadWall()).default : lazy(loadWall);

type View = keyof typeof say.VIEWS;

/** Somebody else's list, or one that has just arrived from an account, begins the page anew. */
export default function ForYou(props: Route.ComponentProps) {
  const { link } = useTaste();
  return <Page key={ownerOf(link)} {...props} />;
}

/** How long an apparently empty list waits before leading its owner to the start. */
const PATIENCE = 5000;

function useIsArriving(page: { signedIn: boolean } | undefined, returning: boolean) {
  const { link, form } = useTaste();
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsOver(true), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  // Even with local games, let the account arrive before claiming a one-use Steam return.
  return !isOver && isJoining(page, link) && (returning || idsIn(form).size === 0);
}

/** Only the grouping is held. The corners always read the latest words. */
function useShown(view: View | "start", revision: number, form: TasteForm) {
  const [shown, setShown] = useState({ view, revision, form });
  const regroup = () => setShown({ view, revision, form });
  if (shown.view !== view || shown.revision !== revision) regroup();
  return { shown: shown.form, regroup };
}

function Page({ loaderData, matches }: Route.ComponentProps) {
  const { first, platforms, learns } = loaderData;
  const isHere = useIsHere();
  const { form, steam: { revision } } = useTaste();
  const here = useLocation();
  const [params] = useSearchParams();
  const returning = params.has("steam") || here.state?.steamPending === true;
  const isArriving = useIsArriving(matches[0].loaderData, returning);
  const place = useMemo(() => readPlace(params), [params]);
  const { starts, setRating } = useStart(form, place, isHere && !isArriving, returning);
  const steam = useSteam(starts, isHere && !isArriving);
  useEffect(watchTouch, []);
  const back = useWayBack();
  const navigate = useNavigate();
  const asked = useAsked();
  const { shown, regroup } = useShown(starts ? "start" : place.view, revision, form);
  const goOn = (to: boolean) => {
    // The note about the last game has nothing to do with what comes now.
    clearStep();
    setRating(to);
    const { at, next, path: latest, place: last, side } = asked();
    const path = last.view === "games" ? latest : pathOf({ ...last, view: "games", kind: null }, side);
    if (path !== next) void navigate(path, { replace: path === at, state: here.state, defaultShouldRevalidate: false });
    scrollTo({ top: 0 });
  };

  return (
    <main id="content" data-place={forYou} className="for-you" data-server={!isHere || undefined} suppressHydrationWarning>
      <PageHead title={frameSay.gamesForYou} description={say.forYouIs} path="/for-you" />
      {!isHere && <KnownBefore />}
      {learns && (
        <noscript>
          <style>{".taste-start { display: none }"}</style>
          <EmptySpot>
            <h1>{say.needsScript}</h1>
            <p>
              <Link to="/" className="button">
                {say.gamesByFeel}
              </Link>
            </p>
          </EmptySpot>
        </noscript>
      )}
      {!learns ? (
        <NothingToLearnFrom />
      ) : isArriving ? (
        <h1 className="headline">{say.gettingGames}</h1>
      ) : starts ? (
        <>
          {isHere && <ViewsAtStart form={form} place={place} />}
          <Start steam={loaderData.steam ? steam : null} first={first} onward={back?.says ?? say.seeAll} onDone={back?.go ?? (() => goOn(false))} />
        </>
      ) : (
        <Suspense>
          <Own shown={shown} regroup={regroup} asked={asked} pathOf={pathOf} bring={loaderData.steam && <SteamButton onClick={() => { goOn(true); steam.bring(); }} />} form={form} place={place} platforms={platforms} onRate={() => goOn(true)}>
            <h1 className="visually-hidden">{say.VIEWS[place.view]}</h1>
            <Views form={form} shown={shown} place={place} />
          </Own>
        </Suspense>
      )}
    </main>
  );
}

/** Whether the start is what somebody sees. `knows` once it is known what they have said. */
function useStart(form: TasteForm, place: Place, knows: boolean, returning: boolean) {
  /** The start stays until somebody has seen enough of it, also when three games are said. */
  const [rating, setRating] = useState<boolean | null>(returning ? true : null);
  /** Whoever comes to a list without any games gets the start, and keeps it when they say the first one. */
  const [isLed, setLed] = useState(false);
  const cameBack = useNavigationType() === "POP";
  const { steam } = useTaste();
  const hasNothing = idsIn(form).size === 0 && steam.games.length === 0;
  const isStart = place.view === "games";
  if (knows && rating === null) {
    setRating(form.games.filter(({ verdict }) => verdict === "loved").length < ENOUGH_LOVED || (cameBack && remembered.wasStarting));
    setLed(hasNothing);
  }
  if (isLed && isStart) setLed(false);
  /** The lists of what somebody has said are there from the first game on. */
  const starts = (rating ?? true) && (isStart || isLed || !knows);
  useEffect(() => {
    if (rating !== null) remembered.wasStarting = starts;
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
function Views({ form, shown = form, place: { view, among } }: { shown?: TasteForm; form: TasteForm; place: Place }) {
  const side = useSide();
  const { steam } = useTaste();
  const rated = view === "rated" ? shown : form;
  const imported = fromSteam(steam.games, rated).length;
  const counts: Record<View, number> = { games: 0, want: wantedIn(view === "want" ? shown : form).length, rated: playedIn(rated).size + imported };
  return (
    <nav className="views" aria-label={say.whatToShow}>
      {(Object.keys(say.VIEWS) as View[]).filter((one) => one !== "want" || one === view || counts.want > 0).map((one) => (
        <Link key={one} to={pathOf({ view: one, among, kind: null }, side)} preventScrollReset aria-current={one === view ? "page" : undefined} data-stop="">
          {one === "games" && <Mark />}
          {say.VIEWS[one]}
          {counts[one] > 0 && <small>{inDigits(counts[one])}</small>}
        </Link>
      ))}
    </nav>
  );
}
/** The loved games lie on the shelf there. Whoever comes with others finds the way to them, and it never comes up while they answer, because that would push the covers away. */
function ViewsAtStart({ form, place }: { form: TasteForm; place: Place }) {
  const { steam } = useTaste();
  const [hasMore] = useState(() => hasMoreThanLoved(form) || steam.games.length > 0);
  return hasMore && <Views form={form} place={{ ...place, view: "games" }} />;
}
const hasMoreThanLoved = ({ games, states = [] }: TasteForm) => states.length > 0 || games.some(({ verdict }) => verdict !== "loved");

function NothingToLearnFrom() {
  return (
    <EmptySpot>
      <h1>{say.nothingDescribed}</h1>
    </EmptySpot>
  );
}

/** Where somebody is on this page. All of it stands in the address, so that Back goes one step back. Nothing in it says what they love. */
export interface Place {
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
    const at = placeWithoutRoot(router.state.location);
    const next = placeWithoutRoot(router.state.navigation.location ?? at);
    const { pathname, search } = next.pathname === here.pathname ? next : here;
    const params = new URLSearchParams(search);
    return { at: createPath(at), next: createPath(next), path: pathname + search, place: readPlace(params), side: readSide(params) };
  };
}

function readPlace(params: URLSearchParams): Place {
  const [view, kind] = [params.get("show"), Number(params.get("kind"))];
  return { view: view === "want" || view === "rated" ? view : "games", among: readAmong(params), kind: Number.isInteger(kind) && kind > 0 ? kind - 1 : null };
}

function pathOf({ view, among, kind }: Place, side: Side): string {
  const next = new URLSearchParams(amongParams(among));
  if (view !== "games") next.set("show", view);
  else if (kind !== null) next.set("kind", String(kind + 1));
  return withSide(`/for-you${next.size > 0 ? `?${next}` : ""}`, side);
}
