import { data } from "react-router";
import { networkOf } from "../core/accounts/index.ts";
import { NETWORK_HEADER } from "./account/network.ts";

/** A page that isn't there by then is hardly coming, and trying again is quicker. */
const LONGEST = 8_000;
/** At 90 pages a second whoever is last waits about two seconds. More would only wait longer, and then get nothing. */
const MOST_AT_ONCE = 200;
/** A browser asks for two or three at once. Whoever is behind one address with many others still gets through. */
const MOST_FOR_ONE = 24;
/** Seconds. */
export const TRY_AGAIN_AFTER = 5;

const turnedAway = (status: 429 | 503) => data(null, { status, headers: { "Retry-After": String(TRY_AGAIN_AFTER), "Cache-Control": "no-store" } });

/**
 * Everybody who waits for an answer. Nobody waits for ever, and no more wait
 * than can be served, however many come. An answer keeps its place until its
 * last query is done, also when nobody waits for it any more. Otherwise a slow
 * database would have more and more to do for people who have left.
 */
export class Crowd {
  readonly #limits: { longest: number; atOnce: number; forOne: number };
  readonly #from = new Map<string, number>();
  #waiting = 0;

  constructor({ longest = LONGEST, atOnce = MOST_AT_ONCE, forOne = MOST_FOR_ONE } = {}) {
    this.#limits = { longest, atOnce, forOne };
  }

  /** `network` is null for whoever can't be told apart. */
  async serve<Answer>(network: string | null, make: () => Promise<Answer>): Promise<Answer> {
    const { longest, atOnce, forOne } = this.#limits;
    if (network !== null && (this.#from.get(network) ?? 0) >= forOne) throw turnedAway(429);
    if (this.#waiting >= atOnce) throw turnedAway(503);
    this.#count(network, 1);
    const made = make().finally(() => this.#count(network, -1));
    let timer: NodeJS.Timeout | undefined;
    const tooLate = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(turnedAway(503)), longest);
    });
    return Promise.race([made, tooLate]).finally(() => clearTimeout(timer));
  }

  #count(network: string | null, by: 1 | -1): void {
    this.#waiting += by;
    if (network === null) return;
    const now = (this.#from.get(network) ?? 0) + by;
    if (now > 0) this.#from.set(network, now);
    else this.#from.delete(network);
  }
}

const crowd = new Crowd();
/** On this computer everybody has the same address, and nobody is a stranger. */
const HERE = /^(127\.|unknown$|0:0:0$)/;

/** Around every page and every answer. A monitor always gets in, because it asks about exactly this. */
export function inTurn(request: Request, make: () => Promise<Response>): Promise<Response> {
  if (new URL(request.url).pathname === "/health") return make();
  const network = networkOf(request.headers.get(NETWORK_HEADER));
  return crowd.serve(HERE.test(network) ? null : network, make);
}
