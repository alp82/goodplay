import { resolve } from "node:path";
import { data } from "react-router";
import { networkOf } from "../../core/accounts/index.ts";
import { logLine } from "../../core/log.ts";
import { NETWORK_HEADER } from "../account/network.ts";
import { type AnswerTo, type AskedWith, type Question, type What } from "./questions.ts";
import { canAskAgain, Crew } from "./crew.ts";
import { inOwnTitles } from "../titles.server.ts";
import { inOwnWords } from "./own-words.server.ts";

/** The second one answers while the first has a long list. More would only take turns with the pages on a small computer. */
const WORKERS = 2;
/** Whoever is last in this line waits about two seconds. */
const WAITING = 8;
const PATIENCE = 10_000;
/** Whoever was turned away may come again after so many seconds. */
export const TRY_AGAIN_AFTER = 2;

// Like the database: the development server loads this module again after every change.
const kept = globalThis as { goodplayCrew?: Crew };
/** Built, it lies beside the server. Everywhere else Node runs it as it is. */
const file = import.meta.env?.PROD ? new URL("./calculating.js", import.meta.url) : resolve("app/calculating/worker.ts");
const crew = (kept.goodplayCrew ??= new Crew(file, {
  workers: WORKERS, waiting: WAITING, patience: PATIENCE,
  // Nothing else tells that workers die.
  onDeath: (why) => logLine(`A worker for calculating had to be replaced: ${why}`),
}));

/** Who asks. When nobody can tell the networks apart, as on this computer, all visitors share the queue as one. */
export interface Visitor {
  from: string;
  signal: AbortSignal;
}
export const visitorOf = ({ headers, signal }: Request): Visitor => ({ from: networkOf(headers.get(NETWORK_HEADER)), signal });

/** Whether their next question would be turned away, for whoever can say so before reading it. */
export const isBusyFor = ({ from }: Visitor): boolean => crew.isFullFor(from);

export const haveWorkersRead = (): boolean => crew.hasRead;

/** Has something worked out outside of the thread that makes the pages. */
export async function calculate<Name extends What>(what: Name, details: AskedWith<Name>, who: Visitor | { isForAll: true }): Promise<AnswerTo<Name>> {
  return inOwnTitles(await inOwnWords(what, (await crew.ask({ what, with: details } as Question, who)) as AnswerTo<Name>));
}

/** The same for a page. When there is no answer just now, the page says so and offers to try again. */
export async function calculateForPage<Name extends What>(what: Name, details: AskedWith<Name>, who: Visitor | { isForAll: true }): Promise<AnswerTo<Name>> {
  try {
    return await calculate(what, details, who);
  } catch (error) {
    if (canAskAgain(error)) throw data(null, { status: 503, headers: { "Retry-After": String(TRY_AGAIN_AFTER) } });
    throw error;
  }
}
