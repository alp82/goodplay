import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer } from "vite";
import { afterAll } from "vitest";
import { databaseUrl } from "../../core/config.ts";
import { type Database, withDatabase } from "../../core/db/client.ts";

/** Ends the workers and the connections that the site has opened for itself. */
export async function letGo(): Promise<void> {
  const { goodplayCrew, goodplayDatabase } = globalThis as { goodplayCrew?: { close(): Promise<void> }; goodplayDatabase?: { end(): Promise<void> } };
  await goodplayCrew?.close();
  await goodplayDatabase?.end();
}

/** The real routes on a test database, with their workers, without opening a port. */
export async function openSite(sql: Database): Promise<(path: string, init?: RequestInit) => Promise<Response>> {
  process.env.DATABASE_URL = withDatabase(databaseUrl(), sql.options.database!);
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
  afterAll(async () => {
    await letGo();
    await vite.close();
  });
  const handle = createRequestHandler((await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild);
  return (path, init) => handle(new Request(new URL(path, "http://localhost"), init));
}
