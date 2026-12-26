import { isFromCollector, MAGAZINE_ITEMS } from "../critics/index.ts";
import type { Transaction } from "../db/client.ts";
import { count, Doubt, tooMany } from "../doubt.ts";
import type { Row } from "./client.ts";
import { idOf } from "./items.ts";
import { isAllowedUrl } from "./links.ts";

/** OpenCritic, Metacritic, GameRankings, CriticDB and Kritikanstvo, as the place where somebody found a score. */
const COLLECTORS = ["Q21039459", "Q150248", "Q40160", "Q131917281", "Q117190337"];
/** An answer that lacks more of the known reviews than this is more likely broken than right. */
const MAX_LOST_REVIEWS = 0.2;

/**
 * The scores that our magazines gave, for all games at once. Wikidata has the
 * numbers of collectors too. The question names who we want to hear, and leaves
 * out what was found at a collector, so those never leave Wikidata.
 */
export const REVIEWS_QUERY = `SELECT ?statement ?item ?by ?score ?url WHERE {
  VALUES ?by { ${[...MAGAZINE_ITEMS.keys()].map((id) => `wd:${id}`).join(" ")} }
  ?statement pq:P447 ?by ; ps:P444 ?score ; wikibase:rank ?rank .
  ?item p:P444 ?statement .
  FILTER(?rank != wikibase:DeprecatedRank)
  FILTER NOT EXISTS { VALUES ?collector { ${COLLECTORS.map((id) => `wd:${id}`).join(" ")} } ?statement prov:wasDerivedFrom/pr:P248 ?collector }
  OPTIONAL { ?statement prov:wasDerivedFrom/pr:P854 ?url }
}`;

interface ItemReview {
  item: string;
  position: number;
  reviewer: string;
  score: string;
  url: string | null;
}

export function readItemReviews(rows: Row[]): ItemReview[] {
  const rejected = new Set(rows.filter((row) => isFromCollector(row.url?.value ?? "") || isFromCollector(row.score?.value ?? ""))
    .map((row) => row.statement?.value));
  const said = rows.flatMap((row) => {
    const [item, reviewer] = [idOf(row.item?.value), MAGAZINE_ITEMS.get(idOf(row.by?.value) ?? "")];
    const [score, url] = [row.score?.value.trim(), row.url?.value];
    if (!item || !reviewer || !score || !row.statement || rejected.has(row.statement.value)) return [];
    return [{ item, reviewer, score, url: url && isAllowedUrl(url) ? url : null }];
  });
  return [...Map.groupBy(said, ({ item }) => item).values()].flatMap((own) => {
    // A statement with two references comes twice. In a fixed order, so that the same answer changes nothing.
    const unique = new Map(own.toSorted((a, b) => (`${a.reviewer} ${a.score} ${a.url}` < `${b.reviewer} ${b.score} ${b.url}` ? -1 : 1)).map((review) => [`${review.reviewer} ${review.score}`, review]));
    return [...unique.values()].map((review, position) => ({ ...review, position }));
  });
}

/** Replaces all reviews by those of the answer, and returns how many there are now. Items that aren't on our list are left out. */
export async function storeItemReviews(tx: Transaction, reviews: ItemReview[], trust: boolean): Promise<number> {
  const before = await tx`delete from wikidata_reviews`;
  const stored = await tx`
    insert into wikidata_reviews (item, position, reviewer, score, url)
    select r.* from jsonb_to_recordset(${tx.json(reviews as never)}) as r(item text, position smallint, reviewer text, score text, url text)
    join wikidata_items using (item)`;
  if (!trust && tooMany(before.count - stored.count, before.count, MAX_LOST_REVIEWS)) {
    throw new Doubt(`Of ${count(before.count)} reviews by magazines Wikidata sent only ${count(stored.count)}. That is too few to believe, so all are kept.`);
  }
  return stored.count;
}
