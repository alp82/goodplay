import type { Imported } from "../../../core/taste/imported.ts";
import { type ReactNode, useMemo, useState } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { EMPTY_FORM, type TasteForm } from "../../../core/taste/verdicts.ts";
import { useIsHeld } from "../../corners/held.ts";
import type { Portrait } from "../../taste/answers.server.ts";
import { useAnswer } from "../../taste/ask.ts";
import { sync } from "../../account/keep.ts";
import { fromSteam } from "../../taste/imported.ts";
import { useTaste } from "../../taste/store.ts";
import { SteamIcon } from "../steam-icon";
import { hours, SteamCredit, useSteamCards } from "./steam";
import { OWN_LISTS, type OwnListName, ownLists } from "../../taste/own-lists.ts";
import { SAYS, YOU_LOVED } from "../../taste/words.ts";
import { SaveThem } from "../account/save-them";
import { Icon } from "../icons";
import { Wall } from "../wall";
import { Failed } from "./failed";
import { Words } from "./portrait";
import * as say from "../../texts/taste.tsx";
import * as steamSay from "../../texts/steam.tsx";
import { both, inDigits } from "../../../core/language.ts";

/** A game that somebody says something about keeps its place in the lists while a hand is on a cover. So "Finished" doesn't take it away before they can say how it was. */
export function useHung(form: TasteForm): TasteForm {
  const isHeld = useIsHeld();
  const [hung, setHung] = useState(form);
  if (!isHeld && hung !== form) setHung(form);
  return isHeld ? hung : form;
}

/** Everything that somebody has said, beside the words that came from it, to look through and to change. */
export function YourGames({ bring, form, wanted, portrait, onRate }: { bring: ReactNode; form: TasteForm; wanted?: number[] | undefined; portrait: Portrait | undefined; onRate: () => void }) {
  const lists = useMemo(() => ownLists(form), [form]);
  const games = [...new Set(wanted ?? Object.values(lists).flat())].sort((a, b) => a - b);
  const answer = useAnswer("cards", games.length ? EMPTY_FORM : null, { games });
  const cards = useMemo(() => new Map(answer.data?.map((card) => [card.id, card])), [answer.data]);
  return (
    <>
      {!wanted && (
        <>
          <div className="list-actions">
            {bring}
            <button type="button" className="pill rate-more" onClick={onRate} data-stop="">
              <Icon name="plus" />
              {say.rateMore}
            </button>
          </div>
          <SaveThem />
          <FromSteam form={form} />
        </>
      )}
      <Failed answer={answer}>{say.yourGames}</Failed>
      {answer.waiting && !answer.data && <output>{say.gettingGames}</output>}
      {wanted ? <SaidList name="want" cards={cards} said={wanted} /> : OWN_LISTS.map((name) => <SaidList key={name} cards={cards} name={name} said={lists[name]} words={name === "no" ? portrait?.against : undefined} />)}
    </>
  );
}

const LARGE: (OwnListName | "want")[] = ["want", "playing", "loved"];
const MOST_IN_A_LIST = 60;

interface SaidListProps {
  cards: ReadonlyMap<number, GameCard>;
  name: OwnListName | "want";
  /** The newest first. */
  said: number[];
  words?: Portrait["against"] | undefined;
}

/** Games that somebody has said the same about. It has the sign of the button that said it. */
function SaidList({ cards, name, said, words = [] }: SaidListProps) {
  const [all, setAll] = useState(false);
  const games = said.slice(0, all ? undefined : MOST_IN_A_LIST).flatMap((id) => cards.get(id) ?? []);
  if (said.length === 0) return null;
  return (
    <section className="said-list">
      {/* With only one list on the page, its name stands above it already. */}
      {name !== "want" && (
        <h2 data-verdict={name}>
          <Icon name={SAYS[name].icon} />
          {name === "loved" ? YOU_LOVED : SAYS[name].text} <small>{inDigits(said.length)}</small>
        </h2>
      )}
      {words.length > 0 && (
        <p className="traits">
          <Words words={words} of="no" />
        </p>
      )}
      {games.length > 0 && <Wall games={games} name={name} inOrder sizeOf={() => (LARGE.includes(name) ? 2 : 1)} />}
      {said.length > MOST_IN_A_LIST && !all && (
        <p className="more">
          <button type="button" className="button quiet" onClick={() => setAll(true)}>
            {say.allOf(said.length)}
          </button>
        </p>
      )}
    </section>
  );
}

/** Enough for a few rows. Even the largest library never needs every cover
 * at once. Each further wall has its own layout and keyboard navigation. */
const FIRST_STEAM = 24;
const STEAM_BATCH = 500;

function FromSteam({ form }: { form: TasteForm }) {
  const list = useTaste();
  const { games } = list.steam;
  const [limit, setLimit] = useState(FIRST_STEAM);
  const remaining = useMemo(() => fromSteam(games, form), [form, games]);
  const next = limit === FIRST_STEAM ? STEAM_BATCH : limit + STEAM_BATCH;
  const batches = Math.ceil(Math.min(limit, remaining.length) / STEAM_BATCH);
  if (!games.length) return null;
  const latest = games.reduce((last, [, , at]) => Math.max(last, at), 0);
  const earliest = games.reduce((first, [, , at]) => Math.min(first, at), latest);
  const date = new Intl.DateTimeFormat(both("en-GB", "de"), { day: "numeric", month: "short", year: "numeric" }).formatRange(earliest, latest);
  return (
    <section className="said-list steam-list" aria-label={say.fromSteam}>
      <h2><SteamIcon /> {say.fromSteam} <small>{inDigits(remaining.length)}</small></h2>
      <div className="steam-details">
        <p><SteamCredit /> · {say.imported} <time>{date}</time></p>
        <button type="button" className="pill" onClick={() => void sync.steam([], "remove", list)} data-stop="">{say.removeSteam}</button>
      </div>
      {!remaining.length && <p>{say.allListed}</p>}
      {Array.from({ length: batches }, (_, at) => (
        <SteamBatch key={at} entries={remaining.slice(at * STEAM_BATCH, Math.min(limit, (at + 1) * STEAM_BATCH))} at={at} />
      ))}
      {remaining.length > limit && (
        <p className="more">
          <button type="button" className="button quiet" onClick={() => setLimit(next)}>
            {remaining.length <= next ? say.allOf(remaining.length) : steamSay.moreGames}
          </button>
        </p>
      )}
    </section>
  );
}

function SteamBatch({ entries, at }: { entries: Imported[]; at: number }) {
  const { displayed, answer } = useSteamCards(entries);
  return (
    <>
      <Failed answer={answer}>{say.steamGames}</Failed>
      {answer.waiting && !displayed.length && <output>{say.gettingGames}</output>}
      {displayed.length > 0 && <Wall games={displayed} name={`from-steam-${at}`} inOrder sizeOf={() => 1} sign={({ minutes }) => <span className="hours">{hours(minutes)}</span>} />}
    </>
  );
}
