import { PlanetHint } from "../computer/lazy";
import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { useLocation } from "react-router";
import type { Side } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { nameAt } from "../back/beside.ts";
import type { Beside } from "../back/from.ts";
import { useOpens } from "../back/game-link";
import { useAnew } from "../components/anew.ts";
import { addressOf } from "../components/arriving.ts";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { Score } from "../components/score";
import { useSide } from "../components/side";
import { takesOpened } from "../wall/opening.ts";
import { useSleep } from "./use-sleep.ts";
import { staysOnGround } from "./can-fly";
import { useComesBack } from "./comes-back.ts";
import { hang } from "./ghost.ts";
import { hearLoss } from "./lost.ts";
import { useMissing, useNewest, useNext } from "./newest.ts";
import { closeUp, middleOf, NARROW, type Room } from "./motion.ts";
import { type Hanging, keepSpot, readSpot } from "./spot.ts";
import type { Listener, Planet } from "./start.ts";
import { CornersRoom } from "../corners/room";
import "../planet.css";
import * as say from "../texts/planet.ts";
import { withoutRoot } from "../../core/language.ts";

/** What the server says about a planet with certain games on it. */
export interface PlanetGround {
  /** The file with the map. */
  file: string;
  /** A bit for each game on the map, set for those that were found. Null when nobody looks for any. */
  found: string | null;
  /** The places of the best matches, the best first. */
  first: number[];
  /** These first ones hang together in front, however many were found. */
  hasFront?: boolean;
  start: { lat: number; lon: number };
}
/** The same for an address. */
export interface PlanetData extends PlanetGround {
  /** Somebody comes from this game's page. `tall` is the height of its cover, as an angle. */
  from: { index: number; image: string | null; tall: number } | null;
}

/** Pixels that the name of a game and its score take on a phone. */
const NAME = 70;

/** Pixels between the planet and the line on its lower edge. */
const ABOVE_LINE = 10;
/** From this part of a phone's window on, what lies at its lower edge leaves too little for a name on the planet. */
const MUCH = 0.37;

/** What of the stage is free above the line. Beside an open panel one sees what its choices would leave. */
function roomAbove(stage: HTMLElement, line: HTMLElement): Room {
  const head = document.querySelector(".site-header")?.clientHeight ?? 0;
  const [width, height] = [stage.clientWidth, stage.clientHeight];
  const bottom = Math.max(0, height - line.getBoundingClientRect().top + ABOVE_LINE);
  const panel = width < NARROW ? null : line.querySelector<HTMLElement>(":popover-open");
  return { top: head, right: panel ? width - panel.offsetLeft : 0, bottom, name: width < NARROW && bottom > height * MUCH ? NAME : 0 };
}

/** Where a cover hangs that is looked at from close up. */
function hangingInMiddle(stage: HTMLElement, room: Room, { image, tall }: { image: string; tall: number }): Hanging {
  const size = { width: stage.clientWidth, height: stage.clientHeight };
  const { pixels } = closeUp(tall, size, room);
  const { aside, down } = middleOf(size.width, size.height, room);
  return { image, left: size.width * (0.5 + aside) - pixels * 0.375, top: size.height * (0.5 + down) - pixels / 2, width: pixels * 0.75 };
}

