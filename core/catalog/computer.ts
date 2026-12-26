import type { Filter } from "./filter.ts";
import { PAGE_SIZE } from "./query.ts";
import { compareNeeds, readNeeds, type Computer, type Needs } from "../computer/index.ts";
import type { Database, Fragment, Queryable } from "../db/client.ts";

export interface Groups {
  well: number[];
  enough: number[];
  short: number[];
}

/** The catalog cannot tell whether somebody owns a required headset. */
export function catalogHint(needs: Needs | undefined, computer: Computer) {
  return needs?.vr ? null : compareNeeds(needs, computer);
}

/** Keep the hardware itself out of both the catalog query and the database. */
export async function groupByComputer(sql: Database, computer: Computer): Promise<Groups> {
  const groups: Groups = { well: [], enough: [], short: [] };
  for (const [id, needs] of await readNeeds(sql)) {
    const verdict = catalogHint(needs, computer);
    if (verdict) groups[verdict].push(id);
  }
  return groups;
}

/** For names and planet places the set to order is already small. */
export function computerFirst(sql: Queryable, groups: Groups | undefined, order: Fragment): Fragment {
  return groups
    ? sql`case
    when c.game_id in (select unnest(${groups.well}::int[])) then 0
    when c.game_id in (select unnest(${groups.enough}::int[])) then 1
    when c.game_id in (select unnest(${groups.short}::int[])) then 3
    else 2 end, ${order}`
    : order;
}

// Read only as far as the page needs. Unknown games can still use the ordinary order index.
export async function pageByGroup<T>(
  sql: Database, filter: Filter, { well, enough, short }: Groups, offset: number,
  take: (part: Filter, limit: number, skip: number) => Promise<T[]>,
): Promise<T[]> {
  const page: T[] = [];
  let skip = offset;
  for (const ids of [well, enough, null, short]) {
    if (ids?.length === 0) continue;
    const condition = ids ? sql`c.game_id = any(${ids}::int[])`
      : sql`c.game_id not in (select unnest(${[...well, ...enough, ...short]}::int[]))`;
    const part = { where: sql`(${filter.where}) and ${condition}`, mostGames: Math.min(filter.mostGames, ids?.length ?? Infinity) };
    const rows = await take(part, PAGE_SIZE - page.length, skip);
    if (skip && !rows.length) {
      const [count] = await sql<[{ n: number }]>`select count(*)::int as n from catalog c where ${part.where}`;
      skip = Math.max(0, skip - count.n);
      continue;
    }
    page.push(...rows);
    skip = 0;
    if (page.length === PAGE_SIZE) break;
  }
  return page;
}
