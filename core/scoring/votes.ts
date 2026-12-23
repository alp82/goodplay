import type { Fragment, Queryable, Transaction } from "../db/client.ts";
import { entryOf, votingSources } from "../sources.ts";

const OF_EDITIONS = votingSources.filter((source) => entryOf(source).votes?.ofEditions);

/**
 * Whose votes count for a main game besides its own: all of a port that is the
 * same game, and the Steam reviews of an edition, because Steam often sells a
 * game under nothing but its "Game of the Year Edition". An edition on IGDB is
 * rated by the same people as its game, so those votes stay with the edition.
 * Critics review what comes out: a port of 2008 tells little about a game of 1995.
 */
export const countsForMain = (sql: Queryable, folding: Fragment, source: Fragment): Fragment => sql`
  (${folding} = 'port' or (${folding} = 'edition' and ${source} = any(${OF_EDITIONS}::text[])))`;

/** In days, with a few weeks for a release that slipped. */
export const ONE_YEAR = 400;

/** Every observation that holds right now and is about the right game, under the game it counts for. Steam's of an edition count for both. */
export const heldVotes = (sql: Queryable): Fragment => sql`(
  select o.game_id, o.source, o.audience, o.subject, o.measure, o.raw_value, o.scale_max, o.vote_count, o.url, o.confirmed_at
  from observations o
  where o.ended_at is null and not exists (select from foldings f where f.game_id = o.game_id and f.kind = 'port')
    and not (o.source = 'igdb' and o.audience = 'critics' and exists (select from corrections x where x.game_id = o.game_id and x.critics_elsewhere))
  union all
  select f.main_game_id, o.source, o.audience, o.subject, o.measure, o.raw_value, o.scale_max, o.vote_count, o.url, o.confirmed_at
  from foldings f join observations o on o.game_id = f.game_id
  join games own on own.id = f.game_id join games main on main.id = f.main_game_id
  where o.ended_at is null and ${countsForMain(sql, sql`f.kind`, sql`o.source`)}
    and (o.audience = 'critics' and abs(own.first_release_date - main.first_release_date) > ${ONE_YEAR}) is not true)`;

/** These games, and the main games that their votes may count for. */
export async function withMainGames(tx: Transaction, gameIds: number[]): Promise<number[]> {
  const mains = await tx<{ id: number }[]>`
    select distinct main_game_id as id from foldings where game_id = any(${gameIds}::int[])`;
  return [...new Set([...gameIds, ...mains.map(({ id }) => id)])];
}
