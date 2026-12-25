import { type RefObject, useLayoutEffect, useRef } from "react";
import { CHARTS } from "../charts/address.ts";
import { notePlanet } from "../charts/ways.ts";
import { type LeftPlanet, planetLeft } from "../crossing/left.ts";
import { comeFromWall } from "../crossing/planet.ts";
import type { Seen, WordPlanet } from "./start.ts";

function whereOn({ covers }: Seen): LeftPlanet["of"] {
  const at = new Map(covers.map((cover) => [cover.place, cover]));
  return (place) => at.get(place) ?? null;
}

interface Coming {
  isThere: (started: WordPlanet, canvas: HTMLCanvasElement) => void;
  isOver: () => void;
}

/** The covers of Charts come to this planet, and those of the planet go to Charts. Gives what has to happen as soon as the planet is there. */
export function useCrossing(planet: RefObject<WordPlanet | null>): RefObject<Coming | null> {
  const coming = useRef<Coming>(null);
  useLayoutEffect(() => {
    notePlanet("words");
    const come = comeFromWall();
    coming.current = come && {
      ...come,
      isThere(started, canvas) {
        const seen = started.see();
        come.isThere(whereOn(seen), canvas, seen.disc);
      },
    };
    const now = () => planet.current;
    return () => {
      come?.isOver();
      const left = now();
      if (location.pathname !== CHARTS.base || !left) return;
      const seen = left.see();
      planetLeft.keep({ picture: seen.picture(), disc: seen.disc, of: whereOn(seen) });
    };
  }, [planet]);
  return coming;
}
