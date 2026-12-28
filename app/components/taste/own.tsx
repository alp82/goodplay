import { type ReactNode, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import type { Side } from "../../../core/catalog/query.ts";
import { changesBetween, hasChanges } from "../../../core/taste/changes.ts";
import { ENOUGH_LOVED, type TasteForm } from "../../../core/taste/verdicts.ts";
import { Platforms } from "./platforms";
import { chosenPlatforms, wallSearch, withPlatforms } from "../../taste/platforms.ts";
import { ANY_GAME, EMPTY_MIX } from "../../feel/query.ts";
import "../../portrait.css";
import type { Route } from "../../routes/+types/for-you";
import type { Place } from "../../routes/for-you";
import type { OwnGame } from "../../taste/answers.server.ts";
import { useAnswer } from "../../taste/ask.ts";
import { useTaste } from "../../taste/store.ts";
import { wantedIn } from "../../taste/own-lists.ts";
import { LEVEL_WORDS, moreLovedText, whyText } from "../../taste/words.ts";
import { coverSize } from "../../wall/cover-size.ts";
import { fillWall } from "../../wall/layout.ts";
import { noteHand } from "../../wall/regrow.ts";
import { SaveThemOnce } from "../account/save-them";
import { SmallCover } from "../cover";
import { EmptySpot } from "../empty-spot";
import { AmongFilters } from "../feel/among";
import { isByHand } from "../feel/flow";
import { Icon } from "../icons";
import { useSide } from "../side";
import { BESIDE, Wall } from "../wall";
import { Failed } from "./failed";
import { FirstOnes } from "./first-ones";
import { LovedOnes, OwnPortrait } from "./portrait";
import { YourGames } from "./your-games";
import * as say from "../../texts/taste.tsx";
import * as frameSay from "../../texts/frame.tsx";
import * as steamSay from "../../texts/steam.tsx";
import { amongAll } from "../../texts/feel.ts";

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
            <h2>{say.findsForYou(moreLovedText(missing))}</h2>
            <p>
              <button type="button" className="button" onClick={onRate}>
                {say.pickGames}
              </button>
            </p>
          </>
        ) : (
          <>
            <h2>{say.nothingHere}</h2>
            {onWiden && (
              <p>
                <button type="button" className="button" onClick={onWiden}>
                  {amongAll}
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
      <section className="results own-wall" aria-label={frameSay.gamesForYou} aria-busy={waiting}>
        {shown.length > 0 && <OwnWall games={shown} name="for-you" hungFor={hungFor} first />}
        {sure.length > shown.length && (
          <p className="more">
            <button type="button" className="button" onClick={() => setMost((count) => count + MORE)} data-stop="">
              {steamSay.moreGames}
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
            {say.surprise}
          </span>
        )
      }
    />
  );
}

interface OwnProps {
  shown: TasteForm;
  regroup: () => void;
  children: ReactNode;
  asked: () => { place: Place; side: Side };
  pathOf: (place: Place, side: Side) => string;
  form: TasteForm;
  place: Place;
  platforms: Route.ComponentProps["loaderData"]["platforms"];
  onRate: () => void;
}

/** Further down than this, other games begin at their first row again. */
const STILL_AT_THE_TOP = 200;

export default function Own({ shown: said, regroup, form, place, platforms, onRate, asked, pathOf, children }: OwnProps) {
  const navigate = useNavigate();
  const side = useSide();

  const { view, among, kind } = place;
  const search = wallSearch(among);
  const chosen = chosenPlatforms(among);
  /**
   * The wall hangs for what was said when somebody came, or asked for it. It
   * must not change under their hands while they say something about its games.
   */
  const [hungFor, setHungFor] = useState(form);
  const traits = JSON.stringify(form.traits);
  if (JSON.stringify(hungFor.traits) !== traits) setHungFor(form);
  const changed = hasChanges(changesBetween(hungFor, form, 1, 0));
  const answer = useAnswer("games", hungFor, { search, kind });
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

  const { steam } = useTaste();
  // Exclude the whole library, including the rows still folded away. It
  // contributes no word, example or weight to the taste.
  const data = useMemo(() => {
    if (!answer.data || !steam.games.length) return answer.data;
    const known = new Set(steam.games.map(([id]) => id));
    return { ...answer.data, games: answer.data.games.filter(({ id }) => !known.has(id)) };
  }, [answer.data, steam]);
  const loved = form.games.filter(({ verdict }) => verdict === "loved").length;
  const lovedOnes = <LovedOnes loved={loved} to={pathOf({ view: "rated", among, kind: null }, side)} />;
  return (
    <div className="own" data-view={view}>
      {children}
      {view === "games" && (
        <>
          <AmongFilters action="/for-you" mix={{ ...EMPTY_MIX, among }} side={side} platforms={platforms} onChange={(to) => go({ among: withPlatforms(to, chosen) })}>
            <Platforms id="platform" platforms={platforms} chosen={chosen} choose={(next) => go({ among: withPlatforms(among, next) })} />
          </AmongFilters>
          {data ? <OwnPortrait portrait={data.portrait} kind={kind !== null && data.portrait.kinds.length > Math.max(1, kind) ? kind : null} onKind={(to) => go({ kind: to })} onRate={onRate}>{lovedOnes}</OwnPortrait> : !answer.failed && <PortraitToCome>{lovedOnes}</PortraitToCome>}
        </>
      )}
      <Failed answer={answer}>{say.yourGames}</Failed>
      {view === "games" && data && (
        <GamesForYou key={search} games={data.games} hungFor={answer.asked ?? ""} waiting={answer.waiting} missing={ENOUGH_LOVED - data.portrait.loved} onRate={onRate} onWiden={search ? () => go({ among: ANY_GAME, kind: null }) : undefined} />
      )}
      {view === "want" && wanted.length === 0 ? <EmptySpot><h2>{say.nothingSaved}</h2></EmptySpot> : view !== "games" && (
        <YourGames key={view} regroup={regroup} bring={null} form={said} wanted={view === "want" ? wanted : undefined} portrait={data?.portrait} onRate={onRate} />
      )}
      <FirstOnes beside={view} from={data} form={said} to={pathOf({ view: "games", among, kind: null }, side)} />
      <div className="hang-anew" data-shown={(view === "games" && changed) || undefined} inert={!(view === "games" && changed)}>
        <button type="button" className="button" onClick={hangAnew} data-stop="">
          <Icon name="again" />
          {say.showNew}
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
