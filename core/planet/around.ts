import { placeOf } from "./grid.ts";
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

const round = (value: number) => Math.round(value * 1e3) / 1e3;
