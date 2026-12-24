import { readProblems } from "../../core/upkeep/index.ts";
import { sql } from "../database.server";

/** A monitor waits no longer than this, and a database that doesn't answer in time isn't well. */
const LONGEST = 5_000;
const REMEMBERED_FOR = 15_000;
let last: { at: number; answer: Promise<boolean> } | null = null;

/** For a monitor: ok, or somebody has to act now, and nothing else. What is wrong, and what can wait, is for `npm run upkeep -- status`. */
export async function loader() {
  // Whoever asks all the time gets the same answer, and the database isn't asked again.
  if (!last || Date.now() - last.at > REMEMBERED_FOR) last = { at: Date.now(), answer: isWell() };
  const well = await last.answer;
  return new Response(well ? "ok\n" : "not ok\n", {
    status: well ? 200 : 503,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}

async function isWell(): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The database doesn't answer")), LONGEST);
  });
  try {
    return (await Promise.race([readProblems(sql), tooLong])).every(({ canWait }) => canWait);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
