import { ADDON_TYPES } from "../catalog/foldings.ts";
import type { Queryable } from "../db/client.ts";
import { sureIds } from "../matching/counts.ts";

interface Cover {
  id: number;
  name: string;
  coverImageId: string | null;
}

export type Played = Cover & { minutes: number };
export type Library = { status: "played"; games: Played[] } | { status: "private" | "empty" | "hidden" | "unmatched" | "offline" | "cancelled" | "busy" };

/** Only public catalog data. No library, even as a list of ids, goes to SQL. */
export async function steamCatalog(sql: Queryable) {
  const links = await sql<(Cover & { app: string })[]>`
    select s.external_id as app, c.game_id as id, c.name, c.cover_image_id as "coverImageId"
    from ${sureIds(sql, "steam")} s
    left join foldings f on f.game_id = s.game_id
    join catalog c on c.game_id = coalesce(f.main_game_id, s.game_id)
    where (f.kind is null or f.kind = 'port') and not c.erotic and not (c.type_id = any(${ADDON_TYPES}::int[]))`;
  // external_ids_one_verified makes each verified app unambiguous.
  return new Map(links.map(({ app, ...cover }) => [Number(app), cover]));
}

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const unsigned = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 0xffff_ffff;
const broken = { status: "offline" } as const;

export function matchLibrary(answer: unknown, catalog: ReadonlyMap<number, Cover>): Library {
  if (!record(answer) || "error" in answer || !record(answer.response)) return broken;
  const { response } = answer;
  if ("error" in response) return broken;
  if (!Object.keys(response).length) return { status: "private" };
  const { game_count: count, games = [] } = response;
  if (!Array.isArray(games) || count !== games.length || games.length > 50_000) return broken;
  if (!games.length) return { status: "empty" };
  return playedGames(games, catalog);
}

function playedGames(games: unknown[], catalog: ReadonlyMap<number, Cover>): Library {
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
    const cover = catalog.get(appid);
    if (!cover) continue;
    const other = played.get(cover.id);
    if (other) other.minutes += minutes;
    else played.set(cover.id, { ...cover, minutes });
  }
  if (!visible) return { status: "hidden" };
  if (!played.size) return { status: "unmatched" };
  return { status: "played", games: [...played.values()].sort((a, b) => b.minutes - a.minutes) };
}
