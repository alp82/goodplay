import { readFeel } from "../../core/feel/memory.ts";
import { haveWorkersRead } from "../calculating/ask.server.ts";
import { sql } from "../database.server";
import { wordPlanet } from "../word-planet.server.ts";

/**
 * For `cli/container.ts`: whether this server has read all fingerprints and has
 * the games of every word in order, so that the first visitor finds every page
 * as it should be. A catalog without any counts, too. Whether the site is well
 * says `/health`.
 */
export async function loader() {
  const isReady = haveWorkersRead() && wordPlanet.hasTried && (await readFeel(sql).then(() => true, () => false));
  return new Response(isReady ? "ready\n" : "not yet\n", {
    status: isReady ? 200 : 503,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
