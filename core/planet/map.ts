import type { Queryable, Transaction } from "../db/client.ts";
import { directionOf, type Grid, placeOf } from "./grid.ts";

/** One game's place on the planet. */
export interface Placed {
  gameId: number;
  /** The upper left one of its four when the cover is large. */
  cell: number;
  isLarge: boolean;
  /** The number of its region, or null where nothing nearby describes it. */
  region: number | null;
}

export interface NamedRegion {
  id: number;
  level: number;
  name: string;
  trait: string;
  lat: number;
  lon: number;
}

export interface PlanetMap {
  rings: number;
  /** What somebody sees first. */
  start: { lat: number; lon: number };
  /** How many games it had when its regions got their names. */
  namedFor: number;
  changedAt: Date;
  regions: NamedRegion[];
  places: Placed[];
}

/** Null until there are enough fingerprints for one. */
export async function readMap(sql: Queryable): Promise<PlanetMap | null> {
  const [planet] = await sql<{ rings: number; lat: number; lon: number; namedFor: number; changedAt: Date }[]>`
    select rings, start_lat as lat, start_lon as lon, named_for as "namedFor", changed_at as "changedAt" from planet`;
  if (!planet) return null;
  const { lat, lon, ...rest } = planet;
  const regions = await sql<NamedRegion[]>`select id, level, name, trait, lat, lon from planet_regions order by id`;
  const places = await sql<Placed[]>`select game_id as "gameId", cell, is_large as "isLarge", region_id as region from planet_places order by cell`;
  return { ...rest, start: { lat, lon }, regions: [...regions], places: [...places] };
}

const AT_ONCE = 5_000;

/** Writes what is different from before. A game that kept its place keeps its row, too. */
export async function writeMap(tx: Transaction, before: PlanetMap | null, next: Omit<PlanetMap, "changedAt">, now: Date): Promise<void> {
  await tx`
    insert into planet (rings, start_lat, start_lon, named_for, made_at, changed_at) values (${next.rings}, ${next.start.lat}, ${next.start.lon}, ${next.namedFor}, ${now}, ${now})
    on conflict (only_one) do update set rings = excluded.rings, start_lat = excluded.start_lat, start_lon = excluded.start_lon, named_for = excluded.named_for, changed_at = excluded.changed_at`;
  if (before?.regions !== next.regions) {
    await tx`delete from planet_regions`;
    if (next.regions.length > 0) await tx`insert into planet_regions ${tx(next.regions, "id", "level", "name", "trait", "lat", "lon")}`;
  }
  const old = new Map(before?.places.map((place) => [place.gameId, place]));
  const changed = next.places.filter((place) => {
    const was = old.get(place.gameId);
    return !was || before?.regions !== next.regions || was.cell !== place.cell || was.isLarge !== place.isLarge || was.region !== place.region;
  });
  const stays = new Set(next.places.map(({ gameId }) => gameId));
  // Two may have traded places, so the old rows go first.
  const leaving = [...old.keys()].filter((gameId) => !stays.has(gameId)).concat(changed.map(({ gameId }) => gameId));
  const since = new Map((await tx<{ id: number; at: Date }[]>`delete from planet_places where game_id = any(${leaving}::int[]) returning game_id as id, placed_at as at`).map(({ id, at }) => [id, at]));
  for (let from = 0; from < changed.length; from += AT_ONCE) {
    const rows = changed.slice(from, from + AT_ONCE).map(({ gameId, cell, isLarge, region }) => ({ game_id: gameId, cell, is_large: isLarge, region_id: region, placed_at: since.get(gameId) ?? now }));
    await tx`insert into planet_places ${tx(rows)}`;
  }
}

/** Where covers hang, three numbers for each. */
export function directionsOf(grid: Grid, places: Pick<Placed, "cell" | "isLarge">[]): Float64Array {
  const at = new Float64Array(places.length * 3);
  for (const [index, { cell, isLarge }] of places.entries()) {
    const { lat, lon } = placeOf(grid, cell, isLarge);
    at.set(directionOf(lat, lon), index * 3);
  }
  return at;
}

