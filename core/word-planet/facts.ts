import type { Queryable } from "../db/client.ts";
import type { Known } from "./strength.ts";

const AT_ONCE = 2_000;

/** What the order of games goes by, in the order of `ids`. */
export async function readKnown(sql: Queryable, ids: number[]): Promise<Known[]> {
  const words = new Map((await sql<{ id: number; name: string }[]>`select id, name from terms where kind = 'keyword'`).map(({ id, name }) => [id, name]));
  const known = new Map<number, Known>();
  for (let from = 0; from < ids.length; from += AT_ONCE) {
    const rows = await sql<{ id: number; name: string; summary: string | null; keywords: number[] | null; series: number | null; franchise: number | null; popularity: number | null; combined: number | null }[]>`
      select g.id, g.name, g.summary, g.keyword_ids as keywords, g.series_ids[1] as series, g.franchise_ids[1] as franchise, c.popularity, c.combined
      from games g left join catalog c on c.game_id = g.id where g.id = any(${ids.slice(from, from + AT_ONCE)}::int[])`;
    for (const { id, name, summary, keywords, series, franchise, popularity, combined } of rows) {
      known.set(id, {
        id, name, combined, summary: summary ?? "", keywords: (keywords ?? []).map((key) => words.get(key) ?? ""), popularity: popularity ?? 0,
        series: series !== null ? `s${series}` : franchise !== null ? `f${franchise}` : null,
      });
    }
  }
  return ids.map((id) => known.get(id) ?? { id, name: "", summary: "", keywords: [], series: `g${id}`, popularity: 0, combined: null });
}
