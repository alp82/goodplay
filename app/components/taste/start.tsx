import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { ENOUGH_LOVED, type TasteForm, type Verdict, VERDICTS } from "../../../core/taste/verdicts.ts";
import { answerKnown, useAnswer } from "../../taste/ask.ts";
import { sayOf, useIsHere, useTaste } from "../../taste/store.ts";
import { leaveTable, leftTable } from "../../taste/left-table.ts";
import { dealAnew, EMPTY_TABLE, isSame, settle, type Table, tableOf } from "../../taste/table.ts";
import { SAYS } from "../../taste/words.ts";
import { isLong } from "../../wall/caption.ts";
import { Cover, coverArt } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { AtOnce } from "./at-once";
import { FindGame } from "./find";
import { useFlight } from "./flight.ts";
import { type Sayable, SayCorner } from "./say";
import { useSeatKeys } from "./seat-keys.ts";
import { useDealt } from "./use-dealt.ts";

/** The question that a tap on a cover answers. */
const QUESTIONS: Record<Verdict, string> = {
  loved: "What have you loved?",
  fine: "What was just fine?",
  no: "What wasn’t for you?",
  want: "What do you want to play?",
};

/** So many covers lie on the table, 8 by 2, 4 by 3 and 3 by 3, and in the row above it. The styles have the same steps. */
const SEATS = { wide: { table: 16, row: 6 }, middle: { table: 12, row: 4 }, narrow: { table: 9, row: 6 } };
const [WIDE, MIDDLE] = ["(min-width: 1100px)", "(min-width: 761px)"];
const seatsNow = () => (matchMedia(WIDE).matches ? SEATS.wide : matchMedia(MIDDLE).matches ? SEATS.middle : SEATS.narrow);
const followSeats = (listener: () => void) => {
  const media = [WIDE, MIDDLE].map((query) => matchMedia(query));
  for (const one of media) one.addEventListener("change", listener);
  return () => media.forEach((one) => one.removeEventListener("change", listener));
};
/** So many more are asked for than lie on the table, so that the next one is always there at once. */
const IN_THE_DECK = 8;
export const FIRST_GAMES = SEATS.wide.table + IN_THE_DECK;
/** So many games for somebody are asked for. Whoever answers a few of them quickly still finds the next one there. */
const DEALT = 16;

/** The covers of the games that somebody has said something about, as far as this page has seen them. */
const coversSeen = new Map<number, string | null>();
const see = (games: Pick<GameCard, "id" | "coverImageId">[]) => games.forEach(({ id, coverImageId }) => coversSeen.set(id, coverImageId));

/** Whoever comes from their own wall finds its first games dealt already. */
function firstRow(form: TasteForm, seats: number): Table {
  const wall = answerKnown("games", form, { search: "", kind: null });
  if (!wall) return EMPTY_TABLE;
  see([...wall.portrait.kinds.flatMap(({ games }) => games), ...wall.portrait.alone]);
  return tableOf(wall.games.filter(({ unsure, longShot }) => !unsure && !longShot).slice(0, DEALT), seats);
}
const idsOn = ({ places }: Table) => new Set(places.flatMap((game) => (game ? [game.id] : [])));

interface StartProps {
  /** The games to begin with, which are the same for everybody. */
  first: GameCard[];
  /** What the button says that leads on. */
  onward: string;
  onDone: () => void;
}

/**
 * The start: covers on a table, and somebody picks those they have loved.
 * Each answer brings the game that tells the most next, and from the third
 * loved one on the games that fit them lie above it.
 */
