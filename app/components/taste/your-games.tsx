import { myLists } from "../../texts/frame";
import { Link } from "react-router";
import { labels } from "../../texts/list-links";
import type { Imported } from "../../../core/taste/imported.ts";
import { type ReactNode, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { EMPTY_FORM, type TasteForm } from "../../../core/taste/verdicts.ts";
import { PAGE_SIZE, SORTS } from "../../../core/catalog/query.ts";
import { Pill, placePanel } from "../filters";
import { useSide } from "../side";
import * as listSay from "../../texts/lists.ts";
import type { Portrait } from "../../taste/answers.server.ts";
import { useAnswer } from "../../taste/ask.ts";
import { sync } from "../../account/keep.ts";
import { fromSteam } from "../../taste/imported.ts";
import { useTaste } from "../../taste/store.ts";
import "./your-games.css";
import { SteamIcon } from "../steam-icon";
import { hours, SteamCredit, useSteamCards } from "./steam";
import { OWN_LISTS, type OwnListName, ownLists, pageOfList } from "../../taste/own-lists.ts";
import { SAYS, YOU_LOVED } from "../../taste/words.ts";
import { SaveThem } from "../account/save-them";
import { Icon } from "../icons";
import { Wall } from "../wall";
import { Failed } from "./failed";
import { Words } from "./portrait";
import * as say from "../../texts/taste.tsx";
import * as steamSay from "../../texts/steam.tsx";
import { both, inDigits, LANGUAGE } from "../../../core/language.ts";

/** Everything that somebody has said, beside the words that came from it, to look through and to change. */
export function YourGames({ regroup, bring, form, wanted, portrait, onRate }: { regroup: () => void; bring: ReactNode; form: TasteForm; wanted?: number[] | undefined; portrait: Portrait | undefined; onRate: () => void }) {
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
          <SaveThem shown={form} />
          <FromSteam regroup={regroup} form={form} />
        </>
      )}
      <div className="personal-lists">
        <Link className="pill" to="/lists" state={{mine:true}}>{myLists}</Link>
        <Link className="pill" to="/lists" state={{ source: wanted ? "want" : "own" }}>{labels.create}</Link>
      </div>
      <Failed answer={answer}>{say.yourGames}</Failed>
      {answer.waiting && !answer.data && <output>{say.gettingGames}</output>}
      {wanted ? <SaidList regroup={regroup} name="want" cards={cards} said={wanted} /> : OWN_LISTS.map((name) => <SaidList regroup={regroup} key={name} cards={cards} name={name} said={lists[name]} words={name === "no" ? portrait?.against : undefined} />)}
    </>
  );
}

const LARGE: (OwnListName | "want")[] = ["want", "playing", "loved"];
const byName = new Intl.Collator(LANGUAGE, { numeric: true });

interface ListProps {
  regroup: () => void;
  ordered: (order: string) => number[];
  orders: Record<string, string>;
  children: (ids: number[]) => ReactNode;
}

/** One control for all the groups. Only the pages already passed need
 * remembering. Turning back makes the following games available again. */
