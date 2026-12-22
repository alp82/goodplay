import type { Fragment, Queryable } from "../db/client.ts";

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

/**
 * The first release of a game, as a query for a lateral join. A vague date
 * counts as the end of its period, so "2016" gives way to 26 February 2016
 * but not to a date in 2017.
 */
export const firstRelease = (sql: Queryable, gameId: Fragment): Fragment => sql`
  select r.date, r.precision, r.label
  from releases r
  left join terms status on status.kind = 'release-status' and status.id = r.status_id
  where r.game_id = ${gameId} and r.date is not null and coalesce(status.name, '') <> all(${NOT_RELEASES}::text[])
  order by ${lastDayOf(sql, sql`r.date`, sql`r.precision`)},
    array_position(array['day', 'month', 'quarter', 'year', 'unknown'], r.precision)
  limit 1`;
