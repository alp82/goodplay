import { EMPTY_FORM } from "../../core/taste/verdicts.ts";
import { calculateForPage } from "../calculating/ask.server.ts";
import { keep } from "../calculating/kept.ts";
import { FIRST_GAMES } from "../components/taste/start";

/** The first table, for somebody who hasn't said anything yet. */
export const firstTable = keep(async () => (await calculateForPage("ask", { form: EMPTY_FORM, table: [], passed: [], count: FIRST_GAMES, deal: null }, { isForAll: true })).games);