export function Start({ first, onward, onDone }: StartProps) {
  const isHere = useIsHere();
  const { form, verdicts } = useTaste();
  const seats = useSyncExternalStore(followSeats, seatsNow, () => SEATS.wide);
  const known = useMemo(() => new Set(verdicts.keys()), [verdicts]);
  // Whoever has said something already gets a table of their own, and not the first one.
  const [table, setTable] = useState(() => leftTable()?.table ?? (form.games.length > 0 ? EMPTY_TABLE : tableOf(first, SEATS.wide.table)));
  const [row, setRow] = useState(() => leftTable()?.row ?? firstRow(form, seats.row));
  const [question, setQuestion] = useState<Verdict>("loved");
  const start = useRef<HTMLDivElement>(null);
  const covers = useRef<HTMLUListElement>(null);
  const dealt = useRef<HTMLUListElement>(null);

  const loved = form.games.flatMap(({ id, verdict }) => (verdict === "loved" ? [id] : []));
  const isReady = isHere && loved.length >= ENOUGH_LOVED;
  const [onTable, inRow] = [idsOn(table), idsOn(row)];
  const asks = isHere && (form.games.length > 0 || table.passed.length > 0);
  const count = seats === SEATS.narrow ? SEATS.narrow.table + IN_THE_DECK : 24;
  const answer = useAnswer("ask", asks ? form : null, { table: [...onTable], passed: table.passed.slice(-400), count, deal: isReady ? DEALT : 0 });
  const next = asks && !answer.waiting ? answer.data : undefined;

  const settled = isHere ? settle(next ? { ...table, deck: next.games } : table, known, seats.table, inRow) : table;
  if (!isSame(table, settled)) setTable(settled);
  const deal = useDealt([row, setRow], { list: dealt, best: isReady ? next?.deal?.games : undefined, isReady, known, seats: seats.row, onTable });
  useEffect(() => leaveTable({ table, row }), [table, row]);

  useSeatKeys(covers, table);
  useSeatKeys(dealt, row);
  useFlight(start, useMemo(() => [...table.taken, ...row.taken], [table.taken, row.taken]), verdicts);

  see([...table.places, ...row.places].flatMap((game) => game ?? []));
  see(next?.deal?.loved ?? []);
  /** Whoever names a game that already has this word wants it to stay so. */
  const name = (game: Sayable) => {
    coversSeen.set(game.id, game.coverImageId ?? null);
    if (verdicts.get(game.id) !== question) sayOf(game, question);
  };

  return (
    <div className="taste-start" ref={start}>
      <header className="start-head">
        <h1 className="headline" key={question}>
          {QUESTIONS[question]}
        </h1>
      </header>
      <div className="start-tools">
        <fieldset className="stamps" aria-label="What a tap on a cover says" data-stamp={question}>
          {VERDICTS.map((one) => (
            <button key={one} type="button" data-verdict={one} aria-pressed={question === one} onClick={() => setQuestion(one)} data-stop="">
              <Icon name={SAYS[one].icon} />
              {SAYS[one].text}
            </button>
          ))}
        </fieldset>
        <FindGame onPick={name} />
        <button type="button" className="pill others" onClick={() => setTable((before) => dealAnew(before, known, inRow))} data-stop="">
          <Icon name="again" />
          <span>Other games</span>
        </button>
      </div>
      <AtOnce list={dealt} loved={loved} covers={coversSeen} row={row} seats={seats.row} onFree={deal} onward={onward} onDone={onDone} />
      <ul ref={covers} className="table" aria-label="Games to say something about" data-stamp={question}>
        {Array.from({ length: seats.table }, (_, at) => {
          const game = table.places[at];
          return game ? (
            <li key={game.id} className="brick" data-game={game.id} data-size={1} style={coverArt(game.coverImageId)}>
              <button type="button" className="tile" onClick={() => sayOf(game, question)} aria-label={`${SAYS[question].text}: ${game.name}`}>
                <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 31vw, (max-width: 1099px) 24vw, 180px" first />
                <span className="caption">
                  <span className="caption-words">
                    <span className="game-name" data-long={isLong(game.name) || undefined} title={game.name}>
                      <Name>{game.name}</Name>
                    </span>
                  </span>
                </span>
              </button>
              <SayCorner game={game} />
            </li>
          ) : (
            <li key={`seat ${at}`} className="seat" aria-hidden="true" />
          );
        })}
      </ul>
      {answer.failed && (
        <p className="taste-failed" role="alert">
          The next games didn’t arrive. <button type="button" className="link" onClick={answer.again}>Try again</button>
        </p>
      )}
    </div>
  );
}
