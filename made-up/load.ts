import type { Database } from "../core/db/client.ts";
import { IgdbClient } from "../core/igdb/client.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { startList } from "../core/fingerprint/start.ts";
import { takeGames } from "../core/fingerprint/work.ts";
import { importAll } from "../core/igdb/import.ts";
import type { Clock } from "../core/limiter.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { createSteamClient } from "../core/steam/client.ts";
import { syncSteamStore } from "../core/steam/store.ts";
import { syncSteamReviews } from "../core/steam/sync.ts";
import { WikidataClient } from "../core/wikidata/client.ts";
import { importWikidata } from "../core/wikidata/import.ts";
import { importWikipedia, WikipediaClient } from "../core/wikipedia/index.ts";
import { madeUpCatalog, madeUpSteamShop, madeUpSteamTotals } from "./catalog.ts";
import { startFakeIgdb } from "./fake-igdb.ts";
import { startFakeSteam } from "./fake-steam.ts";
import { startFakeWikidata } from "./fake-wikidata.ts";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "./fingerprints.ts";
import { madeUpItems } from "./wikidata.ts";
import { startFakeWikipedia } from "./fake-wikipedia.ts";
import { HOOKLINE, madeUpArticles } from "./wikipedia.ts";

/** The fake server needs no rest between two questions. */
const hurriedClock: Clock = { now: () => performance.now() * 1000, sleep: async () => {} };

/** Fills an empty database with the made-up catalog, through the same import, matching and scoring as real data. */
export async function loadMadeUpCatalog(sql: Database, log: (message: string) => void = () => {}): Promise<void> {
  const igdb = await startFakeIgdb(madeUpCatalog(Math.floor(Date.now() / 1000)));
  const steam = await startFakeSteam(madeUpSteamTotals(), madeUpSteamShop());
  const wikidata = await startFakeWikidata([...madeUpItems(), HOOKLINE]);
  const wikipedia = await startFakeWikipedia(madeUpArticles());
  try {
    await importAll({ sql, client: new IgdbClient({ ...igdb, log }), origin: "made-up", log });
    await rebuildAll(sql, { log });
    await syncSteamReviews({ sql, client: createSteamClient(steam), spacing: 1, log });
    await syncSteamStore({ sql, client: createSteamClient(steam), clock: hurriedClock, log });
    await importWikidata({ sql, client: new WikidataClient({ ...wikidata, clock: hurriedClock }), log });
    await importWikipedia({ sql, client: new WikipediaClient({ ...wikipedia, clock: hurriedClock }), log });
    await rebuildAll(sql, { log });
    log(`${await writeMadeUpFingerprints(sql)} made-up fingerprint answers`);
  } finally {
    await igdb.close();
    await steam.close();
    await wikidata.close();
    await wikipedia.close();
  }
}

/** Three made-up writers judge every game by the made-up list, the best known ones twice. Returns how many answers they gave. */
async function writeMadeUpFingerprints(sql: Database): Promise<number> {
  const list = madeUpList();
  await startList(sql, MADE_UP_DEFINITION, { games: 100, twice: 10 });
  let answers = 0;
  for (let before = -1; before < answers; ) {
    before = answers;
    for (const writer of ["anna", "ben", "cleo"]) {
      const { games } = await takeGames(sql, { writer, count: 5 });
      if (games.length === 0) continue;
      const text = JSON.stringify(games.map(({ id }) => asHandedIn(id, list, madeUpJudgement(list, id, writer))));
      answers += (await handIn(sql, { writer, text })).filter(({ result }) => result === "stored").length;
    }
  }
  return answers;
}
