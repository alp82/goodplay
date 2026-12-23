import type { Fragment, Queryable } from "../db/client.ts";
import { entryOf, votingSources } from "../sources.ts";

/** Sources whose votes also say how well a game is known, each with how many of them are worth one on IGDB. */
const ELSEWHERE = votingSources.flatMap((source) => {
  const votes = entryOf(source).votes?.perIgdbVote;
  return votes === undefined ? [] : [{ source, votes }];
});

/** The votes for a game on IGDB, and as many as those of the other sources are worth, as `v` for the popularity. */
export const countVotes = (sql: Queryable, votes: Fragment): Fragment => sql`
  select game_id,
    (sum(vote_count) filter (where source = 'igdb'))::int as igdb,
    greatest(${ELSEWHERE.map(({ source, votes: each }, index) => sql`${index === 0 ? sql`` : sql`,`} (sum(vote_count) filter (where source = ${source}))::int / ${each}::int`)}) as elsewhere
  from ${votes} votes group by game_id`;

/** How well the game `g` with the votes `v` is known. */
export const popularityOf = (sql: Queryable): Fragment => sql`
  greatest(g.hypes + coalesce(v.igdb, 0), coalesce(v.elsewhere, 0))`;
