import { ADDON_TYPES } from "../catalog/foldings.ts";
import type { Queryable } from "../db/client.ts";
import { sureIds } from "../matching/counts.ts";

export type Played = { id: number; minutes: number };
export type Library = { status: "played"; games: Played[] } | { status: "private" | "empty" | "hidden" | "unmatched" | "offline" | "cancelled" | "busy" };

/** One rule for matching and for accepting a browser's catalog numbers. */
const eligible = (sql: Queryable) => sql`
    select s.external_id as app, c.game_id as id
    from ${sureIds(sql, "steam")} s
    left join foldings f on f.game_id = s.game_id
    join catalog c on c.game_id = coalesce(f.main_game_id, s.game_id)
    where (f.kind is null or f.kind = 'port') and not c.erotic and not (c.type_id = any(${ADDON_TYPES}::int[]))`;

export async function eligibleSteam(sql: Queryable, ids: number[]) {
  const [row] = await sql<[{ count: number }]>`
    select count(distinct id)::int as count from (${eligible(sql)}) matches join unnest(${ids}::int[]) wanted(id) using (id)`;
  return row.count === ids.length;
}

/** Only public catalog data. Steam's answer never goes to SQL. */
export async function steamCatalog(sql: Queryable) {
  const links = await sql<{ id: number; app: string }[]>`select * from (${eligible(sql)}) matches`;
  // external_ids_one_verified makes each verified app unambiguous.
  return new Map(links.map(({ app, id }) => [Number(app), id]));
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const unsigned = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
const broken = { status: "offline" } as const;

export function matchLibrary(answer: unknown, catalog: ReadonlyMap<number, number>): Library {
  if (!record(answer) || "error" in answer || !record(answer.response)) return broken;
  const { response } = answer;
  if ("error" in response) return broken;
  if (!Object.keys(response).length) return { status: "private" };
  const { game_count: count, games = [] } = response;
  if (!Array.isArray(games) || count !== games.length || games.length > 50_000) return broken;
  if (!games.length) return { status: "empty" };
  return playedGames(games, catalog);
}

function playedGames(games: unknown[], catalog: ReadonlyMap<number, number>): Library {
  const seen = new Set<number>();
  const played = new Map<number, Played>();
  let visible = false;
  for (const game of games) {
    if (!record(game)) return broken;
    const { appid, playtime_forever: minutes = 0 } = game;
    if (!unsigned(appid) || !appid || seen.has(appid) || !unsigned(minutes)) return broken;
    seen.add(appid);
    if (!minutes) continue;
    visible = true;
    const id = catalog.get(appid);
    if (!id) continue;
    const other = played.get(id);
    if (other) other.minutes += minutes;
    else played.set(id, { id, minutes });
  }
  if (!visible) return { status: "hidden" };
  if (!played.size) return { status: "unmatched" };
  return { status: "played", games: [...played.values()].sort((a, b) => b.minutes - a.minutes) };
}
