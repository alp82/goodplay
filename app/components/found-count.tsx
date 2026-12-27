import { Link } from "react-router";
import type { FilterOptions } from "../../core/catalog/overview.ts";
import type { CatalogQuery } from "../../core/catalog/query.ts";
import type { FoundPage, Let } from "../../core/find/index.ts";
import type { Feels } from "../charts/charts.server.ts";
import type { Address } from "../charts/address.ts";
import { chosenFilters } from "./filters";
import * as say from "../texts/lists.ts";
import { inDigits, inQuotes } from "../../core/language.ts";

/** "1,740" and "10,000+". */
export const many = (count: number, isMore = false): string => `${inDigits(count)}${isMore ? "+" : ""}`;

/** What it is called that somebody has to let go of. */
export function goneOf({ what, words, word }: Let, query: CatalogQuery, options: FilterOptions, feels: Feels): string {
  if (words !== null) return inQuotes(words);
  return chosenFilters(query, options, feels).find((chosen) => chosen.what === what && (word === null || chosen.word === word))?.label ?? word?.replaceAll("-", " ") ?? "";
}

interface WithoutProps {
  found: Pick<FoundPage, "total" | "hasMoreThanTotal"> & { without: Let };
  query: CatalogQuery;
  options: FilterOptions;
  feels: Feels;
  address: Address;
}

/** Nothing is all that was asked for. The list has the games that lack one thing, and this lets go of it. */
export function Without({ found: { without, total, hasMoreThanTotal }, query, options, feels, address }: WithoutProps) {
  return (
    <Link to={address.write({ ...without.query, sort: query.sort, side: query.side })} preventScrollReset>
      {say.manyWithout(many(total, hasMoreThanTotal), goneOf(without, query, options, feels))}
    </Link>
  );
}

interface OthersProps {
  query: CatalogQuery;
  others: { total: number; hasMoreThanTotal: boolean } | null;
  address: Address;
  className?: string;
}

/**
 * For most games nobody says how many can play, or where. Such a list says at
 * its top that there may be more, and leads to them. Those have the way back.
 */
export function Others({ query, others, address, className }: OthersProps) {
  if (!others?.total) return null;
  return (
    <Link to={address.write({ ...query, perhaps: !query.perhaps, page: 1 })} className={className}>
      {many(others.total, others.hasMoreThanTotal)} {query.perhaps ? say.forSure : say.perhaps}
    </Link>
  );
}
