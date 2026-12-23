import { databaseUrl } from "../core/config.ts";
import { connect, type Database } from "../core/db/client.ts";
import { feelSoFar } from "../core/feel/memory.ts";

// The development server loads this module again after every change, and each
// load would leave another set of connections behind.
const kept = globalThis as { goodplayDatabase?: Database };

/** The server has a fixed number of connections for everybody. A second site beside the real one takes fewer of them. */
const max = Number(process.env.GOODPLAY_CONNECTIONS) || undefined;

export const sql: Database = (kept.goodplayDatabase ??= connect(databaseUrl(), { max }));

// Reading all fingerprints takes seconds. The first visitor shouldn't wait for that.
feelSoFar(sql);
