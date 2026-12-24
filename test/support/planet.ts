import type { Database } from "../../core/db/client.ts";
import { rebuildPlanet } from "../../core/planet/index.ts";
import { rebuildAll } from "../../core/rebuild.ts";
import { describeCatalog } from "./described.ts";

/** Copies of each made-up game get this much added to their number at IGDB. */
export const COPY = 100_000;

/** Fills the made-up catalog up with copies of its games, because a planet needs more than those thirty. "Skerry Light" becomes "Skerry Light 2" and so on. */
export async function madeUpCrowd(sql: Database, copies: number): Promise<void> {
  const columns = (await sql<{ name: string }[]>`
    select column_name as name from information_schema.columns
    where table_name = 'games' and table_schema = 'public' and is_generated = 'NEVER' and is_identity = 'NO' order by ordinal_position`).map(({ name }) => name);
  const changed: Record<string, string> = {
    igdb_id: `igdb_id + n * ${COPY}`, name: "name || ' ' || (n + 1)", slug: "slug || '-' || (n + 1)", hypes: "greatest(0, hypes - n)",
    parent_igdb_id: "null", version_parent_igdb_id: "null", series_ids: "'{}'", similar_igdb_ids: "'{}'",
  };
  const list = columns.map((name) => `"${name}"`).join(", ");
  const values = columns.map((name) => changed[name] ?? `"${name}"`).join(", ");
  await sql.unsafe(`insert into games (${list}) select ${values} from games, generate_series(1, ${copies}) n where igdb_id < ${COPY} and igdb_id in (select igdb_id from games join catalog on game_id = id)`);
  await rebuildAll(sql);
}

/** A catalog of a few hundred games with fingerprints, and all of those with a cover on a planet. */
export async function madeUpPlanet(sql: Database, copies = 7): Promise<void> {
  await madeUpCrowd(sql, copies);
  await describeCatalog(sql);
  await rebuildPlanet(sql, { now: new Date() });
}
