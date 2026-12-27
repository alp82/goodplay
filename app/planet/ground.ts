import { type MapGames, type MapHead, readMapFile } from "../../core/planet/address.ts";
import { directionOf, type Grid, gridOf, placeOf, sheetSize, slotsOf, TIERS, tilesOf } from "../../core/planet/grid.ts";
import { regionName } from "../texts/regions.ts";
import { bring } from "./bring.ts";
import type { Point } from "./camera.ts";

/** One sheet of covers, and which of the games are on it. */
export interface Sheet {
  file: string | null;
  /** The place in `Tier.who` where its games begin, and how many it has. */
  from: number;
  count: number;
  width: number;
  height: number;
  middle: Point;
  /** How far it reaches from its middle, as an angle. */
  reach: number;
}

export interface TierGround {
  sheets: Sheet[];
  /** For each game its number and where it is on its sheet: column, row and whether it is large. The games of a sheet follow each other. */
  who: Uint32Array;
}

/** Everything that hangs on the planet, by the number of the game on the map. */
export interface Ground {
  file: string;
  head: MapHead;
  grid: Grid;
  games: MapGames;
  /** Where each cover hangs and half its height, four numbers for each. */
  places: Float32Array;
  tiers: TierGround[];
}

const at = (places: Float32Array, index: number): Point => [places[index * 4]!, places[index * 4 + 1]!, places[index * 4 + 2]!];
export const pointOf = ({ places }: Ground, index: number): Point => at(places, index);
export const halfOf = ({ places }: Ground, index: number): number => places[index * 4 + 3]!;
export const dot = (a: Point, b: Point): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Milliseconds. A phone loses its network now and then. */
const TRY_AGAIN_AFTER = 1_200;
const coming = new Map<string, Promise<Ground>>();

/** The map stays in memory, so that coming back to the planet takes no time. Only the newest one does. */
export function readGround(file: string): Promise<Ground> {
  let ground = coming.get(file);
  if (!ground) {
    const again = () => new Promise((wait) => setTimeout(wait, TRY_AGAIN_AFTER)).then(() => bring(file));
    ground = bring(file).catch(again).then(async (response) => groundOf(file, await response.arrayBuffer()));
    coming.clear();
    coming.set(file, ground);
    ground.catch(() => coming.delete(file));
  }
  return ground;
}

function groundOf(file: string, buffer: ArrayBuffer): Ground {
  const { head: { regions: named, ...rest }, games } = readMapFile(buffer);
  const head: MapHead = { ...rest, regions: named.map((region) => ({ ...region, name: regionName(region.name) })) };
  const grid = gridOf(head.rings);
  const places = new Float32Array(head.games * 4);
  for (const [index, cell] of games.cells.entries()) {
    const isLarge = games.isLarge[index] === 1;
    const { lat, lon } = placeOf(grid, cell, isLarge);
    places.set([...directionOf(lat, lon), grid.height * (isLarge ? 1 : 0.5)], index * 4);
  }
  const tiers = TIERS.map((tier, level): TierGround => {
    const tiles = tilesOf(grid, tier);
    const slots = slotsOf(grid, tiles);
    const own = tiles.map((): number[] => []);
    for (const [index, cell] of games.cells.entries()) own[slots.tile[cell]!]!.push(index);
    const who = new Uint32Array(head.games * 2);
    let from = 0;
    const sheets = tiles.map((tile, number): Sheet => {
      const start = from;
      for (const index of own[number]!) {
        const cell = games.cells[index]!;
        who.set([index, slots.column[cell]! | (slots.row[cell]! << 8) | (games.isLarge[index]! << 16)], from * 2);
        from += 1;
      }
      return { file: head.sheets[level]![number] ?? null, from: start, count: from - start, ...sheetSize(tile, tier), ...extent(places, own[number]!) };
    });
    return { sheets, who };
  });
  return { file, head, grid, games, places, tiers };
}

function extent(places: Float32Array, own: number[]): { middle: Point; reach: number } {
  const sum = [0, 0, 0];
  for (const index of own) for (let k = 0; k < 3; k += 1) sum[k]! += places[index * 4 + k]!;
  const length = Math.hypot(...sum) || 1;
  const middle: Point = [sum[0]! / length, sum[1]! / length, sum[2]! / length];
  let reach = 0;
  for (const index of own) reach = Math.max(reach, Math.acos(Math.min(1, dot(middle, at(places, index)))) + places[index * 4 + 3]! * 1.5);
  return { middle, reach };
}

/** The cover at a place on the ground, or the closest one. Large ones reach further. */
export function nearest({ places }: Ground, where: Point): number {
  let [best, least] = [-1, Infinity];
  for (let index = 0; index < places.length / 4; index += 1) {
    const near = dot(where, at(places, index));
    if (near < 0.97) continue;
    const away = Math.acos(Math.min(1, near)) / places[index * 4 + 3]!;
    if (away < least) [best, least] = [index, away];
  }
  return best;
}

const regions = new WeakMap<Ground, Uint8Array>();
/** The large region that each game hangs in, by its number in the head. The map tells only where their names stand, and the nearest name is close enough. */
export function regionsAt(ground: Ground): Uint8Array {
  let own = regions.get(ground);
  if (own) return own;
  const names = ground.head.regions.flatMap(({ level, lat, lon }, number) => (level === 0 ? [{ number, middle: directionOf(lat, lon) }] : []));
  own = new Uint8Array(ground.games.ids.length);
  for (let index = 0; index < own.length; index += 1) {
    const place = pointOf(ground, index);
    let most = -2;
    for (const { number, middle } of names) {
      const near = dot(place, middle);
      if (near > most) [most, own[index]] = [near, number];
    }
  }
  regions.set(ground, own);
  return own;
}
