import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { ENOUGH_LOVED, type TasteForm, type Verdict, VERDICTS } from "../../../core/taste/verdicts.ts";
import { answerKnown, useAnswer } from "../../taste/ask.ts";
import { sayOpinion, sayWord, useIsHere, useTaste } from "../../taste/store.ts";
import { remembered } from "../../taste/remembered.ts";
import { dealAnew, EMPTY_TABLE, isSame, settle, type Table, tableOf } from "../../taste/table.ts";
import { SAYS } from "../../taste/words.ts";
import { Cover, coverArt } from "../cover";
import { Corners } from "../../corners/corners";
import { Icon } from "../icons";
import { CoverName } from "./brick";
import { Failed } from "./failed";
import { FindGame } from "./find";
import { useFlight } from "./flight.ts";
import { Ideas } from "./ideas";
import { useSeatKeys } from "./seat-keys.ts";
import { hours, useSteamPage, type useSteam } from "./steam";
import { Shelf } from "./shelf";
import { TakeBack } from "./take-back";
import { useDealt } from "./use-dealt.ts";
import "../../piles.css";
import * as say from "../../texts/taste.tsx";

/** The question that a tap on a cover answers. */
/** So many covers lie in the row that asks, so many games for somebody below it, and so many loved ones on the shelf between them. The styles have the same steps. */
const SEATS = { wide: { table: 8, row: 10, shelf: 24 }, middle: { table: 6, row: 9, shelf: 10 }, narrow: { table: 8, row: 6, shelf: 6 } };
const isWider = (than: number) => matchMedia(`(min-width: ${than}px)`).matches;
const seatsNow = () => (isWider(1100) ? SEATS.wide : isWider(761) ? SEATS.middle : SEATS.narrow);
const followSeats = (listener: () => void) => {
  addEventListener("resize", listener);
  return () => removeEventListener("resize", listener);
};
/** So many more are asked for than lie on the table, so that the next one is always there at once. */
const IN_THE_DECK = 8;
export const FIRST_GAMES = SEATS.wide.table + IN_THE_DECK;
/** So many games for somebody are asked for. Whoever answers a few of them quickly still finds the next one there. */
const DEALT = 24;

/** The covers of the games that somebody has said something about, as far as this page has seen them. */
const coversSeen = new Map<number, string | null>();
const see = (games: Pick<GameCard, "id" | "coverImageId">[]) => games.forEach(({ id, coverImageId }) => coversSeen.set(id, coverImageId));

/** Whoever comes from their own wall finds its first games dealt already. */
function firstRow(form: TasteForm, seats: number, search: string): Table {
  const wall = answerKnown("games", form, { search, kind: null });
  if (!wall) return EMPTY_TABLE;
  see([...wall.portrait.kinds.flatMap(({ games }) => games), ...wall.portrait.alone]);
  return tableOf(wall.games.filter(({ unsure, longShot }) => !unsure && !longShot).slice(0, DEALT), seats);
}
const pageOrTable = <T,>(page: T[], table: Table) => page.length ? page : table.places;
const idsOn = ({ places }: Table) => new Set(places.flatMap((game) => (game ? [game.id] : [])));

/** Only the ordinary table goes to /taste/ask. Steam games are excluded locally. */
function useQuestions(isHere: boolean, form: TasteForm, table: Table, onTable: ReadonlySet<number>, search: string) {
  const asks = isHere && (form.games.length > 0 || table.passed.length > 0);
  const answer = useAnswer("ask", asks ? form : null, { table: [...onTable], passed: table.passed.slice(-400), count: FIRST_GAMES, deal: DEALT, search });
  const next = !answer.waiting && !answer.failed ? answer.data : undefined;
  return { answer, next };
}

interface StartProps {
  setup: ReactNode;
  /** Only the recommendations below the shelf follow these filters. */
  search: string;
  steam: ReturnType<typeof useSteam> | null;
  /** The games to begin with, which are the same for everybody. */
  first: GameCard[];
  /** What the button beside the games for them says. */
  onward: string;
  onDone: () => void;
}

/**
 * The start, as three piles from top to bottom: covers that ask what somebody
 * has loved, the shelf that those go to, and the games that come out of it.
 * Each answer brings the game that tells the most next.
 */
