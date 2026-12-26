import { COVER_SHAPE, placeOf } from "./grid.ts";
import type { Shown } from "./work.ts";

/** A cover beside a game: which part of which sheet it is, and where it hangs. */
export interface Neighbour {
  /** The number of its sheet in `Around.sheets`, and its corner there, in covers of that sheet. Null while nobody has made that one. */
  sheet: number | null;
  column: number;
  row: number;
  isLarge: boolean;
  /** How far it is from the game in the middle, in heights of a small cover. */
  up: number;
  right: number;
}

export interface Around {
  /** Size of each sheet, in small covers. */
  sheets: { file: string; columns: number; rows: number }[];
  covers: Neighbour[];
}
/** So far one sees around a game on its own page, in heights of a cover. Those next to it are sharp, and a phone shows few others. */
const [AROUND_WIDE, AROUND_ON_A_PHONE, AROUND_HIGH, NEXT_TO_IT] = [9, 3.3, 2.9, 1.9];

/** What hangs around a game, or null when it has no place. */
export function aroundGame(shown: Shown, gameId: number, isPhone: boolean): Around | null {
  const own = shown.index.get(gameId);
  if (own === undefined) return null;
  const { grid, map } = shown;
  const spotOf = (index: number) => placeOf(grid, map.places[index]!.cell, map.places[index]!.isLarge);
  const middle = spotOf(own);
  const sheets: Around["sheets"] = [];
  const done = new Set([own]);
  const covers = [2, 1].flatMap((level) => shown.sheets[level]!.flatMap(({ covers: on, file, size, tier }): Neighbour[] => {
    const near = on.flatMap(({ index, isLarge, column, row }) => {
      const { lat, lon } = spotOf(index);
      const up = (lat - middle.lat) / grid.height;
      const right = (Math.atan2(Math.sin(lon - middle.lon), Math.cos(lon - middle.lon)) * Math.cos(lat)) / grid.height;
      const [wide, high] = level === 2 ? [NEXT_TO_IT, NEXT_TO_IT] : [isPhone ? AROUND_ON_A_PHONE : AROUND_WIDE, AROUND_HIGH];
      if (Math.abs(up) > high || Math.abs(right) > wide || done.has(index) || (level === 2 && !file)) return [];
      done.add(index);
      return [{ sheet: file && sheets.length, column, row, isLarge, up: round(up), right: round(right) }] as Neighbour[];
    });
    if (file && near.length > 0) sheets.push({ file, columns: size.width / tier.width, rows: size.height / tier.height });
    return near;
  }));
  return { sheets, covers };
}

/** A cover beside a game, measured in widths of that game's cover, from the middle of one to the middle of the other. */
export interface Beside {
  image: string;
  x: number;
  y: number;
  w: number;
}
/** So many of the nearest are enough for the widest window, and so much of its place a cover fills. */
const [MOST, WIDE, HIGH, FILLS] = [16, 7, 1.6, 0.97];

/** The covers in the row of a game and right above and below it, the nearest first. */
export function besideGame(shown: Shown, gameId: number): Beside[] {
  const own = shown.index.get(gameId);
  if (own === undefined) return [];
  const { grid, map: { places } } = shown;
  const spotOf = (index: number) => placeOf(grid, places[index]!.cell, places[index]!.isLarge);
  const middle = spotOf(own);
  const width = grid.height * (places[own]!.isLarge ? 2 : 1) * COVER_SHAPE;
  return shown.sheets[0]!.flatMap(({ covers }) => covers).flatMap(({ index, imageId, isLarge }): Beside[] => {
    const { lat, lon } = spotOf(index);
    const [x, y] = [(Math.atan2(Math.sin(lon - middle.lon), Math.cos(lon - middle.lon)) * Math.cos(lat)) / width, (middle.lat - lat) / width];
    if (index === own || !imageId || Math.abs(x) > WIDE || Math.abs(y) > HIGH) return [];
    return [{ image: imageId, x: round(x), y: round(y), w: round((grid.height * (isLarge ? 2 : 1) * COVER_SHAPE * FILLS) / width) }];
  }).toSorted((a, b) => Math.hypot(a.x, a.y * 2) - Math.hypot(b.x, b.y * 2)).slice(0, MOST);
}

const round = (value: number) => Math.round(value * 1e3) / 1e3;

/** Nearest neighbours on all sides for the rings in a shared picture. */
export function nearest(shown: Shown, id: number): number[] {
  const own = shown.index.get(id);
  if (own === undefined) return [];
  const { grid, map: { places } } = shown;
  const middle = placeOf(grid, places[own]!.cell, places[own]!.isLarge);
  const near: { id: number; far: number }[] = [];
  for (const place of places) {
    if (place.gameId === id) continue;
    const { lat, lon } = placeOf(grid, place.cell, place.isLarge);
    const up = lat - middle.lat;
    if (Math.abs(up) > 0.25) continue;
    const right = Math.atan2(Math.sin(lon - middle.lon), Math.cos(lon - middle.lon)) * Math.cos(lat);
    near.push({ id: place.gameId, far: up * up + right * right });
  }
  return near.sort((a, b) => a.far - b.far).slice(0, 90).map((one) => one.id);
}
