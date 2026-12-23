import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { getFilterOptions } from "../../core/catalog/overview.ts";
import { readCatalogQuery, type Side, withSide } from "../../core/catalog/query.ts";
import { ENOUGH_LOVED, type TasteForm, type Verdict } from "../../core/taste/verdicts.ts";
import { useIsArriving } from "../account/keep.ts";
import { coverAddress } from "../components/cover";
import { EmptySpot } from "../components/empty-spot";
import { AmongFilters } from "../components/feel/among";
import { isByHand, watchTouch } from "../components/feel/flow";
import { Icon } from "../components/icons";
import { useSide } from "../components/side";
import { SaveThem } from "../components/account/save-them";
import { KeepIt, STAYS_YOURS } from "../components/taste/keep";
import { OwnPortrait } from "../components/taste/portrait";
import { FIRST_GAMES, Start } from "../components/taste/start";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import { ANY_GAME, EMPTY_MIX } from "../feel/query.ts";
import { canLearn, firstTable, type OwnGame, type Portrait } from "../taste/answers.server.ts";
import { useAnswer } from "../taste/ask.ts";
import { clearStep, useIsHere, useTaste } from "../taste/store.ts";
import { whyText } from "../taste/words.ts";
import type { CoverSize } from "../wall/cover-size.ts";
import { fillWall } from "../wall/layout.ts";
import { noteHand } from "../wall/regrow.ts";
import type { Route } from "./+types/for-you";
import "../feel.css";

/** The same for everybody: who they are is only known in the browser, and what is for them comes from `taste.ts`. */
export async function loader() {
  const [first, { platforms }, learns] = await Promise.all([firstTable(sql, FIRST_GAMES), getFilterOptions(sql), canLearn(sql)]);
  return { first, platforms, learns };
}

/** Another address of this page shows other games, and the browser asks for those itself. */
export const shouldRevalidate = () => false;

const VIEWS = { games: "Games for you", want: "Want to play", rated: "Your games" } as const;
type View = keyof typeof VIEWS;

/**
 * Runs before the page is shown. Somebody whom Goodplay knows already must not
 * see the start flash by, and only their browser can tell.
 */
const HIDE_START = `try{var f=JSON.parse(localStorage.getItem("goodplay.taste"));if(f.games.filter(function(g){return g.verdict==="loved"}).length>=${ENOUGH_LOVED})document.currentScript.parentElement.dataset.known=""}catch(e){}`;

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
  const loved = form.games.filter(({ verdict }) => verdict === "loved").length;
  /** The start stays until somebody has seen enough of it, also when three games are said. */
  const [rating, setRating] = useState<boolean | null>(null);
  if (isHere && !isArriving && rating === null) setRating(loved < ENOUGH_LOVED);
  const starts = rating ?? true;
  useEffect(watchTouch, []);
  const turn = (to: boolean) => {
    setRating(to);
    scrollTo({ top: 0 });
  };
  /** The note about the last game has nothing to do with what comes now. After "forget everything" it stays, with its way back. */
  const goOn = (to: boolean) => {
    clearStep();
    turn(to);
  };

  return (
    <main id="content" className="for-you" data-server={!isHere || undefined} suppressHydrationWarning>
      <title>Games for you - Goodplay</title>
      <meta name="description" content="Say what you think of a few games you have played, and Goodplay finds the ones for you. It all stays in your browser." />
      {!isHere && <script dangerouslySetInnerHTML={{ __html: HIDE_START }} />}
      {!learns ? (
        <NothingToLearnFrom />
      ) : isArriving ? (
        <h1 className="headline">Getting your games …</h1>
      ) : starts ? (
        <Start first={first} onDone={() => goOn(false)}>
          <p className="stays-yours">{STAYS_YOURS}</p>
          {isHere && form.games.length > 0 && <KeepIt onForgotten={() => turn(true)} />}
        </Start>
      ) : (
        <Own form={form} platforms={platforms} onRate={() => goOn(true)} onForgotten={() => turn(true)} />
      )}
    </main>
  );
}

interface OwnProps {
  form: TasteForm;
  platforms: Route.ComponentProps["loaderData"]["platforms"];
  onRate: () => void;
  onForgotten: () => void;
}

