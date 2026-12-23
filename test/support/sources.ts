import { IgdbClient, type IgdbClientOptions } from "../../core/igdb/client.ts";
import type { Clock } from "../../core/limiter.ts";
import { createSteamClient } from "../../core/steam/client.ts";
import type { Sources } from "../../core/upkeep/steps.ts";
import { WikidataClient } from "../../core/wikidata/client.ts";
import { WikipediaClient } from "../../core/wikipedia/index.ts";

export interface SourceUrls {
  igdb: Pick<IgdbClientOptions, "apiUrl" | "tokenUrl" | "credentials">;
  steam: string;
  wikidata: string;
  wikipedia: string;
}

/** Runs a thousand times faster than real time, so that waiting for a source that is down takes no time. */
const hurried: Clock = {
  now: () => performance.now() * 1000,
  sleep: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds / 1000)),
};

/** The made-up servers as sources. This is apart from the tests' own tools, because a program that is killed uses it too. */
export const madeUpSources = (urls: SourceUrls): Sources => ({
  origin: "made-up",
  igdb: () => new IgdbClient({ ...urls.igdb, clock: hurried }),
  steam: () => createSteamClient({ apiUrl: urls.steam }),
  steamPace: { clock: hurried, spacing: 1 },
  wikidata: () => new WikidataClient({ apiUrl: urls.wikidata, clock: hurried }),
  wikipedia: () => new WikipediaClient({ apiUrl: urls.wikipedia, clock: hurried }),
});
