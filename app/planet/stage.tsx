import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { preload } from "react-dom";
import { useLocation, useNavigate, useNavigationType } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { addressOf } from "../components/arriving.ts";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { Score } from "../components/score";
import { useSide } from "../components/side";
import { markOpened } from "../wall/opening.ts";
import type { View } from "./camera.ts";
import { isCovered, pushDown, stopGlide, uncover } from "./glide.ts";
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
  /** The place on the map of the best match. */
  best: number | null;
  /** The places of the games in the list, by the number of the game. */
  places: Record<number, number>;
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

/** What of the stage is free. The list stands beside the planet, or reaches up into it from below. */
function roomBeside(stage: HTMLElement, list: HTMLElement): Room {
  const { left, top } = list.getBoundingClientRect();
  const head = document.querySelector(".site-header")?.clientHeight ?? 0;
  const [width, height] = [stage.clientWidth, stage.clientHeight];
  if (left > 100) return { top: head, right: Math.max(0, width - left), bottom: 0, name: 0 };
  const bottom = Math.max(0, height - top - scrollY);
  return { top: head, right: 0, bottom, name: width < NARROW && bottom > height / 3 ? NAME : 0 };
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
export function Stage({ data, list }: { data: PlanetData; list: RefObject<HTMLElement | null> }) {
  // The programs that draw it come first, and would ask for it only then.
  preload(data.file, { as: "fetch", crossOrigin: "anonymous" });
  const stage = useRef<HTMLDivElement>(null);
  const window = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLImageElement>(null);
  const [planet, setPlanet] = useState<Planet | null>(null);
  const [shown, setShown] = useState<GameCard | null>(null);
  const { search } = useLocation();
  const cameBack = useNavigationType() === "POP";
  const navigate = useNavigate();
  const side = useSide();
  const now = useRef({ search, side, data, cameBack });
  // It comes before all others that read from it.
  useLayoutEffect(() => void (now.current = { search, side, data, cameBack }));
  const found = useMemo(() => (data.found === null ? null : readBits(data.found)), [data.found]);

  const open = useCallback((card: GameCard, hanging: Hanging) => {
    const at = now.current;
    keepSpot({ search: at.search, view: { ...planetNow.current!.pilot.globe.view }, opened: hanging });
    markOpened(ghost.current!, "planet", card.id);
    if (hanging.image) hang(ghost.current!, hanging);
    void navigate(withSide(gamePath(card), at.side), { viewTransition: true });
  }, [navigate]);
  const planetNow = useRef<Planet | null>(null);

  // Before the first picture of this page, so that the cover from the page before finds its place. The list stands there, but `list` has it only later.
  useLayoutEffect(() => {
    const at = now.current;
    const spot = at.cameBack ? readSpot() : null;
    const [box, image] = [stage.current!, at.data.from?.image];
    if (spot?.search === at.search) {
      if (spot.opened?.image) hang(ghost.current!, spot.opened);
    } else if (at.data.from && image) hang(ghost.current!, hangingInMiddle(box, roomBeside(box, box.nextElementSibling as HTMLElement), { image: addressOf(image, "cover_big"), tall: at.data.from.tall }));
  }, []);

  useEffect(() => {
    let isHere = true;
    let own: Planet | null = null;
    const watch = new ResizeObserver(() => measure());
    const measure = () => own?.pilot.resize(stage.current!.clientWidth, stage.current!.clientHeight, roomBeside(stage.current!, list.current!));
    const keep = () => own && own.pilot.globe.landed === 1 && keepSpot({ search: now.current.search, view: { ...own.pilot.globe.view } });
    const page = { onSteer: () => uncover(list.current!), isCovered: () => isCovered(list.current!), onSpread: (by: number) => pushDown(list.current!, by) };
    void import("./start.ts")
      .then(({ startPlanet }) => startPlanet({ file: data.file, sky: sky.current! }, { onShow: setShown, onOpen: open, ...page }))
      .then((started) => {
        if (!isHere) return started.pilot.leave();
        planetNow.current = own = started;
        window.current!.replaceChildren(started.pilot.globe.canvas);
        measure();
        for (const element of [stage.current!, list.current!]) watch.observe(element);
        beginAt(started, now.current, ghost.current!);
        setPlanet(started);
        addEventListener("pagehide", keep);
      })
      // Without a planet the list is the page.
      .catch(() => document.documentElement.removeAttribute("data-planet"));
    return () => {
      isHere = false;
      stopGlide();
      watch.disconnect();
      removeEventListener("pagehide", keep);
      if (!own) return;
      // Whoever opened a game has said already where they were.
      if (location.pathname === "/games" || !readSpot()?.opened) keep();
      planetNow.current = null;
      own.pilot.leave();
    };
  }, [data.file, list, open]);

  useFound(planet, found, data.best, cameBack);
  useList(planet, list, now);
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
  if (spot && spot.search === search && (cameBack || (!data.from && data.found === null))) {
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

/** Shows what was found, and flies there when that is something else than before. Another page of the same list finds the same games. */
function useFound(planet: Planet | null, found: number[] | null, best: number | null, cameBack: boolean): void {
  const { search } = useLocation();
  const shown = useRef<{ planet: Planet; found: number[] | null } | null>(null);
  useEffect(() => {
    if (!planet || (shown.current?.planet === planet && shown.current.found === found)) return;
    const isFirst = shown.current?.planet !== planet;
    shown.current = { planet, found };
    void import("./start.ts").then(({ flyToFound, leastFor }) => {
      const hasSome = found !== null && found.length > 0 && best !== null;
      planet.pilot.find(hasSome ? found : null, hasSome ? leastFor(found.length, planet.pilot.isPhone) : 0);
      // Whoever comes back is where they were.
      if (hasSome && !(isFirst && cameBack && readSpot()?.search === search)) flyToFound(planet, found, best);
    });
  }, [planet, found, best, cameBack, search]);
}

/** A cover in the list leads to its place on the planet, and from there to its page. A game without a place opens at once. */
function useList(planet: Planet | null, list: RefObject<HTMLElement | null>, now: RefObject<{ data: PlanetData }>): void {
  useEffect(() => {
    const element = list.current;
    if (!planet || !element) return;
    let last = -1;
    const press = (event: MouseEvent) => {
      const brick = (event.target as Element).closest<HTMLElement>(".tile")?.closest<HTMLElement>("[data-game]");
      const index = now.current.data.places[Number(brick?.dataset.game)];
      // With the keyboard, and with a program that reads the page, a link is a link.
      const isPlain = event.detail > 0 && event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
      if (index === undefined || !isPlain || !now.current.data.found || index === last) return;
      event.preventDefault();
      event.stopPropagation();
      last = index;
      planet.pilot.flyTo(index);
      uncover(element);
    };
    const seen = () => {
      const { left, top } = element.getBoundingClientRect();
      planet.pilot.rest(left < 100 && top <= 0);
    };
    seen();
    element.addEventListener("click", press, { capture: true });
    addEventListener("scroll", seen, { passive: true });
    return () => {
      element.removeEventListener("click", press, { capture: true });
      removeEventListener("scroll", seen);
    };
  }, [planet, list, now]);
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

