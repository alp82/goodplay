import { readFeel } from "../../core/feel/memory.ts";
import { sql } from "../database.server";
import { inOwnTitles } from "../titles.server.ts";
import type { Route } from "./+types/feel-games";

const MOST = 5;
const A_LOT = 8;

interface KnownGame {
  id: number;
  name: string;
  slug: string;
  coverImageId: string;
}

/** The best known games that have a lot of something, without the one that somebody is looking at. */
export async function loader({ url }: Route.LoaderArgs) {
  const key = url.searchParams.get("key") ?? "";
  const without = Number(url.searchParams.get("without"));
  const prints = (await readFeel(sql))?.prints;
  const column = prints?.column.get(key);
  if (!prints || column === undefined) return { key, games: [] };
  const ids = prints.gameIds.filter((id, row) => id !== without && (prints.value(row, column) ?? 0) >= A_LOT);
  const games = await sql<KnownGame[]>`
    select c.game_id as id, c.name, c.slug, c.cover_image_id as "coverImageId" from catalog c
    where c.game_id = any(${ids}::int[]) and c.cover_image_id is not null and not c.erotic order by c.popularity desc, c.game_id limit ${MOST}`;
  return { key, games: await inOwnTitles([...games]) };
}
