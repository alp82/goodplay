import { type RefObject, useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { type Side, withSide } from "../../core/catalog/query.ts";
import { addressOf } from "../components/arriving.ts";
import { Name } from "../components/name";
import { Score } from "../components/score";
import { useSide } from "../components/side";
import { isByFeel } from "../feel/path.ts";
import { staysOnGround } from "../planet/can-fly";
import { useComesBack } from "../planet/comes-back.ts";
import { isCovered, pushDown, stopGlide, uncover } from "../planet/glide.ts";
import { hearLoss } from "../planet/lost.ts";
import { markOpened } from "../wall/opening.ts";
import type { Told } from "./book.ts";
import { WHEELS } from "./groups.ts";
import { INK_FILES } from "./ink-files.ts";
import { type Ground, newestGround } from "./newest.ts";
import type { Hit } from "./play.ts";
import WORKER_FILE from "./paint/unpack.worker.ts?worker&url";
import { keepSpot, readSpot, type Spot } from "./spot.ts";
import type { Offer, Opened, WordPlanet } from "./start.ts";
import "../planet.css";

const bringStart = () => import("./start.ts");
// They are on their way before the page answers to anybody, because that takes a slow phone seconds. Whoever has no planet doesn't need them.
if (typeof document !== "undefined" && "WebGL2RenderingContext" in window) for (const comes of [bringStart(), fetch(WORKER_FILE)]) void comes.catch(() => {});

interface Props {
  /** The one that the page came with. After a rebuild the stage takes the newest by itself. */
  ground: Ground;
  /** The place on the planet that the address names, and the words or the group there. */
  path: string;
  at: string[];
  group: string | null;
  /** Whether the planet itself has led to that address, and so is there already. */
  wasLed: (path: string) => boolean;
  /** The words of the sentence. */
  words: string[];
  /** Somebody reads what was found, and the planet waits behind it. */
  isStill: boolean;
  line: RefObject<HTMLElement | null>;
  list: RefObject<HTMLElement | null>;
  onOpen: (words: Opened[]) => void;
  /** What could become the sentence. */
  onOffer: (words: Offer[]) => void;
  /** On a phone: which level one is on. */
  onLevel: (level: number) => void;
  /** For whoever leads the planet from outside. */
  handle: RefObject<WordPlanet | null>;
  /** There is no planet after all, or there is one again. */
  onFlat: (isFlat: boolean) => void;
}

/** Milliseconds that a cover is looked at before the planet moves on around it. */
const RESTS = 380;
/** Milliseconds until the server is asked again for a newer planet, if it had none, or if the next one is old as well. */
const ASKS_AGAIN = 60_000;
/** Pixels between the planet and the line on its lower edge. */
const ABOVE_LINE = 10;

/** What the line and the list need of the stage, wherever the page stands. A sentence of two rows moves nothing. */
function bottomOf(stage: HTMLElement, line: HTMLElement, list: HTMLElement): number {
  const apart = parseFloat(getComputedStyle(line).marginBottom);
  const top = list.getBoundingClientRect().top + scrollY - apart - parseFloat(getComputedStyle(line).minHeight);
  return Math.max(0, stage.clientHeight - top + ABOVE_LINE);
}

/** The cover that flies between a game's page and the planet, because the browser only moves elements. */
function hang(ghost: HTMLImageElement, { image, left, top, width, turn }: NonNullable<Spot["opened"]>): void {
  Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, rotate: `${turn}rad`, visibility: "visible", opacity: "1" });
  ghost.src = image;
}
function letGo(ghost: HTMLImageElement): void {
  if (ghost.style.visibility !== "visible") return;
  void ghost.animate({ opacity: [1, 0] }, { duration: 220, fill: "forwards" }).finished.then(() => {
    ghost.style.visibility = "hidden";
    for (const animation of ghost.getAnimations()) animation.cancel();
  }, () => {});
}

