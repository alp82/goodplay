import type { Fragment, Queryable } from "../db/client.ts";

/**
 * How many Steam reviews say as much about how well a game is known as one
 * vote or follower on IGDB. Among games with both, half have fewer than 70 per
 * vote and a quarter more than 190. The high end keeps console games in view.
 */
const STEAM_REVIEWS_PER_IGDB_VOTE = 200;

/** Each source's votes for a game, as `v` for the popularity. */
export const countVotes = (sql: Queryable, votes: Fragment): Fragment => sql`
  select game_id,
    (sum(vote_count) filter (where source = 'igdb'))::int as igdb,
    (sum(vote_count) filter (where source = 'steam'))::int as steam
  from ${votes} votes group by game_id`;

/** How well the game `g` with the votes `v` is known. */
export const popularityOf = (sql: Queryable): Fragment => sql`
  greatest(g.hypes + coalesce(v.igdb, 0), coalesce(v.steam, 0) / ${STEAM_REVIEWS_PER_IGDB_VOTE})`;
