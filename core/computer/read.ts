import type { Database } from "../db/client.ts";
import { inCommon } from "../in-common.ts";
import type { Needs } from "./index.ts";
import { SCALE } from "./scale.ts";

const KEEP_MS = 60_000;
const kept = inCommon("needs", () => new WeakMap<Database, { at: number; rows: Promise<ReadonlyMap<number, Needs>> }>());

/** This cache knows only games. A computer and the results for it live for one request. */
export function readNeeds(sql: Database): Promise<ReadonlyMap<number, Needs>> {
  const hit = kept.get(sql);
  if (hit && performance.now() - hit.at < KEEP_MS) return hit.rows;
  const rows = load(sql).catch((error: unknown) => {
    if (kept.get(sql)?.rows === rows) kept.delete(sql);
    throw error;
  });
  kept.set(sql, { at: performance.now(), rows });
  return rows;
}

async function load(sql: Database): Promise<ReadonlyMap<number, Needs>> {
  const rows = await sql<(Needs & { id: number })[]>`
    with answers as materialized (
      select g.id, a.* from computer_needs a join games g on g.igdb_id=a.igdb_id
      where a.scale=${SCALE}
    ), members as (
      select id as game_id,id from answers
      union all
      select game_id,judged_game_id from fingerprint_families f
      where not exists(select from answers own where own.id=f.game_id)
    )
    select c.game_id as id,a.knows,a.ssd,a.vr,
      json_build_object('graphics',a.just_graphics,'processor',a.just_processor,'memory',a.just_memory) as just,
      json_build_object('graphics',a.comfortable_graphics,'processor',a.comfortable_processor,'memory',a.comfortable_memory) as comfortable
    from answers a join members m on m.id=a.id join catalog c on c.game_id=m.game_id
    -- An explicit "barely" is unknown even if the writer knew the original.
    where 6=any(c.platform_ids) and a.knows<>'barely'`;
  return new Map(rows.map(({ id, ...needs }) => [id, needs]));
}
