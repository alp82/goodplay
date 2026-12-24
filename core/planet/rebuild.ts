import type { Database, Queryable } from "../db/client.ts";
import { LOCK } from "../db/locks.ts";
import { type Feel, lookForNew, readFeel } from "../feel/memory.ts";
import { readMap, writeMap } from "./map.ts";
import { type Candidate, changeMap, makeMap } from "./places.ts";

/** With fewer games it would be a ball of a dozen giant covers. Until then "All games" is a list. */
export const ENOUGH_FOR_A_PLANET = 60;

/** Which games hang there: those that the pages show anywhere, with a cover, and with a fingerprint to be compared by. */
async function candidates(sql: Queryable, feel: Feel): Promise<Candidate[]> {
  const rows = await sql<Candidate[]>`
    select game_id as "gameId", case when combined is not null then score_rank end::float8 as standing, popularity
    from catalog where cover_image_id is not null and not erotic and game_id = any(${feel.prints.gameIds}::int[]) order by game_id`;
  return [...rows];
}

/** Whether a game waits for a place, or a place has lost its game. Fingerprints take seconds to read, and nearly always there is nothing to do. */
async function hasChanged(sql: Queryable): Promise<boolean> {
  const [row] = await sql<[{ changed: boolean }]>`
    select exists (select from fingerprints f join catalog c using (game_id) where c.cover_image_id is not null and not c.erotic
        and not exists (select from planet_places p where p.game_id = f.game_id))
      or exists (select from planet_places p where not exists (select from catalog c where c.game_id = p.game_id and not c.erotic)) as changed`;
  return row.changed;
}

/**
 * Gives every new game a place, and takes the places of those that are gone.
 * The first time it makes the planet, which takes a minute. After that nobody
 * else moves, except by a cover or two when the planet has to grow.
 */
export async function rebuildPlanet(sql: Database, { now, log = () => {}, signal }: { now: Date; log?: (message: string) => void; signal?: AbortSignal | undefined }): Promise<void> {
  if (!(await hasChanged(sql))) return;
  await lookForNew(sql);
  const feel = await readFeel(sql);
  if (!feel) return;
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(${LOCK.planet})`;
    const before = await readMap(tx);
    const games = await candidates(tx, feel);
    if (!before) {
      if (games.length < ENOUGH_FOR_A_PLANET) return;
      const made = await makeMap(feel, games, signal);
      await writeMap(tx, before, made, now);
      log(`a new planet with ${made.places.length} games and ${made.regions.length} names`);
      return;
    }
    const placed = new Set(before.places.map(({ gameId }) => gameId));
    const known = await tx<Candidate[]>`
      select game_id as "gameId", case when combined is not null then score_rank end::float8 as standing, popularity from catalog
      where game_id = any(${[...placed]}::int[]) and not erotic`;
    const standings = new Map([...known, ...games].map((game) => [game.gameId, game]));
    const gone = new Set([...placed].filter((gameId) => !standings.has(gameId)));
    const added = games.filter(({ gameId }) => !placed.has(gameId));
    if (gone.size === 0 && added.length === 0) return;
    const { changedAt: _, ...map } = before;
    const next = await changeMap(feel, map, { gone, added, standings }, signal);
    await writeMap(tx, before, next, now);
    log(`${added.length} new places on the planet, ${gone.size} gone${next.rings === before.rings ? "" : ", and it has grown"}`);
  });
}