function PagedList({ regroup, ordered, orders, children }: ListProps) {
  const [past, setPast] = useState<number[][]>([]);
  const [order, setOrder] = useState("");
  const top = useRef<HTMLDivElement>(null);
  const name = useId();
  const turn = (pages: number[][]) => {
    setPast(pages);
    regroup();
  };
  const last = useRef(past);
  useLayoutEffect(() => {
    if (past === last.current) return;
    last.current = past;
    if (top.current?.querySelector("select:focus")) return;
    top.current?.focus({ preventScroll: true });
    if (top.current && top.current.getBoundingClientRect().top < 0) top.current.scrollIntoView({ block: "start" });
  }, [past]);
  const ids = ordered(order);
  const { previous, current, more, pages } = pageOfList(ids, past, PAGE_SIZE);
  const navigation = pages > 1 && (
    <div className="list-pages">
      {previous.length > 0 && (
        <button type="button" className="button quiet" onClick={() => turn(previous.slice(0, -1))} data-stop="">
          <Icon name="previous" /><span>{listSay.previousPage}</span>
        </button>
      )}
      <span>{listSay.pageOf(previous.length + 1, pages)}</span>
      {more && (
        <button type="button" className="button" onClick={() => turn([...previous, current])} data-stop="">
          {listSay.nextPage}<Icon name="next" />
        </button>
      )}
    </div>
  );
  return (
    <>
      <div className="own-list-tools filters" ref={top} tabIndex={-1}>
        {ids.length > 1 && (
          <Pill name={name} label={listSay.order} value={order} shown={orders[order] ?? ""} onChange={(event) => {
            setOrder(event.currentTarget.value);
            turn([]);
          }}>
            {Object.entries(orders).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
          </Pill>
        )}
        {navigation}
      </div>
      {children(current)}
      {navigation}
    </>
  );
}

interface SaidListProps {
  cards: ReadonlyMap<number, GameCard>;
  name: OwnListName | "want";
  said: number[];
  words?: Portrait["against"] | undefined;
  regroup: () => void;
}

function SaidList({ cards, name, said, words = [], regroup }: SaidListProps) {
  const side = useSide();
  const score = (id: number) => cards.get(id)?.[side === "both" ? "combined" : side] ?? -1;
  const ordered = (order: string) => {
    if (order === "best") return said.toSorted((a, b) => score(b) - score(a));
    if (order === "name") return said.toSorted((a, b) => byName.compare(cards.get(a)?.name ?? "", cards.get(b)?.name ?? ""));
    return said;
  };
  if (!said.length) return null;
  return (
    <section className="said-list">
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
      <PagedList regroup={regroup} ordered={ordered} orders={{ "": say.newestFirst, best: SORTS.best, name: SORTS.name }}>
        {(ids) => {
          const games = ids.flatMap((id) => cards.get(id) ?? []);
          return games.length > 0 && <Wall games={games} name={name} inOrder sizeOf={() => (LARGE.includes(name) ? 2 : 1)} />;
        }}
      </PagedList>
    </section>
  );
}

function FromSteam({ form, regroup }: { form: TasteForm; regroup: () => void }) {
  const { steam: { games, revision } } = useTaste();
  const remaining = useMemo(() => new Map(fromSteam(games, form).map((entry) => [entry[0], entry])), [form, games]);
  if (!games.length) return null;
  const latest = games.reduce((last, [, , at]) => Math.max(last, at), 0);
  const earliest = games.reduce((first, [, , at]) => Math.min(first, at), latest);
  const date = new Intl.DateTimeFormat(both("en-GB", "de"), { day: "numeric", month: "short", year: "numeric" }).formatRange(earliest, latest);
  const ordered = (order: string) => order === "least" ? [...remaining.keys()].reverse() : [...remaining.keys()];
  return (
    <section className="said-list steam-list" aria-label={say.fromSteam}>
      <h2><SteamIcon /> {say.fromSteam} <small>{inDigits(remaining.size)}</small></h2>
      <div className="steam-details">
        <p><SteamCredit /> · {say.imported} <time>{date}</time></p>
        <SteamOptions key={revision} />
      </div>
      {!remaining.size ? <p>{say.allListed}</p> : (
        <PagedList key={revision} regroup={regroup} ordered={ordered} orders={{ "": say.mostPlayed, least: say.leastPlayed }}>
          {(ids) => <SteamPage entries={ids.flatMap((id) => {
            const entry = remaining.get(id);
            return entry ? [entry] : [];
          })} />}
        </PagedList>
      )}
    </section>
  );
}

function SteamPage({ entries }: { entries: Imported[] }) {
  const { displayed, answer } = useSteamCards(entries);
  return (
    <>
      <Failed answer={answer}>{say.steamGames}</Failed>
      {answer.waiting && !displayed.length && <output>{say.gettingGames}</output>}
      {displayed.length > 0 && <Wall games={displayed} name="from-steam" inOrder sizeOf={() => 1} sign={({ minutes }) => <span className="hours">{hours(minutes)}</span>} />}
    </>
  );
}

function SteamOptions() {
  const list = useTaste();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button type="button" className="steam-options" popoverTarget={id} ref={opener} aria-label={say.steamOptions} title={say.steamOptions} data-stop="">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
      <div id={id} className="panel steam-menu" popover="auto" onBeforeToggle={placePanel}>
        <button type="button" className="button quiet" data-stop="" onClick={(event) => {
          event.currentTarget.parentElement?.hidePopover();
          dialog.current?.showModal();
        }}>{say.removeSteam}</button>
      </div>
      <dialog ref={dialog} className="remove-steam" aria-labelledby={id + "-title"} onClose={() => opener.current?.focus()}>
        <h3 id={id + "-title"}>{say.confirmSteam(list.steam.games.length)}</h3>
        <p>{say.keepsRatings}</p>
        <div>
          <button type="button" className="button quiet" onClick={() => dialog.current?.close()}>{steamSay.cancel}</button>
          <button type="button" className="button" onClick={() => {
            dialog.current?.close();
            void sync.steam([], "remove", list);
          }}>{say.removeSteam}</button>
        </div>
      </dialog>
    </>
  );
}
