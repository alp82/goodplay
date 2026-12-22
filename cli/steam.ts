import { readOrigin } from "../core/igdb/store.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { syncSteamReviews } from "../core/steam/sync.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["limit", "max-age-days"]);
const limit = wholeNumber("limit", flags.limit);
const maxAgeDays = wholeNumber("max-age-days", flags["max-age-days"]);

await run(async ({ sql, signal, log }) => {
  if ((await readOrigin(sql)) === "made-up") throw new Error("Made-up games have no reviews on Steam.");
  const result = await syncSteamReviews({
    sql,
    client: createSteamClient(),
    signal,
    log,
    ...(limit === undefined ? {} : { limit }),
    ...(maxAgeDays === undefined ? {} : { maxAgeDays }),
  });
  log(`${result.calls} calls, ${result.stored} totals stored, ended because: ${result.ended}.`);
  if (result.ended !== "nothing left") log("Run the same command again to go on from here.");
});
