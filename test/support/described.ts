import type { Database } from "../../core/db/client.ts";
import { FEEL_DEFINITION, JUDGED, type Judged, KINDS, writeFeel } from "./feel.ts";
import { anyTraits, REAL_LIST } from "./real-list.ts";

const KIND = Object.values(KINDS);
/** Some games have no cover, as in the real catalog. */
const WITHOUT_COVER = 7;
/** The game whose page stands in front of a wide picture. */
export const WITH_SCENE = 2;

/** The short list, and every trait of the real one that it lacks. */
const LIST = {
  ...REAL_LIST,
  version: "0.0.4-described",
  groups: REAL_LIST.groups.map((group) => {
    const own: { key: string }[] = FEEL_DEFINITION.groups.find(({ key }) => key === group.key)?.traits ?? [];
    return { ...group, traits: [...own, ...group.traits.filter(({ key }) => !own.some((trait) => trait.key === key))] };
  }),
};
const SHORT = new Set(FEEL_DEFINITION.groups.flatMap(({ key, traits }) => traits.map((trait) => `${key}.${trait.key}`)));

/** A little more or less of everything, so that no two games of a kind are the same. */
const varied = (traits: Judged["traits"], index: number): Judged["traits"] =>
  Object.fromEntries(Object.entries(traits).map(([address, value], at) => [address, typeof value === "number" ? Math.min(10, Math.max(1, value + ((index * 5 + at * 7) % 3) - 1)) : value]));

/** What only the long list knows is there by chance. A riddle needs that many words. */
const more = (igdb: number): Judged["traits"] => Object.fromEntries(Object.entries(anyTraits(igdb)).filter(([address]) => !SHORT.has(address)));

/**
 * Gives the made-up catalog what only the real one has: covers, a wide picture,
 * and for every game a fingerprint with words that people know. Without it there
 * are no riddles and the walls are bare. The pictures exist nowhere: the browser
 * tests draw them.
 */
export async function describeCatalog(sql: Database): Promise<void> {
  const games = await sql<{ igdb: number }[]>`select igdb_id as igdb from games join catalog on game_id = id order by popularity desc, game_id`;
  await writeFeel(sql, Object.fromEntries(games.map(({ igdb }, index): [number, Judged] => {
    const { traits, unknown = [] } = JUDGED[igdb] ?? { traits: varied(KIND[index % KIND.length]!, index) };
    return [igdb, { unknown, traits: { ...more(igdb), ...traits } }];
  })), LIST);
  await sql`update games set cover_image_id = 'madeup' || igdb_id where igdb_id % ${WITHOUT_COVER} <> 0`;
  await sql`update catalog set cover_image_id = games.cover_image_id from games where games.id = game_id`;
  await sql`update games set scene_image_id = 'madeupscene', scene_kind = 'banner', scene_width = 1920, scene_height = 620 where igdb_id = ${WITH_SCENE}`;
}
