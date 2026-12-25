import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { useAnew } from "../components/anew.ts";
import { addressOf } from "../components/arriving.ts";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { Score } from "../components/score";
import { useSide } from "../components/side";
import { markOpened } from "../wall/opening.ts";
import type { View } from "./camera.ts";
import { staysOnGround } from "./can-fly";
import { useComesBack } from "./comes-back.ts";
import { isCovered, pushDown, stopGlide, uncover } from "./glide.ts";
import { hearLoss } from "./lost.ts";
import { closeUp, middleOf, NARROW, type Room } from "./motion.ts";
import { type Hanging, keepSpot, readSpot } from "./spot.ts";
import type { Planet } from "./start.ts";
import "../planet.css";

/** What the server says about the planet for this address. */
export interface PlanetData {
  /** The file with the map. */
  file: string;
  /** A bit for each game on the map, set for those that were found. Null when nobody looks for any. */
  found: string | null;
  /** The places of the best matches, the best first. */
  first: number[];
  start: { lat: number; lon: number };
  /** Somebody comes from this game's page. `tall` is the height of its cover, as an angle. */
  from: { index: number; image: string | null; tall: number } | null;
}

/** How high above the ground one sees a game among its neighbours, for whoever comes from its page. */
const AROUND = 0.44;
/** Milliseconds that a cover is looked at before the planet opens around it. */
const RESTS = 380;
/** Pixels that the name of a game and its score take on a phone. */
const NAME = 70;

function readBits(bits: string): number[] {
  const bytes = Uint8Array.from(atob(bits), (letter) => letter.charCodeAt(0));
  const found: number[] = [];
  for (const [at, byte] of bytes.entries()) for (let bit = 0; bit < 8; bit += 1) if (byte & (1 << bit)) found.push(at * 8 + bit);
  return found;
}

/** Pixels between the planet and the line on its lower edge. */
const ABOVE_LINE = 10;
/** From this part of a phone's window on, what lies at its lower edge leaves too little for a name on the planet. */
const MUCH = 0.37;

/** What of the stage is free. The list looks up from below, and the line lies above it, wherever the page stands. Beside an open panel one sees what its choices would leave. */
function roomAbove(stage: HTMLElement, line: HTMLElement, list: HTMLElement): Room {
  const { top } = list.getBoundingClientRect();
  const head = document.querySelector(".site-header")?.clientHeight ?? 0;
  const [width, height] = [stage.clientWidth, stage.clientHeight];
  const bottom = Math.max(0, height - top - scrollY + line.offsetHeight + parseFloat(getComputedStyle(line).marginBottom) + ABOVE_LINE);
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

/** The cover that flies between a game's page and the planet. The browser only moves elements, and the planet is one picture. */
function hang(ghost: HTMLImageElement, { image, left, top, width }: Hanging): void {
  Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, visibility: "visible", opacity: "1" });
  ghost.src = image;
}

/** All games on a planet, alike ones together. It fills the screen, and `list` has the same games as a list. */
export function Stage({ data, tried, line, list }: { data: PlanetData; tried: Pick<PlanetData, "found" | "first"> | null; line: RefObject<HTMLElement | null>; list: RefObject<HTMLElement | null> }) {
  // The programs that draw it come first, and would ask for it only then.
  preload(data.file, { as: "fetch", crossOrigin: "anonymous" });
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
  const navigate = useNavigate();
  const side = useSide();
  const now = useRef({ search, side, data, cameBack });
  // It comes before all others that read from it.
  useLayoutEffect(() => void (now.current = { search, side, data, cameBack }));
  // Whoever points at a choice sees what that would leave.
  const { found: bits, first } = tried ?? data;
  const found = useMemo(() => {
    if (bits === null) return null;
    const ahead = new Set(first);
    return [...first, ...readBits(bits).filter((index) => !ahead.has(index))];
  }, [bits, first]);

  const open = useCallback((card: GameCard, hanging: Hanging) => {
    const at = now.current;
    keepSpot({ search: at.search, view: { ...planetNow.current!.pilot.globe.view }, side: planetNow.current!.pilot.side, opened: hanging });
    markOpened(ghost.current!, "planet", card.id);
    if (hanging.image) hang(ghost.current!, hanging);
    void navigate(withSide(gamePath(card), at.side), { viewTransition: true });
  }, [navigate]);
  const planetNow = useRef<Planet | null>(null);

  // Before the first picture of this page, so that the cover from the page before finds its place. The line and the list stand there, but `line` and `list` have them only later.
  useLayoutEffect(() => {
    const at = now.current;
    const spot = at.cameBack ? readSpot() : null;
    const [box, image] = [stage.current!, at.data.from?.image];
    if (spot?.search === at.search) {
      if (spot.opened?.image) hang(ghost.current!, spot.opened);
      return;
    }
    const edge = box.nextElementSibling;
    const below = edge?.nextElementSibling;
    if (at.data.from && image && edge instanceof HTMLElement && below instanceof HTMLElement) hang(ghost.current!, hangingInMiddle(box, roomAbove(box, edge, below), { image: addressOf(image, "cover_big"), tall: at.data.from.tall }));
  }, []);

  useEffect(() => {
    let isHere = true;
    let own: Planet | null = null;
    let stops = () => {};
    const edge = line.current;
    const watch = new ResizeObserver(() => measure());
    // The browser may tell a size when the page is gone already, and its planet hasn't heard of that yet.
    const measure = () => stage.current && own?.pilot.resize(stage.current.clientWidth, stage.current.clientHeight, roomAbove(stage.current, line.current!, list.current!));
    const keep = () => own && own.pilot.globe.landed === 1 && keepSpot({ search: now.current.search, view: { ...own.pilot.globe.view }, side: own.pilot.side });
    const ends = () => {
      stopGlide();
      watch.disconnect();
      removeEventListener("pagehide", keep);
      edge?.removeEventListener("toggle", measure, { capture: true });
      if (!own) return;
      // Whoever opened a game has said already where they were.
      if (location.pathname === "/games" || !readSpot()?.opened) keep();
      planetNow.current = null;
      own.pilot.leave();
      own = null;
    };
    const page = { onSteer: () => uncover(list.current!), isCovered, onSpread: pushDown };
    void import("./start.ts")
      .then(({ startPlanet }) => startPlanet({ file: data.file, sky: sky.current! }, { onShow: setShown, onOpen: open, ...page }))
      .then((started) => {
        if (!isHere) return started.pilot.leave();
        planetNow.current = own = started;
        window.current!.replaceChildren(started.pilot.globe.canvas);
        stops = hearLoss(started.pilot.globe.canvas, { ends, again: () => setTurned((times) => times + 1), gone: () => setPlanet(null) });
        measure();
        for (const element of [stage.current!, line.current!, list.current!]) watch.observe(element);
        edge?.addEventListener("toggle", measure, { capture: true });
        beginAt(started, { ...now.current, cameBack: now.current.cameBack || turned > 0 }, ghost.current!);
        setPlanet(started);
        addEventListener("pagehide", keep);
      })
      // Without a planet the list is the page.
      .catch(() => isHere && staysOnGround());
    return () => {
      isHere = false;
      // We give it back ourselves, and that is no loss.
      stops();
      ends();
    };
  }, [data.file, line, list, open, turned]);

  useFound(planet, found, cameBack || turned > 0);
  useAnew(() => {
    uncover(list.current!);
    planet?.pilot.startOver({ ...data.start, high: planet.pilot.whole });
  });
  useRest(planet, list);
  return (
    <div className="planet" ref={stage}>
      <div className="planet-window" ref={window} />
      <div className="planet-names" ref={sky} aria-hidden="true" />
      <img className="planet-ghost" ref={ghost} alt="" onError={({ currentTarget }) => (currentTarget.style.visibility = "hidden")} />
      <div className="planet-plate" data-on={shown ? "" : undefined} aria-live="polite">
        {shown && (
          <>
            <strong><Name>{shown.name}</Name></strong>
            <span>
              {shown.releaseYear} <Score game={shown} side={side} />
            </span>
          </>
        )}
      </div>
      <Tools planet={planet} />
    </div>
  );
}

