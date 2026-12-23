import type { Fragment, Queryable } from "../db/client.ts";
import { GAME_STATUS, GAME_TYPE } from "../igdb/terms.ts";

/** Entries among a game's release dates that say when it was cancelled or shut down. */
const NOT_RELEASES = ["Cancelled", "Offline"];

/** The last day a date can mean. "2016" stands for the whole year, so nothing is out for sure before its end. */
export const lastDayOf = (sql: Queryable, date: Fragment, precision: Fragment): Fragment => sql`
  (${date} + case ${precision}
      when 'month' then interval '1 month - 1 day'
      when 'quarter' then interval '3 months - 1 day'
      when 'year' then interval '1 year - 1 day'
      else interval '0'
    end)::date`;

/** The other entries of the same game. Their releases, platforms and links are the game's own. */
export const portsOf = (sql: Queryable, gameId: Fragment): Fragment => sql`
  select f.game_id from foldings f where f.main_game_id = ${gameId} and f.kind = 'port'`;

/** What IGDB calls a release that isn't the finished game, and a game that has had no other. */
export const UNFINISHED = {
  releases: ["Early Access", "Alpha", "Beta"],
  games: [GAME_STATUS.earlyAccess, GAME_STATUS.alpha, GAME_STATUS.beta],
};

/**
 * When a game came out, as a query for a lateral join: the first full release
 * on any platform. Until there is one, it's the first day the game can be
 * played, so early access counts, but a test doesn't. CONTEXT.md has the rule
 * in words, under "Release date".
 *
 * A vague date counts as the end of its period, so "2016" gives way to
 * 26 February 2016 but not to a date in 2017. The dates of a port only count
 * when the game itself has none, because no port is older than its game.
 */
export const firstRelease = (sql: Queryable, gameId: Fragment, today: Date): Fragment => sql`
  select r.date, r.precision, r.label, r.status, r.is_out
  from (
    select dated.*, dated.game_id <> ${gameId} and dated.type_id in (${GAME_TYPE.port}, ${GAME_TYPE.expandedGame}) as of_port, dated.whole and dated.last_day <= ${today.toISOString().slice(0, 10)}::date and (
        -- "2026" was a plan. While IGDB still calls the game unfinished, only an exact day ends that.
        dated.precision = 'day' and dated.status is not distinct from 'Full Release'
        or dated.game_status is null or dated.game_status <> all(${UNFINISHED.games}::int[])
      ) as is_out
    from (
      select r.*, own.type_id, own.status_id as game_status, status.name as status, ${lastDayOf(sql, sql`r.date`, sql`r.precision`)} as last_day,
        -- Half of all releases have no status. Those are ordinary ones.
        coalesce(status.name, 'Full Release') = 'Full Release' as whole
      from releases r join games own on own.id = r.game_id
      left join terms status on status.kind = 'release-status' and status.id = r.status_id
      where r.game_id in (select ${gameId} union all ${portsOf(sql, gameId)}) and r.date is not null and coalesce(status.name, '') <> all(${NOT_RELEASES}::text[])
    ) dated
  ) r
  order by r.is_out desc, r.of_port, r.whole or r.status = 'Early Access' desc, r.last_day,
    array_position(array['day', 'month', 'quarter', 'year', 'unknown'], r.precision)
  limit 1`;
