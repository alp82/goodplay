import { type RefObject, useLayoutEffect, useRef } from "react";
import { CHARTS, GAMES } from "../charts/address.ts";
import { notePlanet } from "../charts/ways.ts";
import { type Disc, type LeftPlanet, planetLeft } from "../crossing/left.ts";
import { pictureOf } from "../crossing/picture.ts";
import { comeFromWall } from "../crossing/planet.ts";
import type { Globe } from "./globe.ts";
import type { Planet } from "./start.ts";

const discOf = (globe: Globe): Disc => ({ x: globe.width * (0.5 + globe.aside), y: globe.height * (0.5 + globe.down), r: globe.edge });
/** Where a game lies on the globe. Less than this of its front is none. */
const EDGE = 0.02;
const whereOn = (globe: Globe): LeftPlanet["of"] => (index) => {
  if (index < 0) return null;
  const { x, y, facing } = globe.spotOf(index);
  return { x, y, w: globe.tallOf(index) * 0.75, isHidden: facing < EDGE };
};

interface Coming {
  isThere: (globe: Globe) => void;
  isOver: () => void;
}

/**
 * The covers of Charts come to this planet, and those of the planet go to
 * Charts. Null when nothing is on its way here.
 */
export function useCrossing(planet: RefObject<Planet | null>): RefObject<Coming | null> {
  const coming = useRef<Coming>(null);
  useLayoutEffect(() => {
    if (location.pathname === GAMES.base) notePlanet("games");
    const come = comeFromWall();
    coming.current = come && { ...come, isThere: (globe) => come.isThere(whereOn(globe), globe.canvas, discOf(globe)) };
    const now = () => planet.current?.pilot.globe;
    return () => {
      come?.isOver();
      const globe = now();
      if (location.pathname !== CHARTS.base || !globe || globe.width < 2) return;
      globe.draw(performance.now());
      planetLeft.keep({ picture: pictureOf(globe.canvas), disc: discOf(globe), of: whereOn(globe) });
    };
  }, [planet]);
  return coming;
}
