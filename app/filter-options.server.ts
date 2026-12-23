import { type FilterOptions, getFilterOptions } from "../core/catalog/overview.ts";
import { countPlays } from "../core/catalog/ways.ts";
import { keep } from "./calculating/kept.ts";
import { sql } from "./database.server";

const readPlays = keep(() => countPlays(sql));

/** All that the list of all games can be kept to, with how many games each choice has. */
export async function readFilterOptions(): Promise<FilterOptions> {
  const [options, plays] = await Promise.all([getFilterOptions(sql), readPlays()]);
  return { ...options, plays };
}