/** All words on a planet, alike ones together, each with the games that are about it. It fills the screen behind the line and the list. */
export function WordStage({ ground: first, path, at, group, wasLed, words, isStill, line, list, onOpen, onOffer, onLevel, handle, onFlat }: Props) {
  const [ground, takesNewest] = useGround(first);
  // The programs that draw it come first, and would ask for these only then. What the page itself needs goes before them.
  for (const file of [ground.file, ...INK_FILES]) preload(file, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" });
  const stage = useRef<HTMLDivElement>(null);
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const plate = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLImageElement>(null);
  const eye = useRef<HTMLButtonElement>(null);
  const [planet, setPlanet] = useState<WordPlanet | null>(null);
  const [shown, setShown] = useState<Told | null>(null);
  const [told, setTold] = useState("");
  /** Counts up when a window becomes so narrow or so wide that it needs another planet, and when the graphics card is back. */
  const [turned, setTurned] = useState(0);
  const hadOne = useRef(false);
  const { pathname, search: behind } = useLocation();
  const search = pathname + behind;
  const navigate = useNavigate();
  const side = useSide();
  const cameBack = useComesBack();

  const open = useEffectEvent((from: WordPlanet, game: Told, { x, y, w, turn = 0 }: Hit) => {
    const hanging = game.coverImageId ? { image: addressOf(game.coverImageId, "cover_big"), left: x - w / 2, top: y - w / 1.5, width: w, turn } : undefined;
    keepSpot({ search, place: from.place, opened: hanging });
    markOpened(ghost.current!, "words", game.id);
    if (hanging) hang(ghost.current!, hanging);
    void navigate(withSide(gamePath(game), side), { viewTransition: true });
  });
  const beginning = useEffectEvent(() => {
    // Another planet in the same place goes on where the one before was.
    const spot = cameBack || hadOne.current ? readSpot() : null;
    return { ...ground, ...standAt(spot, { search, at, group, staysOpen: isStill || (hadOne.current && spot?.search === search) }) };
  });
  const keep = useEffectEvent((from: WordPlanet) => keepSpot({ search, place: from.place }));
  const hears = useEffectEvent((now: Opened[]) => onOpen(now));
  const offers = useEffectEvent((now: Offer[]) => onOffer(now));
  const hearsLevel = useEffectEvent((level: number) => onLevel(level));
  const flat = useEffectEvent((isFlat: boolean) => onFlat(isFlat));
  const changes = useEffectEvent(() => takesNewest());

  const comesBack = useEffectEvent(() => cameBack);
  // Before the first picture of this page, so that the cover from the page before finds its place.
  useLayoutEffect(() => {
    const spot = comesBack() ? readSpot() : null;
    if (spot?.opened && spot.search === location.pathname + location.search) hang(ghost.current!, spot.opened);
  }, []);

  useEffect(() => {
    if (!canvas) return;
    let isHere = true;
    let own: WordPlanet | null = null;
    const element = stage.current!;
    const measure = () => bottomOf(element, line.current!, list.current!);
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
      onSteer: () => uncover(list.current!), isCovered, onSpread: pushDown,
      onOther: () => isHere && changes(),
    };
    const goes = () => own && keep(own);
    const ends = () => {
      stopGlide();
      watch.disconnect();
      removeEventListener("pagehide", goes);
      handle.current = null;
      if (!own) return;
      // Whoever opened a game has said already where they were.
      if (isByFeel(location.pathname) || !readSpot()?.opened) keep(own);
      // What is open isn't taken back, or the address would lead out of the word before the next planet opens it.
      offers([]);
      own.leave();
      own = null;
    };
    const stops = hearLoss(canvas, {
      ends,
      again() {
        flat(false);
        setTurned((times) => times + 1);
      },
      gone() {
        setPlanet(null);
        flat(true);
      },
    });
    void bringStart()
      .then(({ startWords }) => startWords({ element, canvas, plate: plate.current!, button: eye.current!, bottom: measure(), effects: () => import("./effects/effects.ts"), ...beginning() }, page))
      .then((started) => {
        if (!isHere) return started.leave();
        own = handle.current = started;
        hadOne.current = true;
        watch.observe(element);
        setPlanet(started);
        setTimeout(() => ghost.current && letGo(ghost.current), RESTS);
        addEventListener("pagehide", goes);
      })
      // Without a planet the list is the page.
      .catch(() => {
        if (!isHere) return;
        staysOnGround();
        flat(true);
      });
    return () => {
      isHere = false;
      // We give it back ourselves, and that is no loss.
      stops();
      ends();
    };
  }, [canvas, line, list, handle]);

  useAlong(planet, { path, at, group, wasLed, words, isStill });
  useRest(planet, list);
  useKeys(stage);
  return (
    // Whoever is on it turns the planet with the arrows, as an application does. The rule knows no role for that.
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
    <div className="planet word-planet" ref={stage} tabIndex={0} role="application" aria-label="All words">
      {/* A painter keeps its canvas for good, so another planet needs another one. */}
      <canvas key={`${turned} ${ground.map}`} ref={setCanvas} aria-hidden="true" />
      <img className="planet-ghost" ref={ghost} alt="" onError={({ currentTarget }) => (currentTarget.style.visibility = "hidden")} />
      <div className="word-plate" ref={plate} data-on={shown ? "" : undefined}>
        {shown && <LookedAt game={shown} side={side} />}
      </div>
      {/* The planet says when it is there, where, and what it says. */}
      <button type="button" className="spoiler-eye" aria-label="Show spoilers" ref={eye} hidden />
      <output className="visually-hidden">{told}</output>
    </div>
  );
}

