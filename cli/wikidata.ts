import { readOrigin } from "../core/igdb/store.ts";
import { WikidataClient } from "../core/wikidata/client.ts";
import { importWikidata } from "../core/wikidata/import.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["limit", "restart"]);
const limit = wholeNumber("limit", flags.limit);

await run(async ({ sql, signal, log }) => {
  if ((await readOrigin(sql)) !== "igdb") throw new Error("Wikidata knows real games only. Import the real catalog first.");
  const client = new WikidataClient({ log });
  const restart = flags.restart !== undefined;
  const result = await importWikidata({ sql, client, signal, log, restart, ...(limit === undefined ? {} : { limit }) });
  log(`${client.requests} requests to Wikidata, ${result.read} items read, ended because: ${result.ended}.`);
  if (result.ended !== "nothing left") log("Run the same command again to go on from here.");
  log("To match them with our games and to find games by their new names, use: npm run rebuild");
});
