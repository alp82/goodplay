import type { Queryable, Transaction } from "../db/client.ts";
import { count, Doubt, tooMany } from "../doubt.ts";
import { sureIds } from "../matching/counts.ts";
import { AWARDS } from "./award-list.ts";
import type { Row } from "./client.ts";
import { idOf } from "./items.ts";

/** Those for the whole game come first, then the others in the order of the list. */
const KNOWN = new Map(
  Object.entries(AWARDS).flatMap(([by, own], giver) =>
    Object.entries(own).map(([id, what], place) => [id, { by, what, isMain: place === 0, rank: (place === 0 ? 0 : 1e6) + giver * 1e3 + place }] as const),
  ),
);
/** An answer that lacks more of the known awards than this is more likely broken than right. */
const MAX_LOST_AWARDS = 0.2;
/** Years. Unfinished games win at festivals, but an award from long before belongs to another game of that name. */
const MOST_YEARS_EARLY = 5;
/** One row beside the cover, and three on a phone. */
const SHOWN = 6;

/** Who won our awards, for all games at once. */
export const AWARDS_QUERY = `SELECT ?item ?award ?date WHERE {
  VALUES ?award { ${[...KNOWN.keys()].map((id) => `wd:${id}`).join(" ")} }
  ?statement ps:P166 ?award ; pq:P585 ?date ; wikibase:rank ?rank .
  ?item p:P166 ?statement .
  FILTER(?rank != wikibase:DeprecatedRank)
}`;

interface ItemAward {
  item: string;
  award: string;
  year: number;
}

export function readItemAwards(rows: Row[]): ItemAward[] {
  const won = rows.flatMap((row): ItemAward[] => {
    const [item, award, year] = [idOf(row.item?.value), idOf(row.award?.value), Number(/^(\d{4})-/.exec(row.date?.value ?? "")?.[1])];
    return item && award && KNOWN.has(award) && year ? [{ item, award, year }] : [];
  });
  return [...new Map(won.map((award) => [Object.values(award).join(" "), award])).values()];
}

/** Replaces all awards by those of the answer, and returns how many there are now. People win them too, so items that aren't on our list are left out. */
export async function storeItemAwards(tx: Transaction, awards: ItemAward[], trust: boolean): Promise<number> {
  const before = await tx`delete from wikidata_awards`;
  const stored = await tx`
    insert into wikidata_awards (item, award, year)
    select r.* from jsonb_to_recordset(${tx.json(awards as never)}) as r(item text, award text, year smallint) join wikidata_items using (item)`;
  if (!trust && tooMany(before.count - stored.count, before.count, MAX_LOST_AWARDS)) {
    throw new Doubt(`Of ${count(before.count)} awards Wikidata sent only ${count(stored.count)}. That is too few to believe, so all are kept.`);
  }
  return stored.count;
}

export interface Awards {
  /** The best known ones. */
  won: { what: string; by: string; year: number }[];
  more: number;
  /** Where all of them stand. */
  url: string;
}

/** What a game won, under any of its entries. Null when we know of nothing. */
export async function readAwards(sql: Queryable, gameId: number, entries: number[]): Promise<Awards | null> {
  const rows = await sql<ItemAward[]>`
    select distinct a.item, a.award, a.year from ${sureIds(sql, "wikidata")} e
    join wikidata_awards a on a.item = e.external_id
    join catalog c on c.game_id = ${gameId}
    where e.game_id = any(${entries}::int[])
      and (extract(year from c.release_date) - a.year > ${MOST_YEARS_EARLY}) is not true
    order by a.year desc`;
  const won = rows.flatMap(({ award, year }) => {
    const known = KNOWN.get(award);
    return known ? [{ ...known, year }] : [];
  });
  // A game is the best of one year only. Where Wikidata has two for it, one is the year of the game.
  const each = [...new Map(won.toReversed().map((award) => [`${award.rank} ${award.isMain ? "" : award.year}`, award])).values()];
  if (each.length === 0) return null;
  const best = each.toSorted((a, b) => a.rank - b.rank || b.year - a.year).slice(0, SHOWN);
  return { won: best.map(({ what, by, year }) => ({ what, by, year })), more: each.length - best.length, url: `https://www.wikidata.org/wiki/${rows[0]!.item}#P166` };
}
