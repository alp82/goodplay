import { describeError, retryAfter } from "../http.ts";
import { type Clock, sleepUntil, systemClock } from "../limiter.ts";

const API_URL = "https://query.wikidata.org/sparql";
/** Wikidata's rules ask every program to name itself. This says no more than what it is. */
const USER_AGENT = "goodplay-import/1.0";
/** The service itself gives up after 60 seconds. */
const REQUEST_TIMEOUT = 75_000;
const MAX_ATTEMPTS = 5;
const SHORTEST_PAUSE = 500;
const FIRST_WAIT = 5_000;
/** Whoever is told to wait longer than this should come back another time. */
const LONGEST_WAIT = 10 * 60_000;

/** The server could not produce this answer. A smaller question may still work. */
export class WikidataOverloadError extends Error {}

export type Value = { value: string; type: string; "xml:lang"?: string };
export type Row = Record<string, Value | undefined>;

/**
 * Asks Wikidata's query service one question at a time. It allows a program 60
 * seconds of computing a minute, so after each answer the client rests for as
 * long as the answer took.
 */
export class WikidataClient {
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

  /** The rows of the answer, or null when the run was stopped while waiting. */
  async ask(query: string, signal?: AbortSignal): Promise<Row[] | null> {
    for (let attempt = 1; ; attempt += 1) {
      await sleepUntil(this.#clock, this.#nextStart, signal);
      if (signal?.aborted) return null;
      const start = this.#clock.now();
      const outcome = await this.#send(query);
      const end = this.#clock.now();
      this.#nextStart = end + Math.max(end - start, SHORTEST_PAUSE);
      if (outcome.kind === "ok") return outcome.rows;
      if (outcome.kind === "refused") throw new Error(`Wikidata answered ${outcome.reason}`);
      const wait = Math.max(outcome.retryAfter ?? 0, FIRST_WAIT * 2 ** (attempt - 1));
      this.#nextStart = end + wait;
      if (wait > LONGEST_WAIT) {
        throw new Error(`Wikidata asks us to wait ${Math.ceil(wait / 60_000)} minutes. Run the same command again after that.`);
      }
      // A question that is too large stays too large, so it isn't repeated often.
      if (outcome.kind === "broken" && attempt >= 2) throw new WikidataOverloadError(`Wikidata failed: ${outcome.reason}`);
      if (attempt >= MAX_ATTEMPTS) throw new Error(`Wikidata refused ${attempt} times, last with ${outcome.reason}`);
      this.#log(`Wikidata: ${outcome.reason}, trying again in ${Math.round(wait / 1000)} s`);
    }
  }

  async #send(query: string): Promise<Outcome> {
    this.#requests += 1;
    try {
      const response = await fetch(this.#apiUrl, {
        method: "POST",
        headers: { Accept: "application/sparql-results+json", "User-Agent": USER_AGENT },
        body: new URLSearchParams({ query }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      });
      if (response.ok) return { kind: "ok", rows: readRows(await response.json()) };
      const reason = `status ${response.status}`;
      if (response.status === 429 || response.status === 503) {
        return { kind: "slow-down", reason, retryAfter: retryAfter(response.headers) };
      }
      return { kind: response.status >= 500 ? "broken" : "refused", reason };
    } catch (error) {
      // An answer that runs out of time in the middle ends in an error text instead of valid JSON.
      return { kind: "broken", reason: error instanceof SyntaxError ? "an answer that breaks off" : describeError(error) };
    }
  }
}

function readRows(body: unknown): Row[] {
  const rows = (body as { results?: { bindings?: unknown } } | null)?.results?.bindings;
  if (!Array.isArray(rows)) throw new SyntaxError("no rows");
  return rows as Row[];
}

type Outcome =
  | { kind: "ok"; rows: Row[] }
  | { kind: "slow-down" | "broken" | "refused"; reason: string; retryAfter?: number | undefined };
