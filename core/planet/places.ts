import type { Feel } from "../feel/memory.ts";
import { arrowsOf } from "./arrows.ts";
import { type Grid, cellsOfLarge, directionOf, gridOf, latOf, lonOf, ringsFor } from "./grid.ts";
import { bringHome, groundOf, hang, spread, trade } from "./hang.ts";
import { directionsOf, type NamedRegion, type Placed, type PlanetMap } from "./map.ts";
import { nameRegions, regionOf } from "./regions.ts";
import { settle } from "./settle.ts";

/** What the planet has to know about a game. */
export interface Candidate {
  gameId: number;
  /** The higher, the sooner it gets a large cover. Null without a score of both sides. */
  standing: number | null;
  popularity: number;
}

export type NextMap = Omit<PlanetMap, "changedAt">;

/**
 * A planet has more cells than games, by this share. Large covers take all of
 * them, so there are no holes, and each gives three away when new games come.
 */
const ROOM = 0.22;
/** The last few stay free, where no four of them lie side by side. */
const LARGE_FIT = 0.985;
/** With fewer large covers than this share of all it is time for a larger planet. */
const FEWEST_LARGE = 0.025;
/** So many of the most alike games say where a new one belongs. */
const ALIKE = 12;
/** One that lies further from the others than this, as an angle, doesn't count. */
const TOGETHER = 0.14;
/** A free cell is this many covers away at most, or else a large cover makes room. */
const NEAR_ENOUGH = 3;
/** The best large cover stays large unless every other one is further away by so many covers. */
const DESERVED = 8;
/** When there are so many times more games than at the last time, the regions get their names again. */
const NAMED_AGAIN = 2;
/** Growing, everybody has nearly the place that they need. */
const STEPS_TO_GROW = 24;
const [START_GAMES, START_SPOTS, START_LAT] = [1_500, 400, 0.42];

const largeFor = (cells: number, games: number) => Math.floor(((cells - games) / 3) * LARGE_FIT);
const bestFirst = (a: Candidate, b: Candidate) => (b.standing ?? -1) - (a.standing ?? -1) || b.popularity - a.popularity || a.gameId - b.gameId;

/** Where the fingerprint of a game stands. Nobody without one gets here. */
function rowOf({ prints }: Feel, gameId: number): number {
  const row = prints.row.get(gameId);
  if (row === undefined) throw new Error(`Game ${gameId} has no fingerprint, and can't get a place`);
  return row;
}

/** A new planet with all of them. All have to have a fingerprint. */
export async function makeMap(feel: Feel, games: Candidate[], signal?: AbortSignal): Promise<NextMap> {
  const rows = games.map(({ gameId }) => rowOf(feel, gameId));
  const arrows = await arrowsOf(feel, rows);
  const at = await settle(arrows, signal);
  const grid = gridOf(ringsFor(Math.ceil(games.length * (1 + ROOM))));
  const ground = groundOf(grid);
  const large = largestOf(games, grid);
  await spread(at, weightsOf(games.length, large), ground);
  signal?.throwIfAborted();
  const hung = hang(grid, ground, at, large);
  await trade(grid, hung, arrows);
  const places = games.map(({ gameId }, index): Placed => ({ gameId, cell: hung.cells[index]!, isLarge: hung.isLarge[index] === 1, region: null }));
  const directions = directionsOf(grid, places);
  const found = await nameRegions(feel, rows, arrows, directions);
  const regions = found.map(({ at: where, ...region }, index): NamedRegion => ({ id: index + 1, ...region, lat: latOf(where), lon: lonOf(where) }));
  return { rings: grid.rings.length, start: startOf(games, directions), namedFor: games.length, regions, places: withRegions(feel, places, directions, regions) };
}

/** The same planet with these games added and those gone. Everybody else stays where they are. */
export async function changeMap(feel: Feel, map: NextMap, change: { gone: Set<number>; added: Candidate[]; standings: Map<number, Candidate> }, signal?: AbortSignal): Promise<NextMap> {
  let next = { ...map, places: map.places.filter(({ gameId }) => !change.gone.has(gameId)) };
  let room = new Room(next, change.standings);
  for (const game of change.added.toSorted(bestFirst)) {
    if (!room.hasSome()) {
      next = await grow(feel, { ...next, places: room.places }, change.standings);
      room = new Room(next, change.standings);
    }
    signal?.throwIfAborted();
    await new Promise(setImmediate);
    const row = rowOf(feel, game.gameId);
    const wish = room.wishOf(feel, row);
    const region = regionOf(feel, row, wish, placesOf(next.regions));
    room.take(game.gameId, wish, region === null ? null : next.regions[region]!.id);
  }
  return { ...next, places: room.places };
}

