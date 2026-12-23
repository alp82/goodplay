import { describeError, retryAfter } from "../http.ts";
import { type Clock, sleepUntil, systemClock } from "../limiter.ts";

const API_URL = "https://en.wikipedia.org/w/api.php";
/** Says what is asking, and never who. */
const USER_AGENT = "goodplay-import/1.0";
const REQUEST_TIMEOUT = 60_000;
/**
 * Wikipedia allows 10 requests a minute to a program that doesn't say how to
 * reach the person behind it, for everything at one address together. This is 8.
 */
const SPACING = 7_500;
const MAX_ATTEMPTS = 6;
/** Its count is for a whole minute, so a shorter wait is refused again. */
const FIRST_WAIT = 60_000;
/** Whoever is told to wait longer than this should come back another time. */
const LONGEST_WAIT = 20 * 60_000;
/** Answers that say "later". All others mean that the question is wrong. */
const LATER = /^(maxlag|ratelimited|readonly|internal_api_error)/;

/** What we ask about an article. Its text is read in memory and never stored. */
export interface Page {
  pageid: number;
  title?: string;
  missing?: true;
  lastrevid?: number;
  pageprops?: { wikibase_item?: string };
  revisions?: { revid: number; slots?: { main?: { content?: string } } }[];
}

/** Asks Wikipedia's own interface one question at a time. */
export class WikipediaClient {
  readonly #apiUrl: string;
  readonly #clock: Clock;
  readonly #log: (message: string) => void;
  #nextStart = 0;
  #requests = 0;

  constructor(options: { apiUrl?: string; clock?: Clock; log?: (message: string) => void } = {}) {
    this.#apiUrl = options.apiUrl ?? API_URL;
    this.#clock = options.clock ?? systemClock;
    this.#log = options.log ?? (() => {});
  }

  get requests(): number {
    return this.#requests;
  }

  /**
   * All pages of the answer, however many requests that takes. An answer that
   * is too large comes in parts, and then a page is only whole when Wikipedia
   * says that the batch is complete. Null when the run was stopped while waiting.
   */
  async pages(question: Record<string, string>, signal?: AbortSignal): Promise<Page[] | null> {
    const pages = new Map<number, Page>();
    let next: Record<string, string> = {};
    for (;;) {
      const answer = await this.#ask({ ...question, ...next }, signal);
      if (!answer) return null;
      for (const page of answer.query?.pages ?? []) pages.set(page.pageid, { ...pages.get(page.pageid), ...page });
      if (!answer.continue) return [...pages.values()];
      next = answer.continue;
    }
  }

  async #ask(question: Record<string, string>, signal?: AbortSignal): Promise<Answer | null> {
    for (let attempt = 1; ; attempt += 1) {
      await sleepUntil(this.#clock, this.#nextStart, signal);
      if (signal?.aborted) return null;
      this.#nextStart = this.#clock.now() + SPACING;
      const outcome = await this.#send(question);
      if (outcome.kind === "ok") return outcome.answer;
      if (outcome.kind === "refused") throw new Error(`Wikipedia answered ${outcome.reason}`);
      if (attempt >= MAX_ATTEMPTS) throw new Error(`Wikipedia refused ${attempt} times, last with ${outcome.reason}. Run the same command again later.`);
      const wait = Math.max(outcome.retryAfter ?? 0, FIRST_WAIT * attempt);
      if (wait > LONGEST_WAIT) {
        throw new Error(`Wikipedia asks us to wait ${Math.ceil(wait / 60_000)} minutes. Run the same command again after that.`);
      }
      this.#log(`Wikipedia: ${outcome.reason}, trying again in ${Math.round(wait / 1000)} s`);
      this.#nextStart = this.#clock.now() + wait;
    }
  }

  async #send(question: Record<string, string>): Promise<Outcome> {
    this.#requests += 1;
    try {
      const parameters = new URLSearchParams({ action: "query", format: "json", formatversion: "2", maxlag: "5", ...question });
      const response = await fetch(`${this.#apiUrl}?${parameters}`, {
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      });
      const wait = retryAfter(response.headers);
      if (response.status === 429 || response.status >= 500) return { kind: "later", reason: `status ${response.status}`, retryAfter: wait };
      if (!response.ok) return { kind: "refused", reason: `status ${response.status}` };
      const answer = (await response.json()) as Answer | null;
      if (answer?.error) return { kind: LATER.test(answer.error.code) ? "later" : "refused", reason: answer.error.code, retryAfter: wait };
      if (!Array.isArray(answer?.query?.pages ?? [])) return { kind: "refused", reason: "something that doesn't look as documented" };
      return { kind: "ok", answer: answer ?? {} };
    } catch (error) {
      return { kind: "later", reason: error instanceof SyntaxError ? "an answer that breaks off" : describeError(error) };
    }
  }
}

interface Answer {
  query?: { pages?: Page[] };
  continue?: Record<string, string>;
  error?: { code: string };
}

type Outcome = { kind: "ok"; answer: Answer } | { kind: "later" | "refused"; reason: string; retryAfter?: number | undefined };
