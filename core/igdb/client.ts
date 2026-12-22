import type { IgdbCredentials } from "../config.ts";
import { describeError, retryAfter } from "../http.ts";
import { type Clock, RateLimiter, systemClock } from "../limiter.ts";

export const IGDB_PAGE_SIZE = 500;

const API_URL = "https://api.igdb.com/v4";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const REQUEST_TIMEOUT = 60_000;
const MAX_ATTEMPTS = 6;

/** The server could not produce this answer. A smaller question may still work. */
export class IgdbOverloadError extends Error {}

/** The request itself is wrong or refused, so asking again won't help. */
export class IgdbRequestError extends Error {}

export interface IgdbClientOptions {
  credentials: IgdbCredentials;
  apiUrl?: string;
  tokenUrl?: string;
  clock?: Clock;
  log?: (message: string) => void;
}

export class IgdbClient {
  readonly #credentials: IgdbCredentials;
  readonly #apiUrl: string;
  readonly #tokenUrl: string;
  readonly #clock: Clock;
  readonly #log: (message: string) => void;
  readonly #limiter: RateLimiter;
  #token: Promise<string> | null = null;
  #requests = 0;

  constructor(options: IgdbClientOptions) {
    this.#credentials = options.credentials;
    this.#apiUrl = options.apiUrl ?? API_URL;
    this.#tokenUrl = options.tokenUrl ?? TOKEN_URL;
    this.#clock = options.clock ?? systemClock;
    this.#log = options.log ?? (() => {});
    this.#limiter = new RateLimiter({ perSecond: 4, maxOpen: 8, clock: this.#clock });
  }

  get requests(): number {
    return this.#requests;
  }

  async query<T>(endpoint: string, body: string): Promise<T[]> {
    const answer = await this.#request(endpoint, body);
    if (!Array.isArray(answer)) throw new IgdbRequestError(`IGDB ${endpoint} did not answer with a list.`);
    return answer as T[];
  }

  async count(endpoint: string, where?: string): Promise<number> {
    const answer = (await this.#request(`${endpoint}/count`, where ? `where ${where};` : "")) as { count?: unknown };
    if (typeof answer?.count !== "number") throw new IgdbRequestError(`IGDB ${endpoint}/count gave no count.`);
    return answer.count;
  }

  /** The highest id an endpoint has, or null when it is empty. */
  async highestId(endpoint: string): Promise<number | null> {
    const [row] = await this.query<{ id: number }>(endpoint, "fields id; sort id desc; limit 1;");
    return row?.id ?? null;
  }

  async #request(path: string, body: string): Promise<unknown> {
    let renewedToken = false;
    for (let attempt = 1; ; attempt += 1) {
      const token = await this.#accessToken();
      const outcome = await this.#limiter.run(() => this.#send(path, body, token));
      if (outcome.kind === "ok") return outcome.body;
      if (outcome.kind === "unauthorized" && !renewedToken) {
        renewedToken = true;
        // Several requests can be refused together. Only the first one drops the token.
        if ((await this.#token) === token) this.#token = null;
        continue;
      }
      if (outcome.kind === "unauthorized" || outcome.kind === "refused") {
        throw new IgdbRequestError(`IGDB ${path} answered ${outcome.reason}`);
      }
      if (attempt >= MAX_ATTEMPTS) {
        throw new IgdbOverloadError(`IGDB ${path} failed ${attempt} times, last with ${outcome.reason}`);
      }
      const wait = outcome.retryAfter ?? Math.min(1000 * 2 ** (attempt - 1), 30_000);
      this.#log(`IGDB ${path}: ${outcome.reason}, trying again in ${Math.round(wait / 1000)} s`);
      // A rate limit concerns every request, a broken answer only this one.
      if (outcome.kind === "slow-down") this.#limiter.pause(wait);
      else await this.#clock.sleep(wait);
    }
  }

  async #send(path: string, body: string, token: string): Promise<Outcome> {
    this.#requests += 1;
    try {
      const response = await fetch(`${this.#apiUrl}/${path}`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Client-ID": this.#credentials.clientId,
          Authorization: `Bearer ${token}`,
        },
        body,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      });
      if (response.ok) return { kind: "ok", body: await response.json() };
      const reason = `${response.status} ${(await response.text()).slice(0, 300)}`.trim();
      if (response.status === 401) return { kind: "unauthorized", reason };
      if (response.status === 429) {
        return { kind: "slow-down", reason: "429 Too Many Requests", retryAfter: retryAfter(response.headers) };
      }
      if (response.status >= 500 || response.status === 408 || response.status === 413) {
        return { kind: "broken", reason };
      }
      return { kind: "refused", reason };
    } catch (error) {
      return { kind: "broken", reason: describeError(error) };
    }
  }

  #accessToken(): Promise<string> {
    this.#token ??= this.#requestToken().catch((error: unknown) => {
      this.#token = null;
      throw error;
    });
    return this.#token;
  }

  async #requestToken(): Promise<string> {
    const response = await fetch(this.#tokenUrl, {
      method: "POST",
      // In the body rather than the URL, so the secret can't end up in a log of URLs.
      body: new URLSearchParams({
        client_id: this.#credentials.clientId,
        client_secret: this.#credentials.clientSecret,
        grant_type: "client_credentials",
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT),
    });
    if (!response.ok) {
      throw new IgdbRequestError(
        `Twitch refused the IGDB credentials with status ${response.status}. Check IGDB_CLIENT_ID and IGDB_CLIENT_SECRET.`,
      );
    }
    const answer = (await response.json()) as { access_token?: unknown };
    if (typeof answer.access_token !== "string") throw new IgdbRequestError("Twitch gave no access token.");
    return answer.access_token;
  }
}

type Outcome =
  | { kind: "ok"; body: unknown }
  | { kind: "unauthorized" | "refused" | "slow-down" | "broken"; reason: string; retryAfter?: number | undefined };
