import { type BackupKind, readLines, writeLines } from "../db/backup.ts";
import type { Database } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { type NamedRegion, readMap, writeMap } from "./map.ts";

export const PLANET_BACKUP: BackupKind = { kind: "goodplay-planet", format: 1 };

type PlanetLine =
  | { is: "planet"; rings: number; start: { lat: number; lon: number }; namedFor: number }
  | ({ is: "region" } & NamedRegion)
  /** With the game by its number at IGDB. */
  | { is: "place"; igdb: number; cell: number; large: boolean; region: number | null };

/** The map can be made again, but not the same one, and people know their way around this one. */
export async function writePlanet(sql: Database, path: string, now: Date): Promise<Record<string, number>> {
  const { lines, places } = await sql.begin("isolation level repeatable read read only", async (tx) => {
    const map = await readMap(tx);
    if (!map) return { lines: [], places: 0 };
    const igdb = new Map((await tx<{ id: number; igdb: number }[]>`select id, igdb_id as igdb from games where id = any(${map.places.map(({ gameId }) => gameId)}::int[])`).map((row) => [row.id, row.igdb]));
    const known = map.places.flatMap(({ gameId, cell, isLarge, region }): PlanetLine[] => {
      const number = igdb.get(gameId);
      return number === undefined ? [] : [{ is: "place", igdb: number, cell, large: isLarge, region }];
    });
    const all: PlanetLine[] = [
      { is: "planet", rings: map.rings, start: map.start, namedFor: map.namedFor },
      ...map.regions.map((region) => ({ is: "region" as const, ...region })),
      ...known,
    ];
    return { lines: all, places: known.length };
  });
  await writeLines(path, PLANET_BACKUP, (async function* () { yield* lines; })(), { now });
  return { place: places };
}

/** A database that has a planet keeps its own. */
export async function restorePlanet(sql: Database, path: string, now: Date): Promise<{ added: number; alreadyThere: number; missing: number }> {
  const lines: PlanetLine[] = [];
  for await (const line of readLines<PlanetLine>(path, PLANET_BACKUP)) lines.push(line);
  const planet = lines.find((line) => line.is === "planet");
  const all = lines.filter((line) => line.is === "place");
  if (!planet) return { added: 0, alreadyThere: 0, missing: 0 };
  return sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.planet})`;
    if (await readMap(tx)) return { added: 0, alreadyThere: all.length, missing: 0 };
    const ids = new Map((await tx<{ id: number; igdb: number }[]>`select id, igdb_id as igdb from games where igdb_id = any(${all.map(({ igdb }) => igdb)}::int[])`).map((row) => [row.igdb, row.id]));
    const places = all.flatMap(({ igdb, cell, large, region }) => {
      const gameId = ids.get(igdb);
      return gameId === undefined ? [] : [{ gameId, cell, isLarge: large, region }];
    });
    const regions = lines.flatMap((line) => (line.is === "region" ? [(({ is: _, ...region }) => region)(line)] : []));
    await writeMap(tx, null, { rings: planet.rings, start: planet.start, namedFor: planet.namedFor, regions, places }, now);
    return { added: places.length, alreadyThere: 0, missing: all.length - places.length };
  });
}
