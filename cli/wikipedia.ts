import { readOrigin } from "../core/igdb/store.ts";
import { importWikipedia, WikipediaClient } from "../core/wikipedia/index.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["limit", "restart"]);
const limit = wholeNumber("limit", flags.limit);

await run(async ({ sql, signal, log }) => {
  if ((await readOrigin(sql)) !== "igdb") throw new Error("Wikipedia knows real games only. Import the real catalog first.");
  const client = new WikipediaClient({ log });
  const restart = flags.restart !== undefined;
  const result = await importWikipedia({ sql, client, signal, log, restart, ...(limit === undefined ? {} : { limit }) });
  log(`${client.requests} requests to Wikipedia, ${result.read} articles read${result.unreadable > 0 ? `, ${result.unreadable} of them can't be` : ""}, ended because: ${result.ended}.`);
  if (result.ended !== "nothing left") log("Run the same command again to go on from here.");
  log("To calculate the scores from it, use: npm run rebuild");
});
