import { type MouseEvent, type ReactNode, type Ref, type RefObject, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { ENOUGH_LOVED, type Verdict, VERDICTS } from "../../../core/taste/verdicts.ts";
import type { Portrait } from "../../taste/answers.server.ts";
import { useAnswer } from "../../taste/ask.ts";
import { sayOf, undo, useIsHere, useTaste } from "../../taste/store.ts";
import { dealAnew, EMPTY_TABLE, isSame, settle, type Table, tableOf } from "../../taste/table.ts";
import { SAYS, togetherText } from "../../taste/words.ts";
import { moveByKey } from "../../wall/navigate.ts";
import { isLong } from "../../wall/caption.ts";
import { Cover, coverAddress, coverArt } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { Pixels } from "../pixels";
import { FindGame } from "./find";
import { type Sayable, SayCorner } from "./say";

/** The question that a tap on a cover answers. */
const QUESTIONS: Record<Verdict, string> = {
  loved: "What have you loved?",
  fine: "What was just fine?",
  no: "What wasn’t for you?",
  want: "What do you want to play?",
};

/** So many covers fit on the first screen: 8 by 2, 4 by 3 and 3 by 3. The styles have the same steps. */
const SEATS = { wide: 16, middle: 12, narrow: 9 } as const;
const [WIDE, MIDDLE] = ["(min-width: 1100px)", "(min-width: 761px)"];
const seatsNow = () => (matchMedia(WIDE).matches ? SEATS.wide : matchMedia(MIDDLE).matches ? SEATS.middle : SEATS.narrow);
const followSeats = (listener: () => void) => {
  const media = [WIDE, MIDDLE].map((query) => matchMedia(query));
  for (const one of media) one.addEventListener("change", listener);
  return () => media.forEach((one) => one.removeEventListener("change", listener));
};
/** So many more are asked for than lie on the table, so that the next one is always there at once. */
const IN_THE_DECK = 8;
export const FIRST_GAMES = SEATS.wide + IN_THE_DECK;

/** The table as somebody left it, for when they come back from a game's page. */
let left: Table | null = null;
export const clearTable = () => void (left = null);
/** The covers of the games that somebody has loved, as far as this page has seen them. */
const coversSeen = new Map<number, string | null>();

interface StartProps {
  /** The games to begin with, which are the same for everybody. */
  first: GameCard[];
  onDone: () => void;
  children?: ReactNode;
}

/**
 * The start: covers on a table, and somebody picks those they have loved.
 * Each answer brings the game that tells the most next, and what Goodplay has
 * understood so far stands at the lower edge.
 */
export function Start({ first, onDone, children }: StartProps) {
  const isHere = useIsHere();
  const { form, verdicts, canUndo } = useTaste();
  const seats = useSyncExternalStore(followSeats, seatsNow, () => SEATS.wide);
  const known = useMemo(() => new Set(verdicts.keys()), [verdicts]);
  // Whoever has said something already gets a table of their own, and not the first one.
  const [table, setTable] = useState(() => left ?? (form.games.length > 0 ? EMPTY_TABLE : tableOf(first, SEATS.wide)));
  const [question, setQuestion] = useState<Verdict>("loved");
  const list = useRef<HTMLUListElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  /** Where the keyboard was when its game left the table. */
  const goesOn = useRef<number | null>(null);

  const onTable = table.places.flatMap((game) => (game ? [game.id] : []));
  const asks = isHere && (form.games.length > 0 || table.passed.length > 0);
  const answer = useAnswer("ask", asks ? form : null, { table: onTable, passed: table.passed.slice(-400), count: seats === SEATS.narrow ? SEATS.narrow + IN_THE_DECK : 24 });
  const next = asks && !answer.waiting ? answer.data?.games : undefined;
  const portrait = asks ? answer.data?.portrait : null;

  const settled = isHere ? settle(next ? { ...table, deck: next } : table, known, seats) : table;
  if (!isSame(table, settled)) setTable(settled);
  useEffect(() => void (left = table), [table]);
  useEffect(() => {
    const at = goesOn.current;
    // While the next game is on its way there is nothing to stand on.
    if (at === null || !table.places[at] || document.activeElement !== document.body) return;
    goesOn.current = null;
    list.current!.children[at]!.querySelector<HTMLElement>(".tile")!.focus({ preventScroll: true });
  }, [table]);
  useEffect(() => {
    const listen = (event: KeyboardEvent) => {
      const at = [...list.current!.children].findIndex((place) => place.contains(document.activeElement));
      if (at >= 0) goesOn.current = at;
      moveByKey(event, list.current!);
    };
    const around = list.current!;
    around.addEventListener("keydown", listen);
    return () => around.removeEventListener("keydown", listen);
  }, []);

  const flyOff = useFlight(list, dock);
  // However somebody says it, with a tap, the buttons on the cover or a key, the cover leaves the same way.
  useEffect(() => {
    flyOff(table, verdicts);
  }, [table, verdicts, flyOff]);

  for (const game of table.places) if (game) coversSeen.set(game.id, game.coverImageId);
  const pick = (game: GameCard) => (event: MouseEvent) => {
    if (event.detail !== 0) goesOn.current = null;
    sayOf(game, question);
  };
  /** Whoever names a game that already has this word wants it to stay so. */
  const name = (game: Sayable) => {
    coversSeen.set(game.id, game.coverImageId ?? null);
    if (verdicts.get(game.id) !== question) sayOf(game, question);
  };
  const others = () => {
    goesOn.current = null;
    setTable((before) => dealAnew(before, known));
  };

  const loved = form.games.filter(({ verdict }) => verdict === "loved");
  return (
    <div className="taste-start">
      <header className="start-head">
        <h1 className="headline" key={question}>
          {QUESTIONS[question]}
        </h1>
        <p>Take the games you know. Each one tells Goodplay what to ask next.</p>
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
        <FindGame onPick={name} hint={question === "want" ? "Or name a game" : "Or name one yourself"} />
        <button type="button" className="pill others" onClick={others} data-stop="">
          <Icon name="again" />
          <span>Other games</span>
        </button>
      </div>
      <ul ref={list} className="table" aria-label="Games to say something about" data-stamp={question}>
        {Array.from({ length: seats }, (_, at) => {
          const game = table.places[at];
          return game ? (
            <li key={game.id} className="brick" data-game={game.id} data-size={1} style={coverArt(game.coverImageId)}>
              <button type="button" className="tile" onClick={pick(game)} aria-label={`${SAYS[question].text}: ${game.name}`}>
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
      {children}
      <Dock ref={dock} loved={loved.map(({ id }) => id)} no={form.games.some(({ verdict }) => verdict === "no")} portrait={portrait ?? null} canUndo={canUndo} onNo={() => setQuestion("no")} onDone={onDone} />
    </div>
  );
}

interface DockProps {
  ref: Ref<HTMLDivElement>;
  loved: number[];
  /** They have already said that something wasn't for them. */
  no: boolean;
  portrait: Portrait | null;
  canUndo: boolean;
  onNo: () => void;
  onDone: () => void;
}

/** So many covers of loved games lie on the dock. */
const ON_THE_DOCK = 5;
const COUNTS = ["No", "One", "Two", "Three", "Four", "Five"];

/** What it has understood so far, always in sight and right where the thumb is. */
function Dock({ ref, loved, no, portrait, canUndo, onNo, onDone }: DockProps) {
  const missing = ENOUGH_LOVED - loved.length;
  for (const { id, coverImageId } of [...(portrait?.kinds.flatMap(({ games }) => games) ?? []), ...(portrait?.alone ?? [])]) coversSeen.set(id, coverImageId);
  const says = portrait ? togetherText(portrait) : null;
  return (
    <div className="dock" ref={ref} data-ready={missing <= 0 || undefined}>
      <span className="dock-covers" data-count={loved.length} aria-hidden="true">
        {Array.from({ length: Math.max(ENOUGH_LOVED, Math.min(ON_THE_DOCK, loved.length)) }, (_, at) => {
          const id = loved.slice(-ON_THE_DOCK)[at];
          const cover = id === undefined ? null : coversSeen.get(id);
          return <span key={id ?? `free ${at}`}>{cover && <img src={coverAddress(cover)} alt="" />}</span>;
        })}
        {loved.length > 0 && <Pixels key={loved.length} effect="love" />}
      </span>
      <output className="dock-says">
        {missing > 0 ? (
          <span key={missing}>
            <b>{loved.length === 0 ? `${COUNTS[ENOUGH_LOVED]} games you loved` : `${COUNTS[missing]} more`}</b> and your wall begins.
          </span>
        ) : (
          <span key={says ?? "more"}>
            {says ? (
              <>
                You seem to go for <b>{says}</b>.
              </>
            ) : (
              <b>That is enough to begin.</b>
            )}{" "}
            {!no && loved.length > ENOUGH_LOVED && (
              <button type="button" className="link" onClick={onNo}>
                What wasn’t for you?
              </button>
            )}
          </span>
        )}
      </output>
      {canUndo && (
        <button type="button" className="dock-undo" onClick={undo} aria-label="Undo" data-stop="">
          <Icon name="undo" />
        </button>
      )}
      <button type="button" className="button dock-go" disabled={missing > 0} onClick={onDone} data-stop="">
        Show my games
      </button>
    </div>
  );
}

const [FLIES, FALLS] = [440, 260];

/**
 * Covers leave the table in the way that fits what was said: one that somebody
 * loved or wants flies to the others at the lower edge, all others drop.
 */
function useFlight(list: RefObject<HTMLUListElement | null>, dock: RefObject<HTMLDivElement | null>) {
  const seen = useRef(new Map<string, DOMRect>());
  /** The games that have left already. */
  const flown = useRef<Set<number> | null>(null);
  useEffect(() => {
    // Where each cover lies is noted right before anything can change it.
    const note = () => {
      seen.current = new Map([...(list.current?.querySelectorAll<HTMLElement>(".brick") ?? [])].map((brick) => [brick.dataset.game!, brick.querySelector(".cover")!.getBoundingClientRect()]));
    };
    addEventListener("pointerdown", note, true);
    addEventListener("keydown", note, true);
    return () => {
      removeEventListener("pointerdown", note, true);
      removeEventListener("keydown", note, true);
    };
  }, [list]);

  return useCallback(
    (table: Table, verdicts: ReadonlyMap<number, Verdict>) => {
      const before = flown.current;
      flown.current = new Set(table.taken.map(({ game }) => game.id));
      if (!before || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      for (const { game } of table.taken) {
        const verdict = verdicts.get(game.id);
        const from = seen.current.get(String(game.id));
        if (!verdict || before.has(game.id) || !from || !game.coverImageId) continue;
        fly(coverAddress(game.coverImageId), from, verdict, dock.current?.querySelector(".dock-covers")?.getBoundingClientRect());
      }
    },
    [dock],
  );
}

function fly(picture: string, from: DOMRect, verdict: Verdict, to: DOMRect | undefined) {
  const cover = document.createElement("div");
  cover.className = "flying";
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, backgroundImage: `url(${picture})` });
  document.body.append(cover);
  const kept = verdict === "loved" && to;
  const way = kept
    ? [{ transform: "none" }, { transform: `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + to.height / 2 - from.top - from.height / 2}px) scale(${to.height / from.height}) rotate(-4deg)`, opacity: 0.9 }]
    : verdict === "want"
      ? [{ transform: "none" }, { transform: "translateY(-26px) scale(0.96)", opacity: 0 }]
      : [{ transform: "none" }, { transform: `translateY(56px) rotate(${verdict === "no" ? 9 : 0}deg) scale(0.94)`, opacity: 0 }];
  const done = () => cover.remove();
  cover.animate(way, { duration: kept ? FLIES : FALLS, easing: kept ? "cubic-bezier(0.77, 0, 0.175, 1)" : "cubic-bezier(0.23, 1, 0.32, 1)", fill: "forwards" }).finished.then(done, done);
}
