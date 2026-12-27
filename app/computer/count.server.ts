import { countForPc } from "../../core/catalog/charts.ts";
import { keep } from "../calculating/kept.ts";
import { sql } from "../database.server.ts";

/** How many games there are for a computer. Counting them takes a tenth of a second, and they are the same for every one. */
export const countAllForPc = keep(async () => ({ count: await countForPc(sql), isMore: false }));
