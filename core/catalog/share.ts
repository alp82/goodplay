import type { Database } from "../db/client.ts";

export interface Cover {
  id: number;
  cover: string;
}

export async function sharedGame(sql: Database, id: number) {
  const [game] = await sql<{ id: number; name: string; coverImageId: string | null; erotic: boolean }[]>`
    select game_id as id, name, cover_image_id as "coverImageId", erotic from catalog where game_id = ${id}`;
  return game;
}

export async function bestKnown(sql: Database) {
  return sql<Cover[]>`select game_id as id, cover_image_id as cover from catalog
    where not erotic and cover_image_id is not null order by popularity desc limit 200`;
}

export async function topWith(sql: Database, ids: number[]) {
  return sql<Cover[]>`select game_id as id, cover_image_id as cover from catalog
    where game_id = any(${ids}::int[]) and combined is not null and not erotic and cover_image_id is not null
    order by score_rank desc nulls last limit 60`;
}

export async function inOrder(sql: Database, ids: number[]) {
  const rows = await sql<Cover[]>`select game_id as id, cover_image_id as cover from catalog
    where game_id = any(${ids}::int[]) and not erotic and cover_image_id is not null`;
  const byId = new Map(rows.map((one) => [one.id, one]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** First the games that are both most alike and best known, then our neighbours in order of popularity. */
export async function beside(sql: Database, id: number, near: number[]) {
  const [row] = await sql<{ items: { id: number }[] }[]>`select items from similar_games where game_id = ${id}`;
  const alike = (row?.items ?? []).map((one) => one.id);
  const known = await bestKnown(sql);
  const neighbours = near.length >= 40 ? near : [...new Set([...near, ...alike, ...known.map((one) => one.id)])];
  const popular = (ids: number[], enough = false) => sql<Cover[]>`
    select game_id as id, cover_image_id as cover from catalog
    where game_id = any(${ids}::int[]) and not erotic and cover_image_id is not null
    ${enough ? sql`and popularity > 10` : sql``} order by popularity desc`;
  const similar = (await popular(alike, true)).map((one, at) => ({ ...one, sum: at + alike.indexOf(one.id) }))
    .sort((a, b) => a.sum - b.sum);
  const others = await popular(neighbours.filter((other) => other !== id).slice(0, 90));
  const own = new Set([...near, ...similar.map((one) => one.id)]);
  return { games: [...similar, ...others, ...known], own };
}
