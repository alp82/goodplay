import { isProgramFile } from "../catalog/names.ts";
import type { Fragment, Queryable, Transaction } from "../db/client.ts";
import { entryOf, type MatchedSource, votingSources } from "../sources.ts";

/**
 * Whose ids, votes and names count for a game. Whoever wants to know asks here,
 * so that a game has the same ones everywhere.
 *
 * |                                | ids and links | votes                        | names           |
 * | itself                         | all           | all                          | all             |
 * | a port of the same name        | all           | all, its critics if in time  | all             |
 * | an edition                     | none          | those of `ofEditions` in core/sources.ts | lead to it |
 * | an add-on                      | none          | none                         | lead to it      |
 *
 * An id counts only when it is verified. matches.ts decides on that.
 */

/** The ids of a source that surely are their game, as rows of `external_ids`. */
export const sureIds = (sql: Queryable, source: MatchedSource): Fragment => sql`(
  select id, game_id, external_id from external_ids where source = ${source} and decision = 'verified')`;

/** All ids that anybody gives a game, whether right or wrong: to ask the source about them, or for a rule that wants a second sign. */
export const claimedIds = (sql: Queryable, source: string): Fragment => sql`(
  select game_id, external_id, decision from external_ids where source = ${source})`;

/** What a person decided about the ids of a source. */
export const decidedIds = (sql: Queryable, source: MatchedSource): Fragment => sql`(
  select game_id, external_id, decision from external_ids where source = ${source} and decided_by = 'person')`;

/** Where else a game can be found, also at the shops that nobody matches. Good for a link, and for nothing else. */
export const linkedIds = (sql: Queryable): Fragment => sql`(
  select game_id, source, external_id, url from external_ids
  where url is not null and decision in ('unchecked', 'verified')
    and (source <> 'steam' or (decision = 'verified' and split_part(url, '/', 5) = external_id)))`;

/** A game and its ports of the same name, which are that game. Their ids, releases, platforms and links are the game's own. */
export const entriesOf = (sql: Queryable, gameId: Fragment): Fragment => sql`
  select ${gameId} union all select f.game_id from foldings f where f.main_game_id = ${gameId} and f.kind = 'port'`;

const OF_EDITIONS = votingSources.filter((source) => entryOf(source).votes?.ofEditions);

/**
 * Whose votes count for a main game besides its own: all of a port that is the
 * same game, and the Steam reviews of an edition, because Steam often sells a
 * game under nothing but its "Game of the Year Edition". An edition on IGDB is
 * rated by the same people as its game, so those votes stay with the edition.
 */
export const countsForMain = (sql: Queryable, folding: Fragment, source: Fragment): Fragment => sql`
  (${folding} = 'port' or (${folding} = 'edition' and ${source} = any(${OF_EDITIONS}::text[])))`;

/** In days, with a few weeks for a release that slipped. */
const ONE_YEAR = 400;

/** Critics review what comes out: a port of 2008 tells little about a game of 1995. For the games `own` and `main`. */
const reviewsAnother = (sql: Queryable): Fragment => sql`
  (abs(own.first_release_date - main.first_release_date) > ${ONE_YEAR}) is true`;

/** The game for which the critics of a port count, as a query for a lateral join. Nothing for any other game. */
export const mainForCritics = (sql: Queryable, gameId: Fragment): Fragment => sql`
  select f.main_game_id from foldings f join games own on own.id = f.game_id join games main on main.id = f.main_game_id
  where f.game_id = ${gameId} and f.kind = 'port' and not ${reviewsAnother(sql)}`;

/** Check the game that received the votes, even if another entry represents it. */
const eligible = (sql: Queryable): Fragment => sql`
  o.ended_at is null and not (o.source = 'igdb' and o.audience = 'critics' and exists (select from corrections x where x.game_id = o.game_id and x.critics_elsewhere))`;

/** Every observation that holds right now and is about the right game, under the game it counts for. Steam's of an edition count for both. */
export const heldVotes = (sql: Queryable): Fragment => sql`(
  select o.game_id, o.source, o.audience, o.subject, o.measure, o.raw_value, o.scale_max, o.vote_count, o.url, o.confirmed_at
  from observations o
  where ${eligible(sql)} and not exists (select from foldings f where f.game_id = o.game_id and f.kind = 'port')
  union all
  select f.main_game_id, o.source, o.audience, o.subject, o.measure, o.raw_value, o.scale_max, o.vote_count, o.url, o.confirmed_at
  from foldings f join observations o on o.game_id = f.game_id
  join games own on own.id = f.game_id join games main on main.id = f.main_game_id
  where ${eligible(sql)} and ${countsForMain(sql, sql`f.kind`, sql`o.source`)}
    and not (o.audience = 'critics' and ${reviewsAnother(sql)}))`;

/** These games, and the main games that their votes may count for. */
export async function withMainGames(tx: Transaction, gameIds: number[]): Promise<number[]> {
  const mains = await tx<{ id: number }[]>`
    select distinct main_game_id as id from foldings where game_id = any(${gameIds}::int[])`;
  return [...new Set([...gameIds, ...mains.map(({ id }) => id)])];
}

/**
 * Every name of the given games, a query for their numbers, under the game that
 * it leads to. The `kind` says whether it is that game's own name, another one,
 * or that of an edition or add-on.
 */
export const heldNames = (sql: Queryable, games: Fragment): Fragment => sql`
  select g.id as source_game_id, coalesce(f.main_game_id, g.id) as game_id,
    -- A port that is the same game has the same names. Those it was sold under elsewhere find the game too.
    case when f.kind <> 'port' then 'folded' when f.game_id is null and n.main then 'name' else 'alternative' end as kind,
    n.name
  from (${games}) asked join games g using (id)
  left join foldings f on f.game_id = g.id
  left join corrections x on x.game_id = g.id
  cross join lateral (
    select coalesce(x.name, g.name) as name, true as main
    union all
    select g.name, false where x.name is not null
    union all
    select a.name, false from alternative_names a where a.game_id = g.id and ${isProgramFile(sql)} is not true
    union all
    select w.name, false from ${sureIds(sql, "wikidata")} e join wikidata_names w on w.item = e.external_id where e.game_id = g.id
  ) n`;
