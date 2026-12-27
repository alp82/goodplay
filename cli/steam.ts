import { readOrigin } from "../core/igdb/store.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { syncSteamStore } from "../core/steam/store.ts";
import { syncSteamReviews } from "../core/steam/sync.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["limit", "max-age-days", "shop"]);
const limit = wholeNumber("limit", flags.limit);
const maxAgeDays = wholeNumber("max-age-days", flags["max-age-days"]);

await run(async ({ sql, signal, log }) => {
  if ((await readOrigin(sql)) === "made-up") throw new Error("Made-up games have no reviews on Steam.");
  const often = { sql, client: createSteamClient(), signal, log, ...(limit === undefined ? {} : { limit }) };
  if (flags.shop !== undefined) {
    const { calls, asked, ages, german, ended } = await syncSteamStore(often);
    log(`${calls} calls about ${asked} apps: ${ages} ages and ${german} German texts stored, ended because: ${ended}.`);
    log("Pages show the ages after: npm run rebuild");
    return;
  }
  const result = await syncSteamReviews({
    ...often,
    ...(maxAgeDays === undefined ? {} : { maxAgeDays }),
  });
  log(`${result.calls} calls, ${result.stored} totals stored, ended because: ${result.ended}.`);
  if (result.ended !== "nothing left") log("Run the same command again to go on from here.");
});
