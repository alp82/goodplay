import { databaseUrl } from "../core/config.ts";
import { connect, type Database } from "../core/db/client.ts";
import { feelSoFar } from "../core/feel/memory.ts";

// The development server loads this module again after every change, and each
// load would leave another set of connections behind.
const kept = globalThis as { goodplayDatabase?: Database };

export const sql: Database = (kept.goodplayDatabase ??= connect(databaseUrl()));

// Reading all fingerprints takes seconds. The first visitor shouldn't wait for that.
feelSoFar(sql);