function Own({ form, platforms, onRate, onForgotten }: OwnProps) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const side = useSide();
  const asked = params.get("show");
  const view: View = asked === "want" || asked === "rated" ? asked : "games";
  const among = useMemo(() => amongOf(params), [params]);
  const search = amongSearch(among);
  const [kind, setKind] = useState<number | null>(null);
  /**
   * The wall hangs for what was said when somebody came, or asked for it. It
   * must not change under their hands while they say something about its games.
   */
  const [hungFor, setHungFor] = useState(form);
  const traits = JSON.stringify(form.traits);
  if (JSON.stringify(hungFor.traits) !== traits) setHungFor(form);
  const changed = form.games.length - hungFor.games.length !== 0 || form.games.some(({ id, verdict }, index) => hungFor.games[index]?.id !== id || hungFor.games[index]?.verdict !== verdict);
  const answer = useAnswer("games", hungFor, { search, kind });
  const counts = useMemo(() => new Map<Verdict, number>(["loved", "fine", "no", "want"].map((verdict) => [verdict as Verdict, form.games.filter((said) => said.verdict === verdict).length])), [form]);
  const hangAnew = () => {
    noteHand(isByHand());
    setKind(null);
    setHungFor(form);
  };
  const choose = (next: number | null) => {
    noteHand(isByHand());
    setKind(next);
  };

  const { data } = answer;
  return (
    <>
      <header className="own-head" data-waiting={(!data && !answer.failed) || undefined}>
        {data ? <OwnPortrait portrait={data.portrait} kind={kind} onKind={choose} /> : <h1 className="headline">{answer.failed ? "Games for you" : "Looking at your games …"}</h1>}
        {data && <HowSure portrait={data.portrait} onRate={onRate} />}
      </header>
      <div className="own-tools">
        <nav className="views" aria-label="What to show">
          {(Object.keys(VIEWS) as View[]).map((one) => (
            <Link key={one} to={viewPath(one, params, side)} preventScrollReset aria-current={one === view ? "page" : undefined} data-stop="">
              {VIEWS[one]}
              {one === "want" && counts.get("want")! > 0 && <small>{counts.get("want")!.toLocaleString("en")}</small>}
              {one === "rated" && <small>{(form.games.length - counts.get("want")!).toLocaleString("en")}</small>}
            </Link>
          ))}
        </nav>
        {view === "games" && (
          <AmongFilters
            action="/for-you"
            mix={{ ...EMPTY_MIX, among }}
            side={side}
            platforms={platforms}
            onChange={(to) => {
              noteHand(isByHand());
              void navigate(withSide(`/for-you${amongSearch(to)}`, side), { preventScrollReset: true });
            }}
          />
        )}
      </div>
      {answer.failed && (
        <p className="taste-failed" role="alert">
          Your games didn’t arrive.{" "}
          <button type="button" className="link" onClick={answer.again}>
            Try again
          </button>
        </p>
      )}
      <SaveThem />
      {view === "games" && data && <GamesForYou key={search} games={data.games} hungFor={answer.asked ?? ""} waiting={answer.waiting} enough={data.portrait.loved >= ENOUGH_LOVED} onRate={onRate} />}
      {view === "want" && <SaidList form={form} verdicts={["want"]} />}
      {view === "rated" && <SaidList form={form} verdicts={["loved", "fine", "no"]} />}
      <KeepIt onForgotten={onForgotten} />
      <div className="hang-anew" data-shown={(view === "games" && changed) || undefined} inert={!(view === "games" && changed)}>
        <button type="button" className="button" onClick={hangAnew} data-stop="">
          <Icon name="again" />
          Hang new games
        </button>
      </div>
    </>
  );
}

/** Honest about how much it knows, and how it could know more. */
function HowSure({ portrait: { kinds, against, corrected, loved, counted, waiting }, onRate }: { portrait: Portrait; onRate: () => void }) {
  const guess = loved < 6 ? "a first guess" : loved < 12 ? "a good idea of you" : "a clear picture of you";
  const hasWords = against.length + corrected.length > 0 || kinds.some(({ words }) => words.length > 0);
  return (
    <p className="how-sure">
      <span>
        From {counted.toLocaleString("en")} {counted === 1 ? "game" : "games"}: {guess}.
        {waiting > 0 && ` ${waiting === 1 ? "One more counts as soon as it is" : `${waiting.toLocaleString("en")} more count as soon as they are`} described.`}{" "}
        {hasWords ? "Press a word when it’s wrong." : "They have little in common, so a few more will help."}
      </span>
      <button type="button" className="pill" onClick={onRate} data-stop="">
        <Icon name="plus" />
        <span>
          Rate more <span className="long">games</span>
        </span>
      </button>
    </p>
  );
}

/** So many covers hang at first, and so many more come at a time. */
const [AT_FIRST, MORE] = [48, 48];

