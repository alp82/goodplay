import type { Fragment, Queryable } from "../db/client.ts";
import { ONE_YEAR } from "../scoring/votes.ts";
import { SOURCES } from "../sources.ts";
import { inShort, readScores } from "./scores.ts";

/** One review as a source has it. */
export interface StoredReview {
  reviewer: string;
  score: string;
  url: string | null;
}

/** What one magazine thinks of a game. */
export interface Critic {
  name: string;
  /** As the magazine gave it, on its own scale: "8.4/10". */
  score: string;
  /** From 0 to 100. The average when it gave several. */
  value: number;
  /** Where its review can be read. */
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
      const scores = said.flatMap(({ score }) => readScores(score));
      critics.set(key, { name: said[0]!.reviewer, score: inShort(scores), value: scores.reduce((sum, { value }) => sum + value, 0) / scores.length, url });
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
  /** The item is that of a port, which counts for its main game. */
  ofPort: boolean;
  origin: "wikipedia" | "wikidata";
  /** The article with the table. */
  title: string | null;
}

/**
 * Every review of the games that this condition on `external_ids` leaves,
 * through the item that a game surely is. Those of a port that is the same game
 * belong to its main game, unless it came late.
 */
export const reviewsOf = (sql: Queryable, which: Fragment): Fragment => sql`
  select coalesce(port.main_game_id, e.game_id) as "gameId", port.main_game_id is not null as "ofPort", e.external_id as item, r.origin, r.title, r.reviewer, r.score, r.url
  from external_ids e
  join games g on g.id = e.game_id and g.removed_at is null
  left join lateral (
    select f.main_game_id from foldings f join games main on main.id = f.main_game_id
    where f.game_id = g.id and f.kind = 'port' and (abs(g.first_release_date - main.first_release_date) > ${ONE_YEAR}) is not true
  ) port on true
  join wikidata_items i on i.item = e.external_id
  join lateral (
    select 'wikipedia' as origin, a.title, w.reviewer, w.score, w.url, w.position
    from wikipedia_articles a join wikipedia_reviews w using (page_id) where a.item = e.external_id
    union all
    select 'wikidata', null, d.reviewer, d.score, d.url, d.position from wikidata_reviews d where d.item = e.external_id
  ) r on true
  where e.source = 'wikidata' and e.decision = 'verified' and ${which}
    and (extract(year from g.first_release_date) - i.release_year > ${MOST_YEARS_LATER}) is not true
  order by 1, port.main_game_id nulls first, e.external_id, r.origin desc, r.title, r.position`;

interface CriticList {
  critics: Critic[];
  reviews: GameReview[];
}

/** So many critics count for a score. */
const ENOUGH = SOURCES.wikipedia.votes.critics.minimumVotes;

/**
 * The critics of one game. It and its ports can each have an item, and only one
 * is heard, because two in one list would mix two versions. A port with an
 * article of its own can be quite another game, as Call of Duty 4 was on the
 * Nintendo DS. So it is heard only where the game itself has too few critics.
 */
export function heardList(reviews: GameReview[]): CriticList {
  const own = longestList(reviews.filter(({ ofPort }) => !ofPort));
  return own.critics.length >= ENOUGH ? own : longestList(reviews);
}

function longestList(reviews: GameReview[]): CriticList {
  return [...Map.groupBy(reviews, ({ item }) => item).values()].reduce<CriticList>((longest, own) => {
    // Wikipedia's table first, because it is the longer one and more people look after it.
    const critics = criticsOf((["wikipedia", "wikidata"] as const).map((origin) => own.filter((review) => review.origin === origin)));
    return critics.length > longest.critics.length ? { critics, reviews: own } : longest;
  }, { critics: [], reviews: [] });
}

/** Where a reader finds the table or the statement itself. */
export const sourcePage = ({ title, item }: Pick<GameReview, "title" | "item">): string =>
  title === null
    ? SOURCES.wikidata.matches.page(item)
    : `${SOURCES.wikipedia.url}wiki/${encodeURIComponent(title.replaceAll(" ", "_")).replaceAll("%2F", "/").replaceAll("%3A", ":")}`;

export interface Critics {
  /** Those with a review to read come first. */
  said: Critic[];
  /** Who collected them, for the credit. */
  from: { name: string; url: string }[];
}

/** What single critics said about a game: the same ones whose average is its score from Wikipedia. */
export async function readCritics(sql: Queryable, gameId: number): Promise<Critics> {
  const entries = sql`select ${gameId}::int union all select game_id from foldings where main_game_id = ${gameId} and kind = 'port'`;
  const found = await sql<GameReview[]>`${reviewsOf(sql, sql`e.game_id in (${entries})`)}`;
  const { critics, reviews } = heardList(found.filter((review) => review.gameId === gameId));
  const pages = new Map(reviews.map((review) => [(review.title === null ? SOURCES.wikidata : SOURCES.wikipedia).title, sourcePage(review)]));
  return {
    said: critics.toSorted((a, b) => Number(b.url !== null) - Number(a.url !== null) || a.name.localeCompare(b.name)),
    from: [...pages].map(([name, url]) => ({ name, url })),
  };
}
