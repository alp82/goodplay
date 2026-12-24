import { setTimeout } from "node:timers/promises";
import { parentPort } from "node:worker_threads";
import { databaseUrl } from "../../core/config.ts";
import { connect, type Database, FOR_PAGES, isPassing } from "../../core/db/client.ts";
import { readFeel } from "../../core/feel/memory.ts";
import { describeFailure } from "../../core/log.ts";
import type { FromWorker, ToWorker } from "./crew.ts";
import { type Question, QUESTIONS } from "./questions.ts";

/**
 * One worker of the crew. It has fingerprints and connections of its own, and
 * answers one question after the other. It logs nothing: whatever it says
 * comes out of the server, and it knows what somebody said about games.
 */
const CONNECTIONS = 2;
const sql = connect(databaseUrl(), { max: CONNECTIONS, patience: FOR_PAGES });
const say = (message: FromWorker) => parentPort?.postMessage(message);
let stop = new AbortController();

parentPort?.on("message", async (message: ToWorker) => {
  if (message === "stop") return stop.abort();
  stop = new AbortController();
  const { what, with: details } = message.question as Question;
  try {
    const answer = QUESTIONS[what] as (sql: Database, details: unknown, signal: AbortSignal) => Promise<unknown>;
    say({ answer: await answer(sql, details, stop.signal) });
  } catch (error) {
    say({ failed: isPassing(error) ? "NoDatabase" : describeFailure(error) });
  }
});

/** Milliseconds until it tries again. */
const TRY_AGAIN_AFTER = 1_000;
const read = () => readFeel(sql).then(() => true, () => false);
let hasRead = await read();
// Without the database there is nothing to be ready for, and the first question says so.
say("ready");
while (!hasRead) {
  await setTimeout(TRY_AGAIN_AFTER);
  hasRead = await read();
}
say("has read");
