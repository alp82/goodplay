import { readCompletions } from "../../core/find/index.ts";
import { keep } from "../calculating/kept.ts";
import { sql } from "../database.server";
import { namesToComplete } from "../feel/names.server.ts";

/** Names of games change once a night, and an old word is as good as a new one. */
const [KEPT_FOR, GOOD_FOR] = [3_600_000, 3_600];
const readWords = keep(async () => JSON.stringify(await readCompletions(sql, namesToComplete())), KEPT_FOR);

/** What a search on "All games" can be completed to. It is the same for everybody, so nobody tells us what they type. */
export async function loader() {
  return new Response(await readWords(), { headers: { "Content-Type": "application/json", "Cache-Control": `public, max-age=${GOOD_FOR}` } });
}
