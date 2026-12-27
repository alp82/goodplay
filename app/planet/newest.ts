import { type RefObject, useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { useComputer } from "../computer/store.ts";
import { bringFound } from "./bring-found.ts";
import type { PlanetData } from "./stage";
import type { Listener, Planet } from "./start.ts";

/** Milliseconds until an open tab asks the server again for a newer map. */
const ASKS_AGAIN = 60_000;

/** What the page says about the planet. Once the server has a newer map, that one says what was found instead, because both number the games in their own way. */
export function useNewest(data: PlanetData): [newest: PlanetData, asks: () => void] {
  const { search } = useLocation();
  const pc = useComputer();
  const [came, setCame] = useState<{ instead: PlanetData; data: PlanetData } | null>(null);
  const askedAt = useRef(-Infinity);
  const newest = came?.instead === data ? came.data : data;
  const { file } = newest;
  const asks = useCallback(() => {
    if (performance.now() - askedAt.current < ASKS_AGAIN) return;
    askedAt.current = performance.now();
    bringFound(search, pc).then(
      (ground) => ground && ground.file !== file && setCame({ instead: data, data: { ...ground, from: null } }),
      // The next one who misses something asks again.
      () => {},
    );
  }, [search, pc, data, file]);
  return [newest, asks];
}

/** After a rebuild the server has another map. The planet that is there stays until that one can go on at the same place. */
export function useNext(planet: Planet | null, { newest, data, sky, listener }: { newest: PlanetData; data: PlanetData; sky: RefObject<HTMLElement | null>; listener: Listener }, takes: (next: Planet) => void): void {
  const isOld = newest.file !== data.file;
  useEffect(() => {
    if (!planet || !isOld) return;
    let isWanted = true;
    let waits: ReturnType<typeof setTimeout> | undefined;
    const tries = () => void import("./start.ts")
      .then(({ startBeside }) => startBeside(planet, { ground: newest, sky: sky.current!, isWanted: () => isWanted }, listener))
      .then((next) => next && takes(next))
      .catch(() => isWanted && (waits = setTimeout(tries, ASKS_AGAIN)));
    tries();
    return () => {
      isWanted = false;
      clearTimeout(waits);
    };
  }, [planet, isOld, newest, sky, listener, takes]);
}

/** Asks for a newer map while something in sight has no picture on this one, and when an answer is about another one. */
export function useMissing(planet: Planet | null, isOther: boolean, asks: () => void): void {
  useEffect(() => {
    if (isOther) asks();
  }, [isOther, asks]);
  useEffect(() => {
    if (!planet) return;
    const looks = setInterval(() => !document.hidden && planet.pilot.globe.lacks && asks(), ASKS_AGAIN);
    return () => clearInterval(looks);
  }, [planet, asks]);
}
