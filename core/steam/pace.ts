import type { Fragment, Queryable } from "../db/client.ts";

/** Totals are asked for again once they have probably grown by this share. Less changes no score that anybody sees. */
const WORTH_ASKING = 0.02;
/**
 * Reviews come fast at first and slower with every year, about as the age of a
 * game to the power of 0.3. So they grow by a share of 0.3 / age in a day, and
 * by two percent in a fifteenth of the age. Measured with 203 games: half of
 * those from the last 14 days grew by 2.9% a day or more (2.2% guessed), of
 * those from the last five years by 0.03% (0.03%), and of older ones by less
 * than 0.01% (0.01%).
 */
const SHARE_OF_AGE = WORTH_ASKING / 0.3;

/** The shortest and the longest wait in days, by how well a game is known. The first row that fits counts. */
export const WAITS = [
  { knownFrom: 100, shortest: 1 / 24, longest: 3 },
  { knownFrom: 5, shortest: 6 / 24, longest: 14 },
  { knownFrom: 0, shortest: 1, longest: 45 },
] as const;

/** Added to both when growth is measured, so that the second review of a game doesn't count as twice as many. */
const FEW_REVIEWS = 50;

/**
 * How many days an answer about an app stays good. It takes the shorter of two
 * guesses: how long two percent take at the speed that was measured last, and
 * how long they usually take at this age. `growth` is a share per day.
 */
export function waitInDays(sql: Queryable, { known, growth, released, now }: { known: Fragment; growth: Fragment; released: Fragment; now: Date }): Fragment {
  const limit = (which: "shortest" | "longest") =>
    sql`case ${WAITS.map((wait) => sql`when ${known} >= ${wait.knownFrom}::int then ${wait[which]}::float8 `)} end`;
  const age = sql`extract(epoch from ${now}::timestamptz - ${released}::timestamptz)::float8 / 86400`;
  return sql`least(${limit("longest")}, greatest(${limit("shortest")}, coalesce(least(
    ${WORTH_ASKING}::float8 / nullif(${growth}, 0), case when ${age} >= 0 then ${age} * ${SHARE_OF_AGE}::float8 end), 'infinity')))`;
}

/** By which share the reviews grew in a day, or null when the two answers are too close together to tell. */
export function growthPerDay(before: { votes: number; at: Date }, votes: number, at: Date): number | null {
  const days = (at.getTime() - before.at.getTime()) / 86_400_000;
  if (days < 1 / 48) return null;
  return Math.max(votes - before.votes, 0) / (votes + FEW_REVIEWS) / days;
}
