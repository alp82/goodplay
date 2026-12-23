import type { Fragment, Queryable } from "../db/client.ts";
import { readScores } from "./scores.ts";

/** One review as a source has it. */
export interface StoredReview {
  reviewer: string;
  score: string;
  url: string | null;
}

/** What one magazine thinks of a game. */
export interface Critic {
  name: string;
  /** As the magazine gave them. More than one when several people or versions got a score of their own. */
  scores: string[];
  /** All of them together, from 0 to 100. */
  value: number;
  url: string | null;
}

/** "PC Gamer (US)" and "PC Gamer" are two editions, but "GameZone" and "Game Zone" are one magazine. */
const keyOf = (name: string) => name.toLowerCase().replace(/^the /, "").replace(/[^\p{L}\p{N}+]/gu, "");

/** One entry for each magazine whose score can be read. The first source that knows a magazine is heard, and the others only lend a link. */
export function criticsOf(sources: StoredReview[][]): Critic[] {
  const critics = new Map<string, Critic>();
  for (const reviews of sources) {
    const own = Map.groupBy(reviews.filter(({ score }) => readScores(score).length > 0), ({ reviewer }) => keyOf(reviewer));
    for (const [key, said] of own) {
      const url = said.find((review) => review.url)?.url ?? null;
      const known = critics.get(key);
      if (known) {
        known.url ??= url;
        continue;
      }
      const values = said.flatMap(({ score }) => readScores(score));
      critics.set(key, {
        name: said[0]!.reviewer,
        scores: [...new Set(said.map(({ score }) => score))],
        value: values.reduce((sum, value) => sum + value, 0) / values.length,
        url,
      });
    }
  }
  return [...critics.values()];
}

/**
 * Years between what critics wrote about and the first release of our game.
 * With more, our game is a later one of the same name, and somebody gave it the
 * item of the first.
 */
const MOST_YEARS_LATER = 2;

export interface GameReview extends StoredReview {
  gameId: number;
  item: string;
  origin: "wikipedia" | "wikidata";
  /** The article with the table. */
  title: string | null;
}

/** Every review of the games that this condition on `external_ids` leaves, through the item that a game surely is. */
export const reviewsOf = (sql: Queryable, which: Fragment): Fragment => sql`
  select e.game_id as "gameId", e.external_id as item, r.origin, r.title, r.reviewer, r.score, r.url
  from external_ids e
  join games g on g.id = e.game_id and g.removed_at is null
  join wikidata_items i on i.item = e.external_id
  join lateral (
    select 'wikipedia' as origin, a.title, w.reviewer, w.score, w.url, w.position
    from wikipedia_articles a join wikipedia_reviews w using (page_id) where a.item = e.external_id
    union all
    select 'wikidata', null, d.reviewer, d.score, d.url, d.position from wikidata_reviews d where d.item = e.external_id
  ) r on true
  where e.source = 'wikidata' and e.decision = 'verified' and ${which}
    and (extract(year from g.first_release_date) - i.release_year > ${MOST_YEARS_LATER}) is not true
  order by e.game_id, r.origin desc, r.title, r.position`;

/** Wikipedia's table first, because it is the longer one and more people look after it. */
export const bySource = (reviews: GameReview[]): StoredReview[][] =>
  (["wikipedia", "wikidata"] as const).map((origin) => reviews.filter((review) => review.origin === origin));

/** What single critics said about a game, those with a review to read first. */
export async function readCritics(sql: Queryable, gameId: number): Promise<Critic[]> {
  const reviews = await sql<GameReview[]>`${reviewsOf(sql, sql`e.game_id = ${gameId}`)}`;
  return criticsOf(bySource([...reviews])).toSorted((a, b) => Number(b.url !== null) - Number(a.url !== null) || a.name.localeCompare(b.name));
}
