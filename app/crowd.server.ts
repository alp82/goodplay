import { data } from "react-router";
import { networkOf } from "../core/accounts/index.ts";
import { inCommon } from "../core/in-common.ts";
import { LANGUAGE, withoutRoot } from "../core/language.ts";
import { PICTURES } from "../core/pictures/address.ts";
import { NETWORK_HEADER } from "./account/network.ts";
import { MOST_BYTES, receive } from "./body.ts";
import { standInFor } from "./stand-in.server.ts";
import { tally } from "./tally.server.ts";
import { tryAgain, wrong, wrongTitles } from "./texts/frame.tsx";

/** A page that isn't there by then is hardly coming, and trying again is quicker. */
const LONGEST = 8_000;
/** Seconds. */
export const TRY_AGAIN_AFTER = 5;

interface Limits {
  /** Milliseconds that anybody waits. */
  longest: number;
  /** So many are here, waiting or with their answer being made. The next one is turned away at once. */
  atOnce: number;
  /** So many answers are made at the same time. More would only take turns, and all of them come later. */
  atWork: number;
  /** The same two for one network. Whoever asks for everything at once waits behind themselves, and not in front of others. */
  forOne: number;
  forOneAtWork: number;
}

/** At 100 pages a second whoever is last waits about two seconds. A browser asks for two or three at once, and many people can be behind one address. */
const PAGES: Limits = { longest: LONGEST, atOnce: 200, atWork: 16, forOne: 24, forOneAtWork: 2 };
/** A name that somebody types costs the database as much as five pages. So these have a line of their own, and leave it time for the others. */
const SEARCHES: Limits = { longest: LONGEST, atOnce: 60, atWork: 4, forOne: 12, forOneAtWork: 2 };

/** Lists of accounts and answers about a taste stand in lines of their own further on, which are fair to everybody (`turns.ts`, `crew.ts`). Here they only don't wait for ever. */
const ELSEWHERE: Limits = { longest: LONGEST, atOnce: 200, atWork: 200, forOne: 200, forOneAtWork: 200 };

/**
 * Pictures that we don't have yet. A page can want a hundred at once, and its
 * browser asks for all of them together. They wait for IGDB and cost us next to
 * nothing, but nobody's flood of them may stand in front of the pages.
 */
const PICTURES_TO_COME: Limits = { longest: LONGEST, atOnce: 1_000, atWork: 16, forOne: 300, forOneAtWork: 8 };

const LATER = { "Retry-After": String(TRY_AGAIN_AFTER), "Cache-Control": "no-store" };
const turnedAway = (status: 429 | 503) => data(null, { status, headers: LATER });

/** There is no place for somebody, which is clear before anything was done for them. */
export class NoPlace extends Error {
  readonly status: 429 | 503;

  constructor(status: 429 | 503) {
    super("There is no place");
    this.name = "NoPlace";
    this.status = status;
  }
}
/** By its name, because the line may be of the other language's build, which has a class of its own. */
const isNoPlace = (error: unknown): error is NoPlace => error instanceof Error && error.name === "NoPlace";

/** Always the same few letters, because making a whole page for each of thousands is what they would need to bring the site down. */
const FULL = `<!doctype html>
<html lang="${LANGUAGE}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${wrongTitles.busy}</title>
<style>body{display:grid;place-content:center;justify-items:center;min-height:90vh;background:#17111f;color:#f4eefb;font:1.125rem/1.5 system-ui,sans-serif;text-align:center}a{padding:.75rem 1.5rem;border-radius:.5rem;background:#f4eefb;color:#17111f;font-weight:700;text-decoration:none}</style>
<h1>${wrong.busy}</h1>
<a href="">${tryAgain}</a>
`;
const FULL_HEADERS = { ...LATER, "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'" };

interface Place {
  network: string | null;
  begin: () => void;
}

/**
 * Everybody who waits for an answer. Nobody waits for ever, and no more wait
 * than can be served, however many come. An answer keeps its place until its
 * last query is done, also when nobody waits for it any more. Otherwise a slow
 * database would have more and more to do for people who have left.
 */
export class Crowd {
  readonly #limits: Limits;
  readonly #from = new Map<string | null, { here: number; atWork: number }>();
  readonly #line: Place[] = [];
  #here = 0;
  #atWork = 0;

  constructor(limits: Partial<Limits> = {}) {
    this.#limits = { ...PAGES, ...limits };
  }

