import type { IgdbClient } from "./client.ts";
import { assertGameShape, GAME_FIELDS, type IgdbGame } from "./shapes.ts";
import { GAME_MODE, GAME_TYPE, GENRE, LANGUAGE_SUPPORT, PLATFORM_TYPE, SHOP_WORDS, TERM_ENDPOINTS, termFields, WII_U } from "./terms.ts";

export interface CheckResult {
  name: string;
  ok: boolean;
  detail: string;
}

/**
 * Asks the real IGDB the questions that its documentation leaves open, in
 * about 30 requests and without storing anything.
 */
export async function checkIgdb(client: IgdbClient): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  const check = async (name: string, work: () => Promise<{ ok: boolean; detail: string }>) => {
    try {
      results.push({ name, ...(await work()) });
    } catch (error) {
      results.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) });
    }
  };

  await check("Credentials and game count", async () => {
    const [games, rated, reviewed, highest] = await Promise.all([
      client.count("games"),
      client.count("games", "rating_count > 0"),
      client.count("games", "aggregated_rating_count > 0"),
      client.highestId("games"),
    ]);
    return {
      ok: games > 0,
      detail: `${games} games, highest id ${highest}, ${rated} rated by users, ${reviewed} by critics`,
    };
  });

  for (const term of TERM_ENDPOINTS) {
    await check(`Vocabulary: ${term.endpoint}`, async () => {
      const rows = await client.query<Record<string, unknown>>(
        term.endpoint,
        `fields ${termFields(term)}; sort id asc; limit 500;`,
      );
      const named = rows.every((row) => typeof row[term.name] === "string");
      const sample = rows.slice(0, 15).map((row) => `${String(row.id)}=${String(row[term.name])}`).join(", ");
      const expected = EXPECTED_NAMES[term.endpoint];
      const wrong = Object.entries(expected ?? {}).filter(
        ([id, pattern]) => !pattern.test(String(rows.find((row) => row.id === Number(id))?.[term.name] ?? "")),
      );
      return {
        ok: rows.length > 0 && named && wrong.length === 0,
        detail: wrong.length > 0 ? `unexpected meaning of id ${wrong.map(([id]) => id).join(", ")}: ${sample}` : sample,
      };
    });
  }

  await check("A full page of 500 games with everything expanded", async () => {
    const start = performance.now();
    const games = await client.query<IgdbGame>(
      "games",
      `fields ${GAME_FIELDS}; where id >= 1000 & id < 1500; sort id asc; limit 500;`,
    );
    games.forEach(assertGameShape);
    const seconds = ((performance.now() - start) / 1000).toFixed(1);
    const megabytes = (JSON.stringify(games).length / 1e6).toFixed(1);
    const filled = (["cover", "release_dates", "involved_companies", "external_games", "websites"] as const)
      .map((field) => `${field} ${games.filter((game) => game[field] !== undefined).length}`)
      .join(", ");
    return { ok: games.length > 0, detail: `${games.length} games in ${seconds} s, ${megabytes} MB. With ${filled}` };
  });

  await check("Steam ids carry a source and a store link", async () => {
    const sources = await client.query<{ id: number; name?: string }>("external_game_sources", "fields name; limit 500;");
    const steam = sources.find((source) => SHOP_WORDS[source.id] === "steam");
    if (!steam?.name?.toLowerCase().includes("steam")) return { ok: false, detail: `The source with Steam's number is called "${steam?.name ?? "nothing"}"` };
    const rows = await client.query<{ id: number; uid?: string; url?: string; platform?: number }>(
      "external_games",
      `fields uid,url,platform; where external_game_source = ${steam.id}; limit 500;`,
    );
    const linked = rows.filter((row) => row.url?.includes(`/app/${row.uid}`)).length;
    return { ok: linked > 0, detail: `Source ${steam.id}: ${linked} of ${rows.length} have a link to the same app` };
  });

  const yesterday = Math.floor(Date.now() / 1000) - 86_400;
  for (const endpoint of ["games", "release_dates", "external_games", "involved_companies", "game_localizations", "collection_memberships", "language_supports", "keywords"]) {
    await check(`Changes by updated_at: ${endpoint}`, async () => {
      const count = await client.count(endpoint, `updated_at >= ${yesterday}`);
      return { ok: true, detail: `${count} changed in the last day` };
    });
  }
  return results;
}

/** Ids the code relies on, with what their name should look like. */
const EXPECTED_NAMES: Record<string, Record<number, RegExp>> = {
  game_types: {
    [GAME_TYPE.main]: /main/i,
    [GAME_TYPE.dlc]: /dlc/i,
    [GAME_TYPE.expansion]: /expansion/i,
    [GAME_TYPE.bundle]: /bundle/i,
    [GAME_TYPE.episode]: /episode/i,
    [GAME_TYPE.season]: /season/i,
    [GAME_TYPE.remake]: /remake/i,
    [GAME_TYPE.remaster]: /remaster/i,
    [GAME_TYPE.port]: /port/i,
    [GAME_TYPE.pack]: /pack/i,
    [GAME_TYPE.update]: /update/i,
  },
  game_statuses: { 6: /cancel/i, 7: /rumou?r/i },
  date_formats: { 0: /D/, 1: /^YYYY-?M+$/, 2: /^YYYY$/, 3: /Q1/, 6: /Q4/, 7: /TBD/ },
  themes: { 42: /erotic/i },
  game_modes: {
    [GAME_MODE.alone]: /single/i,
    [GAME_MODE.multiplayer]: /^multiplayer/i,
    [GAME_MODE.coop]: /co-?op/i,
    [GAME_MODE.splitScreen]: /split/i,
    [GAME_MODE.mmo]: /mmo/i,
    [GAME_MODE.battleRoyale]: /royale/i,
  },
  language_support_types: {
    [LANGUAGE_SUPPORT.voices]: /audio/i,
    [LANGUAGE_SUPPORT.subtitles]: /subtitle/i,
    [LANGUAGE_SUPPORT.interface]: /interface/i,
  },
  age_rating_organizations: { 1: /esrb/i, 2: /pegi/i, 3: /cero/i, 4: /usk/i, 5: /grac/i, 6: /class/i, 7: /acb/i },
  platform_types: { [PLATFORM_TYPE.console]: /console/i, [PLATFORM_TYPE.arcade]: /arcade/i, [PLATFORM_TYPE.portable]: /portable/i },
  platforms: { [WII_U]: /wii u/i },
  genres: {
    [GENRE.fighting]: /fighting/i,
    [GENRE.shooter]: /shooter/i,
    [GENRE.platform]: /platform/i,
    [GENRE.puzzle]: /puzzle/i,
    [GENRE.racing]: /racing/i,
    [GENRE.realTimeStrategy]: /real time/i,
    [GENRE.sport]: /sport/i,
    [GENRE.strategy]: /^strategy/i,
    [GENRE.turnBasedStrategy]: /turn-based/i,
    [GENRE.tactical]: /tactical/i,
    [GENRE.quiz]: /quiz/i,
    [GENRE.cardsAndBoards]: /card/i,
    [GENRE.moba]: /moba/i,
  },
};