const placesOf = (regions: NamedRegion[]) => regions.map(({ level, trait, lat, lon }) => ({ level, trait, at: directionOf(lat, lon) }));

/** The numbers of the games that get a large cover, the best first. */
function largestOf(games: Candidate[], grid: Grid): number[] {
  const deserving = [...games.keys()].filter((index) => games[index]!.standing !== null).toSorted((a, b) => bestFirst(games[a]!, games[b]!));
  return deserving.slice(0, largeFor(grid.cells, games.length));
}

function weightsOf(count: number, large: number[]): Uint8Array {
  const weights = new Uint8Array(count).fill(1);
  for (const game of large) weights[game] = 4;
  return weights;
}

function withRegions(feel: Feel, places: Placed[], at: Float64Array, regions: NamedRegion[]): Placed[] {
  const all = placesOf(regions);
  return places.map((place, index) => {
    const row = feel.prints.row.get(place.gameId);
    const region = row === undefined ? null : regionOf(feel, row, at.subarray(index * 3, index * 3 + 3), all);
    return { ...place, region: region === null ? null : regions[region]!.id };
  });
}

/** One with more cells. Covers get a little smaller, and each one stays where it was as well as that goes. */
export async function grow(feel: Feel, map: NextMap, standings: Map<number, Candidate>): Promise<NextMap> {
  const games = map.places.map(({ gameId }) => standings.get(gameId) ?? { gameId, standing: null, popularity: 0 });
  const wishes = directionsOf(gridOf(map.rings), map.places);
  const grid = gridOf(Math.max(map.rings + 1, ringsFor(Math.ceil(games.length * (1 + ROOM)))));
  const ground = groundOf(grid);
  const large = largestOf(games, grid);
  const at = wishes.slice();
  await spread(at, weightsOf(games.length, large), ground, STEPS_TO_GROW);
  const hung = hang(grid, ground, at, large);
  await bringHome(grid, ground, hung, wishes);
  const places = map.places.map((place, index): Placed => ({ ...place, cell: hung.cells[index]!, isLarge: hung.isLarge[index] === 1 }));
  const grown = { ...map, rings: grid.rings.length, places };
  const known = places.flatMap(({ gameId }, index) => (feel.prints.row.has(gameId) ? [index] : []));
  if (known.length < map.namedFor * NAMED_AGAIN) return grown;
  const directions = directionsOf(grid, places);
  const rows = known.map((index) => rowOf(feel, places[index]!.gameId));
  const own = Float64Array.from(known.flatMap((index) => [...directions.subarray(index * 3, index * 3 + 3)]));
  const found = await nameRegions(feel, rows, await arrowsOf(feel, rows), own);
  const regions = found.map(({ at: where, ...region }, index): NamedRegion => ({ id: index + 1, ...region, lat: latOf(where), lon: lonOf(where) }));
  return { ...grown, namedFor: known.length, regions, places: withRegions(feel, places, directions, regions) };
}

/** What somebody sees first: where most of the games lie that everybody knows, and not a pole. */
function startOf(games: Candidate[], at: Float64Array): PlanetMap["start"] {
  const known = [...games.keys()].toSorted((a, b) => games[b]!.popularity - games[a]!.popularity).slice(0, START_GAMES);
  let best = { lat: 0, lon: 0, worth: -1 };
  for (const spot of known.slice(0, START_SPOTS)) {
    const where = [at[spot * 3]!, at[spot * 3 + 1]!, at[spot * 3 + 2]!] as const;
    if (Math.abs(latOf(where)) > START_LAT) continue;
    const worth = known.reduce((sum, game) => sum + Math.sqrt(games[game]!.popularity) * Math.exp(6 * (where[0] * at[game * 3]! + where[1] * at[game * 3 + 1]! + where[2] * at[game * 3 + 2]! - 1)), 0);
    if (worth > best.worth) best = { lat: latOf(where), lon: lonOf(where), worth };
  }
  return { lat: best.lat, lon: best.lon };
}

/** Finds room for one game after the other. */
class Room {
  readonly places: Placed[];
  readonly #grid: Grid;
  readonly #ground: Float64Array;
  readonly #free: Set<number>;
  /** The numbers of the places with a large cover. */
  readonly #large: Set<number>;
  /** From 0 for the large cover that deserves it least to 1, by game. */
  readonly #deserved: Map<number, number>;

