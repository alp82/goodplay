import { getFilterOptions } from "../../core/catalog/overview.ts";
import { keep } from "../calculating/kept.ts";
import { sql } from "../database.server";

/** The platforms to choose from. */
export const readPlatforms = keep(async () => (await getFilterOptions(sql)).platforms);
