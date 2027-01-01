import { PAGE_SIZE } from "../../core/catalog/query.ts";
import type { Database } from "../../core/db/client.ts";
import { readAllowed, readFeelQuery } from "../../core/feel/index.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { entriesOf } from "./atlas.server.ts";
import { judgedAs } from "./judged.server.ts";

const catalog = readFeelQuery(new URLSearchParams());

/** One row per judged game, with the same eligible editions as the default catalog.
 * Every selected trait must be known, and at least as strong as on the game we opened. */
export async function atlasMatches(sql: Database, id: number, keys: string[], page: number) {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const { prints } = feel;
  const own = prints.row.get((await judgedAs(sql, [id]))(id));
  if (own === undefined) return null;
  const wanted = entriesOf(prints, own).filter(({ key }) => keys.includes(key));
  if (wanted.length !== keys.length) return null;

  const eligible = await readAllowed(sql, feel, catalog);
  const hits: { id: number; popularity: number; own: boolean }[] = [];
  let known = 0;
  games: for (const [row, game] of eligible) {
    let fits = true;
    for (const { col, value } of wanted) {
      const other = prints.value(row, col);
      if (other === null) continue games;
      if (other < value) fits = false;
    }
    known++;
    if (fits) hits.push({ id: game.id, popularity: game.popularity, own: row === own });
  }

  hits.sort((a, b) => Number(b.own) - Number(a.own) || b.popularity - a.popularity || a.id - b.id);
  const start = page * PAGE_SIZE;
  const ids = hits.slice(start, start + PAGE_SIZE).map((game) => game.id);
  if (!ids.length && page !== 0) return null;
  const games = await sql<{ id: number; name: string; slug: string; cover: string | null }[]>`
    select c.game_id as id, c.name, c.slug, c.cover_image_id as cover
    from unnest(${ids}::int[]) with ordinality as requested(id, position)
    join catalog c on c.game_id = requested.id
    where not c.erotic order by requested.position`;
  return { known, count: hits.length, games };
}

export type AtlasMatches = NonNullable<Awaited<ReturnType<typeof atlasMatches>>>;
