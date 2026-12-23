import { normalizeName } from "../catalog/names.ts";
import type { Database } from "../db/client.ts";
import { GAME_TYPE } from "../igdb/terms.ts";
import { countsForMain, sureIds } from "../matching/counts.ts";
import type { FamousGame, FamousKind } from "./lists.ts";

/** The types of IGDB that fit each kind. What one source calls a remaster, another calls an expanded game. */
const TYPES: Record<Exclude<FamousKind, "addon">, number[]> = {
  game: [GAME_TYPE.main, GAME_TYPE.standaloneExpansion, GAME_TYPE.expandedGame, GAME_TYPE.port, GAME_TYPE.fork],
  remake: [GAME_TYPE.remake, GAME_TYPE.remaster],
  remaster: [GAME_TYPE.remaster, GAME_TYPE.remake, GAME_TYPE.expandedGame],
  expanded: [GAME_TYPE.expandedGame, GAME_TYPE.remaster, GAME_TYPE.port, GAME_TYPE.bundle, GAME_TYPE.standaloneExpansion],
  bundle: [GAME_TYPE.bundle, GAME_TYPE.main, GAME_TYPE.remaster],
  mod: [GAME_TYPE.mod, GAME_TYPE.main, GAME_TYPE.fork],
};

export interface Miss {
  what: string;
  why: string;
}

interface Named {
  normalized: string;
  gameId: number;
  kind: "name" | "alternative" | "folded";
  year: number | null;
  typeId: number;
  cover: boolean;
  steamApps: string[];
}

/** Which of the famous games are not in the catalog as they should be, and what is wrong with each. */
export async function missingGames(sql: Database, games: FamousGame[]): Promise<Miss[]> {
  const wanted = [...new Set(games.map((game) => normalizeName(game.name)))];
  const named = await sql<Named[]>`
    select s.normalized, s.game_id as "gameId", s.kind, c.release_year as year, c.type_id as "typeId",
      c.cover_image_id is not null as cover,
      array(
        select e.external_id from (
          select c.game_id union all select f.game_id from foldings f where f.main_game_id = c.game_id and ${countsForMain(sql, sql`f.kind`, sql`'steam'`)}
        ) own join ${sureIds(sql, "steam")} e using (game_id)) as "steamApps"
    from search_names s join catalog c using (game_id)
    where s.normalized = any(${wanted}::text[])`;
  const byName = Map.groupBy(named, (row) => row.normalized);
  return games.flatMap((game) => {
    const why = whatIsWrong(game, byName.get(normalizeName(game.name)) ?? []);
    return why ? [{ what: `${game.name} (${game.year})`, why }] : [];
  });
}

/** Null when one of the games with that name is all the list says. Otherwise the fault of the one that comes closest. */
function whatIsWrong(game: FamousGame, named: Named[]): string | null {
  if (game.kind === "addon") {
    // It leads to a game that is called something else.
    if (named.some((row) => row.kind !== "name")) return null;
    return named.length > 0 ? "has a page of its own, though it is an add-on" : "nobody finds it by its name";
  }
  const own = named.filter((row) => row.kind !== "folded");
  if (own.length === 0) return named.length > 0 ? "has no page of its own" : "there is no game with this name";
  const tests: [(row: Named) => boolean, (row: Named) => string][] = [
    [(row) => row.year === game.year, (row) => `came out in ${row.year ?? "an unknown year"} here`],
    [(row) => TYPES[game.kind as keyof typeof TYPES].includes(row.typeId), (row) => `is of type ${row.typeId} here, not a ${game.kind}`],
    [(row) => game.steamApp === null || row.steamApps.includes(game.steamApp), (row) => `has Steam app ${row.steamApps.join(", ") || "none"} here, not ${game.steamApp}`],
    [(row) => row.cover, () => "has no cover"],
  ];
  let left = own;
  for (const [test, fault] of tests) {
    const passing = left.filter(test);
    if (passing.length === 0) return fault(left[0]!);
    left = passing;
  }
  return null;
}
