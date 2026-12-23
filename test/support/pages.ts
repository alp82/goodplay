import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer } from "vite";
import { afterAll, beforeAll } from "vitest";
import { databaseUrl } from "../../core/config.ts";
import { type Database, withDatabase } from "../../core/db/client.ts";
import { loadMadeUpCatalog } from "../../made-up/load.ts";

/** The real pages on the made-up catalog, without opening a port. */
export function openPages(sql: Database): (path: string, init?: RequestInit) => Promise<Response> {
  let handle: (request: Request) => Promise<Response>;
  beforeAll(async () => {
    await loadMadeUpCatalog(sql);
    const [{ name }] = await sql<[{ name: string }]>`select current_database() as name`;
    process.env.DATABASE_URL = withDatabase(databaseUrl(), name);
    const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
    afterAll(async () => {
      await (globalThis as { goodplayDatabase?: { end(): Promise<void> } }).goodplayDatabase?.end();
      await vite.close();
    });
    handle = createRequestHandler((await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild);
  }, 60_000);
  return (path, init) => handle(new Request(new URL(path, "http://localhost"), init));
}

/** The games on a page's walls, by their number in the order they hang. */
export const hungIn = (html: string): number[] => [...html.matchAll(/data-game="(\d+)"/g)].map(([, id]) => Number(id));
