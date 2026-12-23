import { Accounts, type Caller } from "../../core/accounts/accounts.ts";
import { networkOf } from "../../core/accounts/limits.ts";
import { Post, sendWith } from "../../core/accounts/mail.ts";
import { type AccountSettings, originFor, readAccountSettings } from "../../core/accounts/settings.ts";
import { sql } from "../database.server";

/** The server writes the address of whoever asks into this header, and drops one that comes from outside. See `server.ts`. */
export const NETWORK_HEADER = "x-goodplay-network";
/** A computer has few names of its own, and somebody could make up any number of them. */
const MOST_ORIGINS = 8;

interface Kept {
  settings: AccountSettings | null;
  post: Post | null;
  byOrigin: Map<string, Accounts>;
}

// The development server loads this module again after every change, and mails may still be waiting.
const kept = globalThis as { goodplayAccounts?: Kept };

function setUp(): Kept {
  const settings = readAccountSettings();
  if (!settings) console.log("There are no accounts, because GOODPLAY_SECRET is not set. See .env.example.");
  return { settings, post: settings?.mail ? new Post(sendWith(settings.mail)) : null, byOrigin: new Map() };
}

/** Everything about accounts at the address that this request came to, or null when nobody can have one there. */
export function accountsFor(request: Request): Accounts | null {
  const { settings, post, byOrigin } = (kept.goodplayAccounts ??= setUp());
  const origin = settings && originFor(settings, request.headers.get("host") ?? new URL(request.url).host);
  if (!settings || !origin) return null;
  const known = byOrigin.get(origin);
  if (known) return known;
  if (byOrigin.size >= MOST_ORIGINS) byOrigin.clear();
  const accounts = new Accounts(sql, settings, origin, post);
  byOrigin.set(origin, accounts);
  return accounts;
}

export const callerOf = (request: Request): Caller => ({ headers: request.headers, network: networkOf(request.headers.get(NETWORK_HEADER)) });

/** Whether a page of ours sent this. Another site can make a browser send something, and then the browser says so. */
export function isFromHere(request: Request, { origin }: Accounts): boolean {
  const site = request.headers.get("sec-fetch-site");
  return request.headers.get("origin") === origin && (site === null || site === "same-origin");
}

/** Whether the browser says that somebody is signed in. Only `who` knows whether that is true. */
export const hasSession = (request: Request) => /(?:^|;\s*)(?:__Secure-)?goodplay\.session_token=[^;]/.test(request.headers.get("cookie") ?? "");

/** For answers that are about one person. */
export function own(headers = new Headers()): Headers {
  headers.set("cache-control", "no-store");
  return headers;
}

/** Says what went wrong without the error itself, which can hold an address or somebody's games. */
export function report(what: string, error: unknown): void {
  console.error(`${what} failed: ${error instanceof Error ? error.name : "unknown error"}`);
}
