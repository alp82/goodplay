import { createRequestHandler, type ServerBuild } from "react-router";
import { createServer } from "vite";
import { afterAll } from "vitest";
import { catalogStamp } from "../../core/db/migrate.ts";
import type { Database } from "../../core/db/client.ts";
import type { Language } from "../../core/language.ts";
import { addressOfSite } from "./database.ts";

/** Ends the workers and the connections that the site has opened for itself. */
export async function letGo(): Promise<void> {
  const { goodplayCrew, goodplayDatabase } = globalThis as { goodplayCrew?: { close(): Promise<void> }; goodplayDatabase?: { end(): Promise<void> } };
  await goodplayCrew?.close();
  await goodplayDatabase?.end();
}

/** The real routes on a test database, with their workers, without opening a port. The German ones stand below /de. */
export async function openSite(sql: Database, language: Language = "en"): Promise<(path: string, init?: RequestInit) => Promise<Response>> {
  process.env.DATABASE_URL = await addressOfSite(sql);
  process.env.GOODPLAY_LANGUAGE = language;
  const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: "custom", logLevel: "error" });
  afterAll(async () => {
    await letGo();
    await vite.close();
  });
  const handle = createRequestHandler((await vite.ssrLoadModule("virtual:react-router/server-build")) as ServerBuild);
  const catalog = await catalogStamp(sql);
  return (path, init) => {
    const request = new Request(new URL(path, "http://localhost"), init);
    if (!request.headers.has("x-goodplay-catalog")) request.headers.set("x-goodplay-catalog", catalog);
    return handle(request);
  };
}