/** All games on a planet, alike ones together. It fills the window, and `line` lies on its lower edge. `waits`: what was found for somebody's computer is still on its way. */
export function Stage({ data: asked, waits, tried, line }: { data: PlanetData; waits: boolean; tried: PlanetGround | null; line: RefObject<HTMLElement | null> }) {
  // The programs that draw it come first, and would ask for it only then.
  preload(asked.file, { as: "fetch", crossOrigin: "anonymous" });
  const [newest, asks] = useNewest(asked);
  /** What the planet shows. One with another map takes its place only once it is ready. */
  const [data, setData] = useState(newest);
  if (newest !== data && newest.file === data.file) setData(newest);
  const stage = useRef<HTMLDivElement>(null);
  const window = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLImageElement>(null);
  const [planet, setPlanet] = useState<Planet | null>(null);
  const [shown, setShown] = useState<GameCard | null>(null);
  const { search } = useLocation();
  /** Counts up when the browser gives the graphics card back, because everything on it is gone. The next planet goes on where the one before was. */
  const [turned, setTurned] = useState(0);
  const cameBack = useComesBack();
  const opens = useOpens();
  const side = useSide();
  const now = useRef({ search, data, cameBack, asks, opens });
  // It comes before all others that read from it.
  useLayoutEffect(() => void (now.current = { search, data, cameBack, asks, opens }));
  // Whoever points at a choice sees what that would leave.
  const { found, first, hasFront } = tried?.file === data.file ? tried : data;

  const open = useCallback((card: GameCard, hanging: Hanging, beside: Beside[]) => {
    if (!stage.current?.isConnected || !planetNow.current) return;
    const at = now.current;
    keepSpot({ search: at.search, view: { ...planetNow.current.pilot.globe.view }, side: planetNow.current.pilot.side, opened: hanging });
    takesOpened("planet", card.id);
    if (hanging.image) hang(ghost.current!, hanging);
    at.opens(card, { list: "planet", name: at.data.found ? nameAt(stage.current!) : "", beside });
  }, []);
  const planetNow = useRef<Planet | null>(null);
  /** Lets another planet go on for the one that is there. */
  const takesPlace = useRef<(next: Planet) => void>(({ leave }) => leave());
  const listener = useMemo((): Listener => ({ onShow: setShown, onOpen: open, onOther: () => now.current.asks() }), [open]);

  // Before the first picture of this page, so that the cover from the page before finds its place. The line stands there, but `line` has it only later.
  useLayoutEffect(() => {
    const at = now.current;
    const spot = at.cameBack ? readSpot() : null;
    const [box, image] = [stage.current!, at.data.from?.image];
    if (spot?.search === at.search) {
      if (spot.opened?.image) hang(ghost.current!, spot.opened);
      return;
    }
    const edge = box.nextElementSibling;
    if (at.data.from && image && edge instanceof HTMLElement) hang(ghost.current!, hangingInMiddle(box, roomAbove(box, edge), { image: addressOf(image, "cover_big"), tall: at.data.from.tall }));
  }, []);

  useEffect(() => {
    let isHere = true;
    let own: Planet | null = null;
    let stops = () => {};
    const edge = line.current;
    const watch = new ResizeObserver(() => measure());
    // The browser may tell a size when the page is gone already, and its planet hasn't heard of that yet.
    const measure = () => stage.current && own?.pilot.resize(stage.current.clientWidth, stage.current.clientHeight, roomAbove(stage.current, line.current!));
    const keep = () => own && own.pilot.globe.landed === 1 && keepSpot({ search: now.current.search, view: { ...own.pilot.globe.view }, side: own.pilot.side });
    const ends = () => {
      watch.disconnect();
      removeEventListener("pagehide", keep);
      edge?.removeEventListener("toggle", measure, { capture: true });
      if (!own) return;
      // Whoever opened a game has said already where they were.
      if (withoutRoot(location.pathname) === "/games" || !readSpot()?.opened) keep();
      planetNow.current = null;
      own.leave();
      own = null;
    };
    const hears = ({ pilot: { globe: { canvas } } }: Planet) => hearLoss(canvas, { ends, again: () => setTurned((times) => times + 1), gone: () => setPlanet(null) });
    takesPlace.current = (next) => {
      if (!own) return next.leave();
      stops();
      const { canvas } = own.pilot.globe;
      if (document.activeElement === canvas) next.pilot.globe.canvas.focus({ preventScroll: true });
      own.leave();
      canvas.remove();
      planetNow.current = own = next;
      stops = hears(next);
      measure();
      setPlanet(next);
    };
    void import("./start.ts")
      .then(({ startPlanet }) => startPlanet({ file: now.current.data.file, sky: sky.current! }, listener))
      .then((started) => {
        if (!isHere) return started.leave();
        planetNow.current = own = started;
        window.current!.replaceChildren(started.pilot.globe.canvas);
        stops = hears(started);
        measure();
        for (const element of [stage.current!, line.current!]) watch.observe(element);
        edge?.addEventListener("toggle", measure, { capture: true });
        started.begin({ ...now.current, cameBack: now.current.cameBack || turned > 0 }, ghost.current!);
        setPlanet(started);
        addEventListener("pagehide", keep);
      })
      // Without a planet the page is a list.
      .catch(() => isHere && staysOnGround());
    return () => {
      isHere = false;
      // We give it back ourselves, and that is no loss.
      stops();
      ends();
    };
  }, [line, listener, turned]);

  useSleep(planet?.pilot.sleep, ghost);

  useNext(planet, { newest, data, sky, listener }, useCallback((next: Planet) => {
    takesPlace.current(next);
    setData(newest);
  }, [newest]));
  useMissing(planet, tried !== null && tried.file !== data.file, asks);

  const from = cameBack || turned > 0 ? search : null;
  // Whoever comes back finds the planet where it was as soon as it is known what hung there, and not all of it before that.
  const comesLater = waits && from !== null && found === null;
  useEffect(() => {
    if (!comesLater) planet?.show({ found, first, hasFront }, from);
  }, [planet, found, first, hasFront, from, comesLater]);
  useAnew(() => planet?.pilot.startOver({ ...data.start, high: planet.pilot.whole }));
  return (
    <div className="planet" ref={stage}>
      <div className="planet-window" ref={window} />
      <CornersRoom />
      <div className="planet-names" ref={sky} aria-hidden="true" />
      <img className="planet-ghost" ref={ghost} alt="" onError={({ currentTarget }) => (currentTarget.style.visibility = "hidden")} />
      <div className="planet-plate" data-on={shown ? "" : undefined} aria-live="polite">
        {shown && <LookedAt game={shown} side={side} />}
      </div>
      <Tools planet={planet} />
    </div>
  );
}

/** The game in the middle, or below the pointer. */
function LookedAt({ game, side }: { game: GameCard; side: Side }) {
  return (
    <>
      <strong><Name>{game.name}</Name></strong>
      <span>
        {game.releaseYear} <Score game={game} side={side} />
      </span>
      <PlanetHint game={game.id} />
    </>
  );
}

function Tools({ planet }: { planet: Planet | null }) {
  return (
    <div className="planet-tools" hidden={!planet}>
      <button type="button" onClick={() => planet?.pilot.zoom(0.55)} aria-label={say.closer}>
        <Icon name="plus" />
      </button>
      <button type="button" onClick={() => planet?.pilot.zoom(1.8)} aria-label={say.further}>
        <Icon name="minus" />
      </button>
    </div>
  );
}

