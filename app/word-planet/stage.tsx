import { type RefObject, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { useLocation } from "react-router";
import type { Side } from "../../core/catalog/query.ts";
import { useOpens } from "../back/game-link";
import { useIsAsleep } from "../back/pages";
import { words as inWords } from "../computer/hint.ts";
import { computerNow, useComputer } from "../computer/store.ts";
import { addressOf } from "../components/arriving.ts";
import { Name } from "../components/name";
import { Score } from "../components/score";
import { useSide } from "../components/side";
import { isByFeel } from "../feel/path.ts";
import { staysOnGround } from "../planet/can-fly";
import { useComesBack } from "../planet/comes-back.ts";
import { bring } from "../planet/bring.ts";
import { hang, letGo } from "../planet/ghost.ts";
import { hearLoss } from "../planet/lost.ts";
import { useSleep } from "../planet/use-sleep.ts";
import { takesOpened } from "../wall/opening.ts";
import type { Told } from "./book.ts";
import { INK_FILES, WORKER_FILE } from "./files.ts";
import { type Ground, newestGround } from "./newest.ts";
import { ABOVE_LINE, type Hit } from "./play.ts";
import { CornersRoom } from "../corners/room";
import { keepSpot, readSpot } from "./spot.ts";
import type { Offer, Opened, standAt as StandAt, WordPlanet } from "./start.ts";
import "../planet.css";
import * as say from "../texts/planet.ts";
import { allWords } from "../texts/feel.ts";
import { showSpoilers } from "../texts/spoilers.ts";
import { withoutRoot } from "../../core/language.ts";

const bringStart = () => import("./start.ts");
// They are on their way before the page answers to anybody, because that takes a slow phone seconds. Whoever has no planet doesn't need them.
if (typeof document !== "undefined" && "WebGL2RenderingContext" in window && document.querySelector(".word-planet")) for (const comes of [bringStart(), bring(WORKER_FILE)]) void comes.catch(() => {});

interface Props {
  /** The one that the page came with. After a rebuild the stage takes the newest by itself. */
  ground: Ground;
  /** The place on the planet that the address names, and the words or the group there. */
  path: string;
  at: string[];
  group: string | null;
  /** Whether the planet itself has led to that address, and so is there already. */
  wasLed: (path: string) => boolean;
  /** Counts how often somebody came back to it before the page had shown where the planet led. */
  returns: number;
  /** The words of the sentence. */
  words: string[];
  /** What the line says, as an address does. Only games that fit it stand there. */
  filter: string;
  line: RefObject<HTMLElement | null>;
  onOpen: (words: Opened[]) => void;
  /** What could become the sentence. */
  onOffer: (words: Offer[]) => void;
  /** On a phone: which level one is on. */
  onLevel: (level: number) => void;
  /** For whoever leads the planet from outside. */
  handle: RefObject<WordPlanet | null>;
}

/** Milliseconds that a cover is looked at before the planet moves on around it. */
const RESTS = 380;
/** Milliseconds until the server is asked again for a newer planet, if it had none, or if the next one is old as well. */
const ASKS_AGAIN = 60_000;
/** What the line needs of the stage. A sentence of two rows moves nothing, and covers more. */
function belowOf({ clientHeight }: HTMLElement, line: HTMLElement): { bottom: number; line: number } {
  const { top, bottom } = line.getBoundingClientRect();
  return { bottom: Math.max(0, clientHeight - bottom + parseFloat(getComputedStyle(line).minHeight) + ABOVE_LINE), line: clientHeight - top };
}

/** All words on a planet, alike ones together, each with the games that are about it. It fills the window behind the line. */
export function WordStage({ ground: first, path, at, group, wasLed, returns, words, filter, line, onOpen, onOffer, onLevel, handle }: Props) {
  const [ground, takesNewest] = useGround(first);
  // The programs that draw it come first, and would ask for these only then. What the page itself needs goes before them.
  for (const file of [ground.file, ...INK_FILES]) preload(file, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" });
  const stage = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const plate = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLImageElement>(null);
  const eye = useRef<HTMLButtonElement>(null);
  const left = useRef<HTMLButtonElement>(null);
  const right = useRef<HTMLButtonElement>(null);
  const [planet, setPlanet] = useState<WordPlanet | null>(null);
  const [shown, setShown] = useState<Told | null>(null);
  const [told, setTold] = useState("");
  /** Counts up when a window becomes so narrow or so wide that it needs another planet, and when the graphics card is back. */
  const [turned, setTurned] = useState(0);
  const hadOne = useRef(false);
  const { here, begins } = useAlong(planet, { path, at, group, wasLed, returns, words, filter });
  const { pathname, search: behind } = useLocation();
  const search = pathname + behind;
  const opens = useOpens();
  const side = useSide();
  const cameBack = useComesBack();
  const pc = useComputer();

  const open = useEffectEvent((from: WordPlanet, game: Told, hit: Hit) => {
    const { x, y, w, turn = 0 } = hit;
    const hanging = game.coverImageId ? { image: addressOf(game.coverImageId, "cover_big"), left: x - w / 2, top: y - w / 1.5, width: w, turn } : undefined;
    keepSpot({ search, place: from.place, opened: hanging });
    takesOpened("words", game.id);
    if (hanging) hang(ghost.current!, hanging);
    opens(game, { list: "words", name: from.called, beside: from.beside(hit) });
  });
  const beginning = useEffectEvent((standAt: typeof StandAt, computer: typeof pc) => {
    // Another planet in the same place goes on where the one before was.
    const spot = cameBack || hadOne.current ? readSpot() : null;
    const stand = { ...ground, wanted: { filter, pc: computer }, ...standAt(spot, { search, at, group, staysOpen: hadOne.current && spot?.search === search }) };
    return { stand, here };
  });
  const keep = useEffectEvent((from: WordPlanet) => keepSpot({ search, place: from.place }));
  const hears = useEffectEvent((now: Opened[]) => onOpen(now));
  const offers = useEffectEvent((now: Offer[]) => onOffer(now));
  const hearsLevel = useEffectEvent((level: number) => onLevel(level));
  const changes = useEffectEvent(() => takesNewest());

  const comesBack = useEffectEvent(() => cameBack);
  // Before the first picture of this page, so that the cover from the page before finds its place.
  useLayoutEffect(() => {
    const spot = comesBack() ? readSpot() : null;
    if (spot?.opened && spot.search === withoutRoot(location.pathname) + location.search) hang(ghost.current!, spot.opened);
  }, []);

  useEffect(() => {
    if (!canvas) return;
    let isHere = true;
    let own: WordPlanet | null = null;
    const element = stage.current!;
    const measure = () => belowOf(element, line.current!);
    const watch = new ResizeObserver(() => {
      // The browser may tell a size when the page is gone already, and its planet hasn't heard of that yet.
      if (!stage.current) return;
      if (own && !own.fits(element.clientWidth)) return setTurned((times) => times + 1);
      own?.resize(measure());
    });
    const page = {
      onShow: setShown, onTell: setTold, onOpen: hears, onOffer: offers, onLevel: hearsLevel,
      onGame: (game: Told, hit: Hit) => own && open(own, game, hit),
      onCursor: (cursor: string) => void (element.style.cursor = cursor),
      onOther: () => isHere && changes(),
    };
    const goes = () => own && keep(own);
    const ends = () => {
      watch.disconnect();
      removeEventListener("pagehide", goes);
      handle.current = null;
      if (!own) return;
      // Whoever opened a game has said already where they were.
      if (isByFeel(withoutRoot(location.pathname)) || !readSpot()?.opened) keep(own);
      // What is open isn't taken back, or the address would lead out of the word before the next planet opens it.
      offers([]);
      own.leave();
      own = null;
    };
    const stops = hearLoss(canvas, {
      ends,
      again: () => setTurned((times) => times + 1),
      gone: () => setPlanet(null),
    });
    void Promise.all([bringStart(), computerNow()])
      .then(async ([{ startWords, standAt }, computer]) => {
        const { stand, here: began } = beginning(standAt, computer);
        const started = await startWords({ element, canvas, plate: plate.current!, button: eye.current!, arrows: [left.current!, right.current!], ...measure(), effects: () => import("./effects/effects.ts"), ...stand }, page);
        if (!isHere) return started.leave();
        // Whoever has gone elsewhere meanwhile is there, and it follows as soon as the page knows it.
        begins(began);
        own = handle.current = started;
        hadOne.current = true;
        for (const one of [element, line.current!]) watch.observe(one);
        setPlanet(started);
        setTimeout(() => ghost.current && void letGo(ghost.current), RESTS);
        addEventListener("pagehide", goes);
      })
      // Without a planet the page is a list.
      .catch(() => isHere && staysOnGround());
    return () => {
      isHere = false;
      // We give it back ourselves, and that is no loss.
      stops();
      ends();
    };
  }, [canvas, line, handle, begins]);

  useSleep(planet?.sleep, ghost);
  useKeys(stage);
  return (
    // Whoever is on it turns the planet with the arrows, as an application does. The rule knows no role for that.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="planet word-planet" ref={stage} tabIndex={0} role="application" aria-label={allWords}>
      {/* A painter keeps its canvas for good, so another planet needs another one. */}
      <canvas key={`${turned} ${ground.map}`} ref={setCanvas} aria-hidden="true" />
      <img className="planet-ghost" ref={ghost} alt="" onError={({ currentTarget }) => (currentTarget.style.visibility = "hidden")} />
      <CornersRoom />
      <div className="word-plate" aria-live="polite" aria-atomic="true" ref={plate} data-on={shown ? "" : undefined}>
        {shown && <LookedAt key={shown.id} game={shown} side={side} />}
      </div>
      {/* The planet says when it is there, where, and what it says. */}
      <button type="button" className="spoiler-eye" aria-label={showSpoilers} ref={eye} hidden />
      <button type="button" className="wall-arrow" aria-label={say.toLeft} ref={left} hidden />
      <button type="button" className="wall-arrow" aria-label={say.toRight} ref={right} hidden />
      <output className="visually-hidden">{told}</output>
    </div>
  );
}

/** The planet that the page came with, and later the newest one, for whoever hears that the server has another. */
function useGround(first: Ground): [Ground, takesNewest: () => void] {
  const [ground, setGround] = useState(first);
  const askedAt = useRef(-Infinity);
  return [ground, () => {
    if (performance.now() - askedAt.current < ASKS_AGAIN) return;
    askedAt.current = performance.now();
    newestGround().then((newest) => newest && newest.map !== ground.map && setGround(newest), () => (askedAt.current = -Infinity));
  }];
}

/** The game whose cover one looks at. */
function LookedAt({ game, side }: { game: Told; side: Side }) {
  return (
    <div>
      <strong><Name>{game.name}</Name></strong>
      <span>
        {game.releaseYear} <Score game={game} side={side} />
      </span>
      {game.hint && <small>{inWords(game.hint)}</small>}
    </div>
  );
}

/** The planet goes to where the address leads, unless it has led there itself, and lights the words of the sentence. */
function useAlong(planet: WordPlanet | null, { path, at, group, wasLed, returns, words, filter }: Pick<Props, "path" | "at" | "group" | "wasLed" | "returns" | "words" | "filter">): { here: string; begins: (at: string) => void } {
  /** Where somebody is, and the last such place that the planet has heard of. */
  const here = `${returns} ${path}`;
  const heard = useRef(here);
  const goes = useEffectEvent(() => {
    if (wasLed(path) || !planet) return;
    if (at.length > 0) planet.show(at);
    else if (group) planet.showGroup(group);
    else planet.goOut();
  });
  // At once with the new page. Later, what the planet said about the place before could still count in between.
  useLayoutEffect(() => {
    if (!planet || heard.current === here) return;
    heard.current = here;
    goes();
  }, [planet, here]);
  const lit = words.join(" ");
  useEffect(() => planet?.light(lit.split(" ")), [planet, lit]);
  const isAsleep = useIsAsleep();
  const pc = useComputer();
  // Also when somebody comes back from another page, because "Your taste" may mean other games since then.
  useEffect(() => {
    if (!isAsleep) void planet?.only({ filter, pc });
  }, [planet, filter, pc, isAsleep]);
  return { here, begins: useCallback((there: string) => void (heard.current = there), []) };
}

const KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Escape", " "]);

/** Whoever hasn't gone anywhere with the keyboard yet has the planet in front of them. */
function useKeys(stage: RefObject<HTMLElement | null>): void {
  const isAsleep = useIsAsleep();
  const press = useCallback((event: KeyboardEvent) => {
    if (event.target !== document.body || !KEYS.has(event.key) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { key, code } = event;
    stage.current!.focus({ preventScroll: true });
    if (!stage.current!.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }))) event.preventDefault();
  }, [stage]);
  useEffect(() => {
    if (isAsleep) return;
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [press, isAsleep]);
}
