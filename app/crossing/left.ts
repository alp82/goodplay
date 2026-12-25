import type { Perch } from "./flock.ts";

/** What a planet leaves behind when somebody goes from it to Charts. */
export interface LeftPlanet {
  /** As it was in that moment. */
  picture: HTMLCanvasElement;
  disc: Disc;
  /** Where a game lies there, by its number on the map. */
  of: (place: number) => Perch | null;
}
export interface Disc {
  x: number;
  y: number;
  r: number;
}
/** What Charts leave behind on the way to a planet. */
export interface LeftWall {
  games: { id: number; place: number; image: string; element: HTMLImageElement | null; from: Perch }[];
}

/** Whoever comes later than this hasn't come from there. In milliseconds. */
const FRESH = 1_500;

/** Something that one page leaves for the next one, which takes it once. */
class Left<What> {
  #kept: { what: What; at: number } | null = null;
  keep(what: What): void {
    this.#kept = { what, at: performance.now() };
  }
  take(): What | null {
    const kept = this.#kept;
    this.#kept = null;
    return kept && performance.now() - kept.at < FRESH ? kept.what : null;
  }
}
export const planetLeft = new Left<LeftPlanet>();
export const wallLeft = new Left<LeftWall>();

/** A place on a globe can be behind it, or nowhere. */
export const real = (perch: Perch | null): Perch | null => (perch && Number.isFinite(perch.x + perch.y + perch.w + (perch.turn ?? 0)) ? perch : null);