function beginAt(planet: Planet, { data, search, cameBack }: { data: PlanetData; search: string; cameBack: boolean }, ghost: HTMLImageElement): void {
  const { pilot } = planet;
  const spot = readSpot();
  const fade = () => ghost.animate({ opacity: [1, 0] }, { duration: 220, fill: "forwards" }).finished.then(() => {
    ghost.getAnimations().forEach((animation) => animation.cancel());
    ghost.style.visibility = "hidden";
  }, () => {});
  if (cameBack && spot?.search === search) {
    pilot.resume(spot.view);
    setTimeout(() => void fade(), RESTS);
  } else if (data.from) {
    const { index } = data.from;
    pilot.resume(pilot.viewOf(index));
    setTimeout(() => {
      void fade();
      pilot.flyTo(index, AROUND);
    }, RESTS);
  } else {
    const view: View = { ...data.start, high: pilot.whole };
    if (data.found === null) pilot.begin(view);
    else pilot.resume(view);
  }
}

const isSame = (one: number[] | null, other: number[] | null): boolean => one === other || (one !== null && one.length === other?.length && one.every((index, at) => index === other[at]));

/** Shows what was found. Another page of the same list finds the same games, and moves nothing. */
function useFound(planet: Planet | null, found: number[] | null, cameBack: boolean): void {
  const { search } = useLocation();
  const shown = useRef<{ planet: Planet; found: number[] | null } | null>(null);
  useEffect(() => {
    if (!planet) return;
    const before = shown.current?.planet === planet ? shown.current : null;
    if (before && isSame(before.found, found)) return;
    shown.current = { planet, found };
    // The whole planet is there already.
    if (!before && !found) return;
    const spot = !before && cameBack ? readSpot() : null;
    const isWhereItWas = spot !== null && spot.search === search;
    planet.pilot.find(found, { isAtOnce: !before, side: isWhereItWas ? spot.side : null });
    // Whoever comes back is where they were.
    if (!isWhereItWas) planet.pilot.lookThere(!before);
  }, [planet, found, cameBack, search]);
}

/** Below a list that has all of the window nobody sees the planet. */
function useRest(planet: Planet | null, list: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = list.current;
    if (!planet || !element) return;
    const seen = () => planet.pilot.rest(element.getBoundingClientRect().top <= parseFloat(getComputedStyle(element).scrollMarginTop) + 1);
    seen();
    addEventListener("scroll", seen, { passive: true });
    return () => removeEventListener("scroll", seen);
  }, [planet, list]);
}

function Tools({ planet }: { planet: Planet | null }) {
  return (
    <div className="planet-tools" hidden={!planet}>
      <button type="button" onClick={() => planet?.pilot.zoom(0.55)} aria-label="Closer">
        <Icon name="plus" />
      </button>
      <button type="button" onClick={() => planet?.pilot.zoom(1.8)} aria-label="Further away">
        <Icon name="minus" />
      </button>
    </div>
  );
}

