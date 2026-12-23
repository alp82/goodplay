import type { Database } from "../../core/db/client.ts";
import type { TraitValue } from "../../core/fingerprint/answer.ts";
import { JUDGED, type Judged, KINDS, writeFeel } from "./feel.ts";

const KIND = Object.values(KINDS);
/** Those that have a card on /draw. */
const PLACES = ["ship", "farm", "underwater"];
/** Some games have no cover, as in the real catalog. */
const WITHOUT_COVER = 7;
/** The game whose page stands in front of a wide picture. */
export const WITH_SCENE = 2;

/** A little more or less of everything, so that no two games of a kind are the same. */
const varied = (traits: Judged["traits"], index: number): Judged["traits"] =>
  Object.fromEntries(Object.entries(traits).map(([address, value], at): [string, TraitValue] => [address, typeof value === "number" ? Math.min(10, Math.max(1, value + ((index * 5 + at * 7) % 3) - 1)) : value]));

/** Somebody walks around in every game, and somewhere, so that each card on /draw goes with two others. */
const playable = (traits: Judged["traits"], index: number): Judged["traits"] =>
  ({ ...traits, "move.exploring": 8, "world.places": [...new Set([...((traits["world.places"] as string[] | undefined) ?? []), PLACES[index % PLACES.length]!])] });

/**
 * Gives the made-up catalog what only the real one has: covers, a wide picture,
 * and for every game a fingerprint with words that people know. Without it no
 * card can be drawn and the walls are bare. The pictures exist nowhere: the
 * browser tests draw them.
 */
export async function describeCatalog(sql: Database): Promise<void> {
  const games = await sql<{ igdb: number }[]>`select igdb_id as igdb from games join catalog on game_id = id order by popularity desc, game_id`;
  await writeFeel(sql, Object.fromEntries(games.map(({ igdb }, index): [number, Judged] => {
    const known = JUDGED[igdb];
    const traits = known?.traits ?? varied(KIND[index % KIND.length]!, index);
    return [igdb, { unknown: known?.unknown ?? [], traits: playable(traits, index) }];
  })));
  await sql`update games set cover_image_id = 'made-up-' || igdb_id where igdb_id % ${WITHOUT_COVER} <> 0`;
  await sql`update catalog set cover_image_id = games.cover_image_id from games where games.id = game_id`;
  await sql`update games set scene_image_id = 'made-up-scene', scene_kind = 'banner', scene_width = 1920, scene_height = 620 where igdb_id = ${WITH_SCENE}`;
}
