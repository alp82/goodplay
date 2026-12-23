import { calculateForPage } from "../calculating/ask.server.ts";
import { keep } from "../calculating/kept.ts";
import { EMPTY_MIX } from "./query.ts";

/** The search by feel before anybody asks for something. Everybody begins with the same one. */
export const readBeginning = keep(() => calculateForPage("feel", { mix: EMPTY_MIX, page: 1 }, { isForAll: true }));
