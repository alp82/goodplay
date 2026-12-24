import type { FilterOptions } from "../../core/catalog/overview.ts";
import { keep } from "../calculating/kept.ts";
import { readFilterOptions } from "../filter-options.server.ts";

/** What a search by feel can be kept to: a platform, years, and with whom one plays. Kinds of games are words here. */
export const readChoices = keep(async (): Promise<FilterOptions> => ({ ...(await readFilterOptions()), genres: [], themes: [] }));
/** The platforms to choose from. */
export const readPlatforms = async () => (await readChoices()).platforms;
