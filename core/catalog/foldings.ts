import type { Transaction } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { type Folding, foldByName, foldBySteamPage, foldOwnBundles, joinPorts, readOwnBundles } from "./same-game.ts";

/** Kinds of game that only make sense beside the game they add to. */
export const ADDON_TYPES = [
  GAME_TYPE.dlc, GAME_TYPE.expansion, GAME_TYPE.episode, GAME_TYPE.season, GAME_TYPE.pack, GAME_TYPE.update,
];

/** Lists on the main game that name its add-ons, for add-ons that don't name their main game. */
const ADDON_LINKS = ["dlc", "expansion"];

/**
 * Finds the main game of every edition, add-on and port that is the same game.
 * A DLC of an edition ends up under the main game too. One whose main game is
 * unknown, or that points in a circle, stays listed on its own, so no game
 * disappears.
 */
export async function rebuildFoldings(tx: Transaction): Promise<void> {
  await tx`
    create temp table parents on commit drop as
    select g.id as game_id, p.id as parent_id, 'edition' as kind
    from games g join games p on p.igdb_id = g.version_parent_igdb_id
    where g.removed_at is null and p.removed_at is null and p.id <> g.id
    union all
    select g.id, coalesce(named.id, listed.id), 'addon'
    from games g
    left join games named on named.igdb_id = g.parent_igdb_id and named.removed_at is null
    left join lateral (
      select p.id from game_links l join games p on p.id = l.game_id
      where l.target_igdb_id = g.igdb_id and l.kind = any(${ADDON_LINKS}::text[]) and p.removed_at is null
      order by p.id limit 1
    ) listed on named.id is null
    where g.removed_at is null and g.version_parent_igdb_id is null
      and g.type_id = any(${ADDON_TYPES}::int[])
      and coalesce(named.id, listed.id) <> g.id`;
  await tx`create unique index on parents (game_id)`;
  await addParents(tx, await foldBySteamPage(tx));
  await readOwnBundles(tx);
  await addParents(tx, await joinPorts(tx));
  await addParents(tx, await foldOwnBundles(tx));
  await addParents(tx, await foldByName(tx));
  await tx`
    create temp table new_foldings on commit drop as
    with recursive climb as (
      select game_id, parent_id, kind, 1 as depth from parents
      union all
      -- The port of an edition is an edition, and that of a DLC a DLC.
      select c.game_id, p.parent_id, case c.kind when 'port' then p.kind else c.kind end, c.depth + 1
      from climb c join parents p on p.game_id = c.parent_id
      where c.depth < 10
    )
    select c.game_id, c.parent_id as main_game_id, c.kind
    from climb c
    where not exists (select from parents p where p.game_id = c.parent_id)`;
  await tx`
    delete from foldings f
    where not exists (
      select from new_foldings n
      where (n.game_id, n.main_game_id, n.kind) = (f.game_id, f.main_game_id, f.kind))`;
  await tx`insert into foldings select * from new_foldings on conflict (game_id) do nothing`;
}

async function addParents(tx: Transaction, found: Folding[]): Promise<void> {
  await tx`
    insert into parents select game, main, kind
    from jsonb_to_recordset(${tx.json(found as never)}) as f(game int, main int, kind text)`;
  await tx`analyze parents`;
}