  /** `network` is null for whoever can't be told apart. `gone` ends when nobody waits any more. */
  serve<Answer>(network: string | null, make: () => Promise<Answer>, gone?: AbortSignal): Promise<Answer> {
    const { atOnce, forOne, longest } = this.#limits;
    if (this.#here >= atOnce) return Promise.reject(new NoPlace(503));
    if (network !== null && this.#of(network).here >= forOne) return Promise.reject(new NoPlace(429));
    this.#here += 1;
    this.#of(network).here += 1;
    return new Promise((resolve, reject) => {
      const giveUp = () => {
        const at = this.#line.indexOf(place);
        if (at >= 0) {
          this.#line.splice(at, 1);
          this.#leave(network);
        }
        reject(turnedAway(503));
      };
      const timer = setTimeout(giveUp, longest);
      gone?.addEventListener("abort", giveUp, { once: true });
      const begin = async () => {
        this.#atWork += 1;
        this.#of(network).atWork += 1;
        try {
          resolve(await make());
        } catch (error) {
          reject(error);
        } finally {
          clearTimeout(timer);
          this.#atWork -= 1;
          this.#of(network).atWork -= 1;
          this.#leave(network);
          this.#goOn();
        }
      };
      const place: Place = { network, begin: () => void begin() };
      this.#line.push(place);
      this.#goOn();
    });
  }

  /** The first in line whose network isn't at work with enough already. */
  #goOn(): void {
    const { atWork, forOneAtWork } = this.#limits;
    while (this.#atWork < atWork) {
      const at = this.#line.findIndex(({ network }) => network === null || this.#of(network).atWork < forOneAtWork);
      if (at < 0) return;
      this.#line.splice(at, 1)[0]!.begin();
    }
  }

  #of(network: string | null): { here: number; atWork: number } {
    const known = this.#from.get(network) ?? { here: 0, atWork: 0 };
    this.#from.set(network, known);
    return known;
  }

  #leave(network: string | null): void {
    this.#here -= 1;
    const own = this.#of(network);
    own.here -= 1;
    if (own.here === 0) this.#from.delete(network);
  }
}

/** Both languages stand in the same lines. */
const { apps, pages, searches, elsewhere, pictures } = inCommon("crowds", () => ({
  /** Apps share hosted networks. Turns inside this line give each account one tool at a time. */
  apps: new Crowd({ longest: LONGEST, atOnce: 64, atWork: 12, forOne: 64, forOneAtWork: 12 }),
  pages: new Crowd(PAGES), searches: new Crowd(SEARCHES), elsewhere: new Crowd(ELSEWHERE), pictures: new Crowd(PICTURES_TO_COME),
}));
/** On this computer everybody has the same address, and nobody is a stranger. */
const HERE = /^(127\.|unknown$|0:0:0$)/;

function lineFor(pathname: string, searchParams: URLSearchParams): Crowd {
  if (pathname === "/mcp") return apps;
  if (pathname.startsWith(PICTURES)) return pictures;
  if (pathname === "/taste/named" || searchParams.get("q")) return searches;
  return pathname === "/account/list" || pathname.startsWith("/taste/") ? elsewhere : pages;
}

/** Whatever goes wrong with a picture, a browser gets something to draw. It keeps none of it, and neither does a proxy. */
async function orStandIn(answer: Promise<Response>, size: string, gone: AbortSignal): Promise<Response> {
  const status = await answer.then((response) => (response.ok ? response : response.status), (error: unknown) => {
    if (!gone.aborted) tally.noteTurnedAway();
    return isNoPlace(error) ? error.status : 503;
  });
  if (typeof status !== "number") return status;
  return new Response(standInFor(size), { status, headers: { "Content-Type": "image/png", "Cache-Control": "no-store", ...(status >= 429 && LATER) } });
}

/** Around every page and every answer. A monitor always gets in, because it asks about exactly this. */
export async function inTurn(request: Request, make: () => Promise<Response>, most = MOST_BYTES): Promise<Response> {
  const url = new URL(request.url);
  const pathname = withoutRoot(url.pathname);
  if (pathname === "/health") return make();
  const network = networkOf(request.headers.get(NETWORK_HEADER));
  if (request.method === "POST" && request.body) {
    const refusal = await receive(request, most, LONGEST, network, PAGES.forOne);
    if (typeof refusal === "number") return new Response(FULL, { status: refusal, headers: { ...FULL_HEADERS, Connection: "close" } });
    if (refusal) return refusal;
  }
  const answer = lineFor(pathname, url.searchParams).serve(HERE.test(network) ? null : network, make, request.signal);
  if (pathname.startsWith(`${PICTURES}/`)) return orStandIn(answer, pathname.split("/")[2]!, request.signal);
  try {
    return await answer;
  } catch (error) {
    if (isNoPlace(error)) return new Response(FULL, { status: error.status, headers: FULL_HEADERS });
    throw error;
  }
}
