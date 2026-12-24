import type { Database } from "../db/client.ts";
import { readPrints } from "../feel/memory.ts";
import { readKnown } from "./facts.ts";
import type { Told } from "./keeper.ts";
import { type Order, orderOf } from "./strength.ts";

/** Reads all fingerprints and works out which games come first for each word. It takes some ten seconds without a pause. Null without fingerprints. */
export async function workOutOrder(sql: Database, words: Told[]): Promise<Order | null> {
  const prints = await readPrints(sql);
  return prints && orderOf(prints, await readKnown(sql, prints.gameIds), words);
}