/** Where a planet begins: where somebody was, or at what the address names. `staysOpen`: a word that is open there stays so, also when the address doesn't name it yet. */
function standAt(spot: Spot | null, { search, at, group, staysOpen }: { search: string; at: string[]; group: string | null; staysOpen: boolean }) {
  const isSame = spot?.search === search;
  const place = spot && (isSame || (at.length === 0 && group === null)) ? spot.place : null;
  if (place && at.length === 0 && !staysOpen) {
    place.z = Math.min(place.z, WHEELS);
    place.sky.open = [];
  }
  return { place, at: isSame ? [] : at, group: isSame ? null : group };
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
    </div>
  );
}

/** The planet goes to where the address leads, unless it has led there itself, and lights the words of the sentence. */
function useAlong(planet: WordPlanet | null, { path, at, group, wasLed, words, isStill }: Pick<Props, "path" | "at" | "group" | "wasLed" | "words" | "isStill">): void {
  const last = useRef(path);
  const goes = useEffectEvent(() => {
    if (wasLed(path) || !planet) return;
    if (at.length > 0) planet.show(at);
    else if (group) planet.showGroup(group);
    else if (!isStill) planet.goOut();
  });
  useEffect(() => {
    if (last.current === path) return;
    last.current = path;
    goes();
  }, [path]);
  const lit = words.join(" ");
  useEffect(() => planet?.light(lit.split(" ")), [planet, lit]);
}

/** Below a list that has all of the window nobody sees the planet. */
function useRest(planet: WordPlanet | null, list: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = list.current;
    if (!planet || !element) return;
    const seen = () => planet.rest(isCovered() && element.getBoundingClientRect().top <= parseFloat(getComputedStyle(element).scrollMarginTop) + 1);
    seen();
    addEventListener("scroll", seen, { passive: true });
    return () => removeEventListener("scroll", seen);
  }, [planet, list]);
}

const KEYS = new Set(["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", "Escape", " "]);

/** Whoever hasn't gone anywhere with the keyboard yet has the planet in front of them. */
function useKeys(stage: RefObject<HTMLElement | null>): void {
  const press = useCallback((event: KeyboardEvent) => {
    if (event.target !== document.body || !KEYS.has(event.key) || isCovered() || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { key, code } = event;
    stage.current!.focus({ preventScroll: true });
    if (!stage.current!.dispatchEvent(new KeyboardEvent("keydown", { key, code, bubbles: true, cancelable: true }))) event.preventDefault();
  }, [stage]);
  useEffect(() => {
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, [press]);
}
