import type { Database } from "../../core/db/client.ts";

/** A port or a remake can hang on the wall with the fingerprint of another version. This says whose it is, for each of these games. */
export async function judgedAs(sql: Database, ids: number[]): Promise<(id: number) => number> {
  const families = await sql<{ id: number; judged: number }[]>`
    select game_id as id, judged_game_id as judged from fingerprint_families where game_id = any(${ids}::int[])`;
  const judged = new Map(families.map((family) => [family.id, family.judged]));
  return (id) => judged.get(id) ?? id;
}