  constructor({ rings, places }: Pick<NextMap, "rings" | "places">, standings: Map<number, Candidate>) {
    this.places = places.map((place) => ({ ...place }));
    this.#grid = gridOf(rings);
    this.#ground = groundOf(this.#grid);
    this.#free = new Set(new Array(this.#grid.cells).keys());
    this.#large = new Set();
    for (const [index, { cell, isLarge }] of this.places.entries()) {
      for (const one of isLarge ? cellsOfLarge(this.#grid, cell) : [cell]) this.#free.delete(one);
      if (isLarge) this.#large.add(index);
    }
    const order = [...this.#large].map((index) => this.places[index]!.gameId).toSorted((a, b) => (standings.get(a)?.standing ?? -1) - (standings.get(b)?.standing ?? -1));
    this.#deserved = new Map(order.map((gameId, index) => [gameId, index / order.length]));
  }

  hasSome(): boolean {
    return this.#large.size > Math.max(1, this.places.length * FEWEST_LARGE) || this.#free.size > this.#grid.cells * ROOM * 0.5;
  }

  /** Where a game wants to be: in the thick of those that are most like it. Their middle could be a place with nothing like it. */
  wishOf(feel: Feel, row: number): Float64Array {
    const likes = feel.likeness.withAll(row);
    const nearest: { index: number; like: number }[] = [];
    for (const [index, { gameId }] of this.places.entries()) {
      const other = feel.prints.row.get(gameId);
      if (other === undefined || (nearest.length === ALIKE && likes[other]! <= nearest.at(-1)!.like)) continue;
      const like = likes[other]!;
      nearest.splice(nearest.findLastIndex((one) => one.like >= like) + 1, 0, { index, like });
      if (nearest.length > ALIKE) nearest.pop();
    }
    const at = directionsOf(this.#grid, nearest.map(({ index }) => this.places[index]!));
    const dot = (a: number, b: number) => at[a * 3]! * at[b * 3]! + at[a * 3 + 1]! * at[b * 3 + 1]! + at[a * 3 + 2]! * at[b * 3 + 2]!;
    const close = (a: number, b: number) => Math.exp(-(2 - 2 * dot(a, b)) / (2 * TOGETHER ** 2));
    let best = { spot: 0, worth: -Infinity };
    for (const spot of nearest.keys()) {
      const worth = nearest.reduce((sum, { like }, other) => sum + like ** 4 * close(spot, other), 0);
      if (worth > best.worth) best = { spot, worth };
    }
    const wish = new Float64Array(3);
    for (const [other, { like }] of nearest.entries()) for (let k = 0; k < 3; k += 1) wish[k]! += at[other * 3 + k]! * like ** 4 * close(best.spot, other);
    const length = Math.hypot(...wish) || 1;
    return nearest.length > 0 ? wish.map((value) => value / length) : Float64Array.of(0, 0, 1);
  }

  take(gameId: number, wish: Float64Array, region: number | null): void {
    this.places.push({ gameId, cell: this.#nearestTo(wish), isLarge: false, region });
  }

  #nearestTo(wish: Float64Array): number {
    let free = { cell: -1, away: Infinity };
    for (const cell of this.#free) {
      const away = this.#away(wish, this.#ground, cell);
      if (away < free.away) free = { cell, away };
    }
    let large = { index: -1, away: Infinity };
    if (free.away > NEAR_ENOUGH) {
      for (const index of this.#large) {
        const { cell, gameId } = this.places[index]!;
        const away = this.#away(wish, this.#ground, cell) + (this.#deserved.get(gameId) ?? 0) * DESERVED;
        if (away < large.away) large = { index, away };
      }
    }
    // Both are missing only on a planet without any room, and `hasSome` has said so before.
    const cell = large.away < free.away ? this.#split(large.index, wish) : free.cell;
    this.#free.delete(cell);
    return cell;
  }

  /** A large cover becomes a small one in one of its four cells. The others are free. */
  #split(index: number, wish: Float64Array): number {
    const place = this.places[index]!;
    // The first one is where it says that it hangs.
    const [, ...others] = cellsOfLarge(this.#grid, place.cell);
    this.#large.delete(index);
    place.isLarge = false;
    for (const cell of others) this.#free.add(cell);
    return others.toSorted((a, b) => this.#away(wish, this.#ground, a) - this.#away(wish, this.#ground, b))[0]!;
  }

  /** In heights of a cover. */
  #away(wish: Float64Array, ground: Float64Array, cell: number): number {
    return Math.hypot(wish[0]! - ground[cell * 3]!, wish[1]! - ground[cell * 3 + 1]!, wish[2]! - ground[cell * 3 + 2]!) / this.#grid.height;
  }
}

