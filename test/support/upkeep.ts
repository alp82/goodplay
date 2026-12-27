import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onTestFinished } from "vitest";
import type { Database } from "../../core/db/client.ts";
import { type UpkeepOptions, type UpkeepReport, runUpkeep } from "../../core/upkeep/run.ts";
import { madeUpCatalog, madeUpSteamShop, madeUpSteamTotals } from "../../made-up/catalog.ts";
import { startFakeIgdb } from "../../made-up/fake-igdb.ts";
import { startFakeSteam } from "../../made-up/fake-steam.ts";
import { startFakeWikidata } from "../../made-up/fake-wikidata.ts";
import { startFakeWikipedia } from "../../made-up/fake-wikipedia.ts";
import { madeUpItems } from "../../made-up/wikidata.ts";
import { HOOKLINE, madeUpArticles } from "../../made-up/wikipedia.ts";
import { madeUpSources } from "./sources.ts";
import { BEGINNING, seconds } from "./world.ts";

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

/** All sources, made up and with a clock that the test moves, and a folder for backups. */
export async function upkeepWorld(sql: Database) {
  let time = BEGINNING;
  // This catalog was migrated before the first tick of its made-up clock.
  await sql`update migrations set applied_at = ${time}`;
  const tables = madeUpCatalog(seconds(new Date("2026-11-01T00:00:00Z")));
  const [totals, shop] = [madeUpSteamTotals(), madeUpSteamShop()];
  const items = [...madeUpItems(), HOOKLINE];
  const articles = madeUpArticles();
  const igdb = await startFakeIgdb(tables, { enforceLimits: false });
  const steam = await startFakeSteam(totals, shop);
  const wikidata = await startFakeWikidata(items);
  const wikipedia = await startFakeWikipedia(articles);
  const backups = await mkdtemp(join(tmpdir(), "goodplay-upkeep-"));
  onTestFinished(async () => {
    await Promise.all([igdb.close(), steam.close(), wikidata.close(), wikipedia.close()]);
    await rm(backups, { recursive: true });
  });
  const log: string[] = [];
  const urls = {
    igdb: { apiUrl: igdb.apiUrl, tokenUrl: igdb.tokenUrl, credentials: igdb.credentials },
    steam: steam.apiUrl, wikidata: wikidata.apiUrl, wikipedia: wikipedia.apiUrl,
  };
  return {
    tables, totals, shop, items, articles, igdb, steam, wikidata, wikipedia, backups, log, urls,
    now: () => time,
    pass(milliseconds: number) {
      time = new Date(time.getTime() + milliseconds);
      tables.now = seconds(time);
    },
    run: (more: Partial<UpkeepOptions> = {}): Promise<UpkeepReport> =>
      runUpkeep({ sql, sources: madeUpSources(urls), backups: [backups], now: () => time, log: (line) => log.push(line), ...more }),
  };
}

/** What was done, in order, with everything that didn't end well marked. */
export const stepsOf = ({ steps }: UpkeepReport): string[] => steps.map(({ step, state }) => (state === "done" ? step : `${step} ${state}`));
