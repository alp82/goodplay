import { resolve } from "node:path";
import { data } from "react-router";
import { type AnswerTo, type AskedWith, type Question, type What } from "./questions.ts";
import { type Asking, Crew, NoAnswer } from "./crew.ts";

/** The second one answers while the first has a long list. More would only take turns with the pages on a small computer. */
const WORKERS = 2;
/** Whoever is last in this line waits about two seconds. */
const WAITING = 8;
const PATIENCE = 10_000;
/** A page that couldn't be made may be tried again after so many seconds. */
const TRY_AGAIN_AFTER = 2;

// Like the database: the development server loads this module again after every change.
const kept = globalThis as { goodplayCrew?: Crew };
/** Built, it lies beside the server. Everywhere else Node runs it as it is. */
const file = import.meta.env?.PROD ? new URL("./calculating.js", import.meta.url) : resolve("app/calculating/worker.ts");
const crew = (kept.goodplayCrew ??= new Crew(file, {
  workers: WORKERS, waiting: WAITING, patience: PATIENCE,
  // eslint-disable-next-line no-console -- Only the name of an error, and nothing else tells that workers die.
  onDeath: (why) => console.error(`A worker for calculating had to be replaced: ${why}`),
}));

/** Whether the next question would be turned away, for whoever can say so before reading it. */
export const isBusy = (): boolean => crew.isFull;

/** Has something worked out outside of the thread that makes the pages. */
export function calculate<Name extends What>(what: Name, details: AskedWith<Name>, asking: Asking): Promise<AnswerTo<Name>> {
  return crew.ask({ what, with: details } as Question, asking) as Promise<AnswerTo<Name>>;
}

/** The same for a page. When there is no answer just now, the page says so and offers to try again. */
export async function calculateForPage<Name extends What>(what: Name, details: AskedWith<Name>, asking: Asking): Promise<AnswerTo<Name>> {
  try {
    return await calculate(what, details, asking);
  } catch (error) {
    if (error instanceof NoAnswer && error.isPassing) throw data(null, { status: 503, headers: { "Retry-After": String(TRY_AGAIN_AFTER) } });
    throw error;
  }
}