function GamesForYou({ games, hungFor, waiting, enough, onRate }: { games: OwnGame[]; hungFor: string; waiting: boolean; enough: boolean; onRate: () => void }) {
  const [most, setMost] = useState(AT_FIRST);
  const shown = useMemo(() => {
    const some = games.slice(0, most);
    return games.length <= most ? some : fillWall(some.map(({ size }) => size), { keep: 12, least: Math.min(some.length, most - 8) }).map((index) => some[index]!);
  }, [games, most]);
  if (games.length === 0) {
    return (
      <EmptySpot>
        <h2>{enough ? "Nothing here for you" : "Not enough to go by yet"}</h2>
        <p>{enough ? "None of the games we know this well can be played there. Try another platform, or other years." : "Goodplay needs three games you loved before it can look for others."}</p>
        {!enough && (
          <p>
            <button type="button" className="button" onClick={onRate}>
              Rate more games
            </button>
          </p>
        )}
      </EmptySpot>
    );
  }
  return (
    <section className="results own-wall" aria-label="Games for you" aria-busy={waiting}>
      <p className="own-rule">
        The bigger the cover, the more it’s <b className="you">you</b>. <span>In the ring is the score, as everywhere: critics left, players right.</span>
      </p>
      <Wall
        games={shown}
        name="for-you"
        first
        noteLines={3}
        chosenBy={hungFor}
        sizeOf={({ size }): CoverSize => size}
        note={({ why, size }) => whyText(why, size === 1)}
        more={({ why, size }) =>
          size > 2 && (
            <span className="because" aria-hidden="true">
              {why.like.map(({ id, coverImageId }) => coverImageId && <img key={id} src={coverAddress(coverImageId)} alt="" />)}
            </span>
          )
        }
        sign={(game) =>
          game.longShot && (
            <span className="long-shot">
              <Icon name="wild" />
              Long shot
            </span>
          )
        }
      />
      {games.length > shown.length && (
        <p className="more">
          <span>The further down, the looser the fit.</span>
          <button type="button" className="button" onClick={() => setMost((count) => count + MORE)} data-stop="">
            More games
          </button>
        </p>
      )}
    </section>
  );
}

const LISTS: Record<Verdict, { title: string; none: string; size: CoverSize }> = {
  loved: { title: "Loved", none: "None yet.", size: 2 },
  fine: { title: "Just fine", none: "None yet.", size: 1 },
  no: { title: "Not for you", none: "None yet.", size: 1 },
  want: { title: "Want to play", none: "Point at a cover, or tap the heart on it, and choose “Want to play”. It waits for you here.", size: 2 },
};
const MOST_IN_A_LIST = 60;

/** Everything that somebody has said, the newest first, to look through and to change. */
function SaidList({ form, verdicts }: { form: TasteForm; verdicts: Verdict[] }) {
  const ids = useMemo(() => form.games.map(({ id }) => id), [form]);
  // The order doesn't matter here, so taking something back asks for nothing new.
  const answer = useAnswer("cards", form, { games: ids.toSorted((a, b) => a - b) });
  const cards = useMemo(() => new Map(answer.data?.map((card) => [card.id, card])), [answer.data]);
  const [all, setAll] = useState(false);
  return verdicts.map((verdict) => {
    const { title, none, size } = LISTS[verdict];
    const said = form.games.filter((one) => one.verdict === verdict).toReversed();
    const games = said.slice(0, all ? undefined : MOST_IN_A_LIST).flatMap(({ id }) => cards.get(id) ?? []);
    return (
      <section key={verdict} className="said-list">
        <h2>
          {title} {said.length > 0 && <small>{said.length.toLocaleString("en")}</small>}
        </h2>
        {said.length === 0 && <p>{none}</p>}
        {games.length > 0 && <Wall games={games} name={verdict} inOrder sizeOf={() => size} />}
        {said.length > MOST_IN_A_LIST && !all && (
          <p className="more">
            <span>These are the last {MOST_IN_A_LIST}.</span>
            <button type="button" className="button quiet" onClick={() => setAll(true)}>
              All {said.length.toLocaleString("en")}
            </button>
          </p>
        )}
      </section>
    );
  });
}

function NothingToLearnFrom() {
  return (
    <EmptySpot>
      <h1>Nothing to compare yet</h1>
      <p>Games for you come from what each game is like, and nobody has described the games of this catalog yet.</p>
    </EmptySpot>
  );
}

function amongOf(params: URLSearchParams) {
  const { platform, from, to } = readCatalogQuery(params);
  return { ...ANY_GAME, platform, from, to };
}

function amongSearch({ platform, from, to }: ReturnType<typeof amongOf>): string {
  const params = new URLSearchParams(Object.entries({ platform, from, to }).flatMap(([name, value]) => (value === null ? [] : [[name, String(value)]])));
  return params.size > 0 ? `?${params}` : "";
}

function viewPath(view: View, params: URLSearchParams, side: Side): string {
  const next = new URLSearchParams(amongSearch(amongOf(params)));
  if (view !== "games") next.set("show", view);
  return withSide(`/for-you${next.size > 0 ? `?${next}` : ""}`, side);
}
