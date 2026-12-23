import type { FeelQuery } from "./query.ts";

/** A filter that a game doesn't pass. */
export type Outside = "years" | "platform";

/** How much of its fit a game keeps that is from other years or for another platform. Little enough that none of them fits. */
const KEPT = 0.4;
/** From another time it keeps a bit less for every year, up to so many. */
const PER_YEAR = 0.004;
const MOST_YEARS = 30;

/** What a game outside the filters is worth beside those within. */
export function outsideOf({ from, to }: Pick<FeelQuery, "from" | "to">, year: number | null, isForPlatform: boolean): { outside: Outside[]; keeps: number } {
  const years = year === null ? 0 : Math.max(0, (from ?? year) - year, year - (to ?? year));
  const outside: Outside[] = [...(years > 0 ? (["years"] as const) : []), ...(isForPlatform ? [] : (["platform"] as const))];
  return { outside, keeps: (years > 0 ? KEPT - PER_YEAR * Math.min(years, MOST_YEARS) : 1) * (isForPlatform ? 1 : KEPT) };
}
