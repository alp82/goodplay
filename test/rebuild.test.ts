import { expect, test, vi } from "vitest";
import { getGame } from "../core/catalog/game.ts";
import { readCatalogQuery } from "../core/catalog/query.ts";
import { findGames } from "../core/catalog/search.ts";
import { databaseUrl } from "../core/config.ts";
import { connect, withDatabase } from "../core/db/client.ts";
import { LOCK } from "../core/db/locks.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { madeUpDatabase } from "./support/database.ts";

const sql = await madeUpDatabase();
const found = async (name: string) => (await findGames(sql, readCatalogQuery(new URLSearchParams({ q: name })))).games.map((game) => game.name);

test("a game that is gone from IGDB leaves the catalog, the search and its page, and comes back with it", async () => {
  const [game] = await sql<{ id: number; name: string }[]>`select game_id as id, name from catalog where combined is not null order by popularity desc limit 1`;
  expect(await found(game!.name)).toContain(game!.name);
  await sql`update games set removed_at = now() where id = ${game!.id}`;
  await rebuildAll(sql);
  expect(await sql`select from catalog where game_id = ${game!.id}`).toHaveLength(0);
  expect(await found(game!.name)).not.toContain(game!.name);
  expect((await getGame(sql, game!.id))?.found).not.toBe("page");
  await sql`update games set removed_at = null where id = ${game!.id}`;
  await rebuildAll(sql);
  expect(await found(game!.name)).toContain(game!.name);
});

test("a calculation waits until another one is done", async () => {
  const other = await sql.reserve();
  await other`select pg_advisory_lock(${LOCK.calculation})`;
  const done = vi.fn<() => void>();
  const running = rebuildAll(sql).finally(done);
  const isWaiting = async () => (await sql`
    select from pg_locks where locktype = 'advisory' and objid = ${LOCK.calculation} and not granted and database = (select oid from pg_database where datname = current_database())`).length > 0;
  try {
    while (done.mock.calls.length === 0 && !(await isWaiting())) await new Promise(setImmediate);
    expect(done).not.toHaveBeenCalled();
  } finally {
    await other`select pg_advisory_unlock(${LOCK.calculation})`;
    other.release();
    await running;
  }
});

test("ten questions at once each get a connection, so a page never waits for its own", async () => {
  const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`;
  const pool = connect(withDatabase(databaseUrl(), name));
  const held = await Promise.all(Array.from({ length: 9 }, () => pool.reserve()));
  expect(await pool`select 1 as one`).toEqual([{ one: 1 }]);
  for (const connection of held) connection.release();
  await pool.end();
});
