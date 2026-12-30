import { sql } from "../database.server.ts";
import { atlasOf } from "../feel/atlas.server.ts";
import type { Route } from "./+types/atlas";

/** Only that game's public traits. A person's marks stay on the page. */
export async function loader({ params }: Route.LoaderArgs) {
  const id = Number(params.id);
  if (!/^[1-9]\d{0,9}$/.test(params.id) || id > 2_147_483_647) throw new Response(null, { status: 404 });
  return { words: await atlasOf(sql, id) };
}