export function Start({ setup, steam, search, first, onward, onDone }: StartProps) {
  const isHere = useIsHere();
  const { form, verdicts, states, steam: imported } = useTaste();
  const seats = useSyncExternalStore(followSeats, seatsNow, () => SEATS.wide);
  const [memory] = useState(() => remembered);
  /** What lay on the shelf when it was opened. */
  const [opened, setOpened] = useState(() => memory.left?.opened ?? null);
  /** None of these are dealt. A game that somebody takes off the open shelf still lies there. */
  const known = useMemo(() => new Set([...verdicts.keys(), ...(opened ?? [])]), [verdicts, opened]);
  /** What they play or have played is no news to them, but still worth a question. */
  const unwanted = useMemo(() => new Set([...known, ...states.keys()]), [known, states]);
  // Whoever has said something already gets a table of their own, and not the first one.
  const [table, setTable] = useState(() => memory.left?.table ?? (form.games.length > 0 ? EMPTY_TABLE : tableOf(first, SEATS.wide.table)));
  const [row, setRow] = useState(() => memory.left?.row ?? firstRow(form, seats.row, search));
  const [question, setQuestion] = useState<Verdict>("loved");
  const start = useRef<HTMLDivElement>(null);
  const covers = useRef<HTMLUListElement>(null);
  const dealt = useRef<HTMLUListElement>(null);

  const loved = form.games.flatMap(({ id, verdict }) => (verdict === "loved" ? [id] : []));
  const [onTable, inRow] = [idsOn(table), idsOn(row)];
  const { answer, next } = useQuestions(isHere, form, table, onTable, search);
  const counted = Math.min(loved.length, answer.data?.deal?.counted ?? 0);
  const isReady = counted >= ENOUGH_LOVED;

  const settled = isHere ? settle(next ? { ...table, deck: next.games } : table, known, seats.table, inRow) : table;
  if (!isSame(table, settled)) setTable(settled);
  const { page, button, status, advance, label } = useSteamPage(steam, unwanted, seats.table);
  const visible = useMemo(() => new Set(imported.games.map(([id]) => id)), [imported]);
  const elsewhere = visible.size ? new Set([...onTable, ...visible]) : onTable;
  // Each turn through the library needs a fresh deck, even without a new opinion.
  const ideas = isReady ? next?.deal?.games : undefined;
  const best = useMemo(() => visible.size ? ideas?.filter(({ id }) => !visible.has(id)) : ideas, [ideas, visible]);
  const deal = useDealt([row, setRow], { list: dealt, best, isReady, known: unwanted, seats: seats.row, elsewhere });
  useEffect(() => memory.leave({ table, row, opened }), [memory, table, row, opened]);

  const places = pageOrTable(page, table);
  useSeatKeys(covers, { places });
  useSeatKeys(dealt, row);
  useFlight(start, useMemo(() => [...table.taken, ...row.taken], [table.taken, row.taken]), verdicts);

  see([...table.places, ...row.places].flatMap((game) => game ?? []));
  see(next?.deal?.loved ?? []);
  /** Whoever names a game that they loved already wants it to stay so. */
  const name = (game: Pick<GameCard, "id" | "name" | "coverImageId">) => {
    see([{ id: game.id, coverImageId: game.coverImageId }]);
    if (!loved.includes(game.id)) sayOpinion(game, "loved");
  };
  const dealOthers = () => {
    if (page.length) advance();
    else setTable((before) => dealAnew(before, known, inRow));
    // On a phone somebody may have pushed the row to its end.
    covers.current!.scrollTo({ left: 0 });
  };
  /** At the end of the question, and on a phone at the end of the row. */
  const others = (
    <button type="button" className="pill others" onClick={dealOthers} data-stop="">
      <Icon name="again" />
      {label}
    </button>
  );

  return (
    <div className="taste-start" ref={start} data-loved={Math.min(ENOUGH_LOVED, counted)}>
      <header className="ask">
        <h1 key={question}>{say.QUESTIONS[question]}</h1>
        <fieldset className="stamps" aria-label={say.tapSays}>
          {VERDICTS.map((one) => (
            <button key={one} type="button" data-verdict={one} aria-pressed={question === one} onClick={() => setQuestion(one)} data-stop="">
              <Icon name={SAYS[one].icon} />
              {SAYS[one].text}
            </button>
          ))}
        </fieldset>
        {setup}
        {button}
        {label && others}
        <TakeBack covers={coversSeen} />
      </header>
      {status}
      <ul key="covers" ref={covers} className="table" aria-label={say.toSayAbout}>
        {Array.from({ length: places.length }, (_, at) => {
          const playedGame = page[at];
          const game = places[at];
          return game ? (
            <li key={game.id} className="brick" data-game={game.id} data-size={1} style={coverArt(game.coverImageId)}>
              <button type="button" className="tile" onClick={() => {
                if (playedGame) see([playedGame]);
                sayWord({ id: game.id, name: game.name }, question);
              }} aria-label={`${SAYS[question].text}: ${game.name}${playedGame ? ", " + hours(playedGame.minutes) : ""}`}>
                <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 31vw, 180px" first />
                {playedGame && <span className="hours">{hours(playedGame.minutes)}</span>}
                <CoverName name={game.name} />
              </button>
              <Corners game={{ id: game.id, name: game.name }} />
            </li>
          ) : (
            <li key={`seat ${at}`} className="seat" aria-hidden="true" />
          );
        })}
        {label && <li className="other-end">{others}</li>}
      </ul>
      <Failed answer={answer}>{say.nextGames}</Failed>
      <Shelf counted={counted} waiting={answer.data?.deal?.waiting} loved={loved} covers={coversSeen} most={seats.shelf} opened={opened} onTurn={() => setOpened(opened ? null : loved)}>
        <FindGame onPick={name} />
      </Shelf>
      <Ideas list={dealt} row={row} seats={seats.row} loved={counted} confirmed={!!next} onFree={deal} onward={onward} onDone={onDone} />
    </div>
  );
}
