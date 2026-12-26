import { databaseUrl } from "../core/config.ts";
import { connect, type Database, FOR_PAGES } from "../core/db/client.ts";
import { catalogStamp, lacks, pendingMigrations } from "../core/db/migrate.ts";
import { feelSoFar } from "../core/feel/memory.ts";
import { readOrigin } from "../core/igdb/store.ts";
import { remember } from "./remember.server.ts";

// The development server loads this module again after every change, and each
// load would leave another set of connections behind.
const kept = globalThis as { goodplayDatabase?: Database };

/** The server has a fixed number of connections for everybody. A second site beside the real one takes fewer of them. */
const max = Number(process.env.GOODPLAY_CONNECTIONS) || undefined;

export const sql: Database = (kept.goodplayDatabase ??= connect(databaseUrl(), { max, patience: FOR_PAGES }));

// A site that is newer than its database would fail page by page. One without a
// database starts all the same: its pages say so, and work again by themselves.
const migrations = Object.keys(import.meta.glob("../core/db/migrations/*.sql", { query: "?url" })).map((path) => path.replace(/^.*\//, "")).toSorted();
const lacking = await pendingMigrations(sql, migrations).catch(() => []);
if (lacking.length > 0) throw new Error(lacks(sql, lacking));

// Reading all fingerprints takes seconds. The first visitor shouldn't wait for that.
feelSoFar(sql);

/** Whether all games are made up. It never changes, so the pages ask once and not each time. */
export const isMadeUp = remember(() => readOrigin(sql), { instead: null, goodFor: (origin) => (origin ? Infinity : 0) });

export const pageCatalog = remember(() => catalogStamp(sql), { instead: null, goodFor: (stamp) => stamp === null ? 0 : Infinity });
export const sameCatalog = async (request: Request) => (request.headers.get("x-goodplay-catalog") ?? "") === await pageCatalog();
