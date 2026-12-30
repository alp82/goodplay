import { createHmac, randomBytes } from "node:crypto";
import { clearApps, Accounts, type AccountSettings, type Caller, networkOf, originFor, Post, readAccountSettings, sendWith } from "../../core/accounts/index.ts";
import { inCommon } from "../../core/in-common.ts";
import { logLine } from "../../core/log.ts";
import { sql } from "../database.server";
import { NETWORK_HEADER } from "./network.ts";

/** A computer has few names of its own, and somebody could make up any number of them. */
const MOST_ORIGINS = 8;

interface Kept {
  settings: AccountSettings | null;
  post: Post | null;
}
/** Each language has its own, because they write the mails. What they keep and count is in the database, and what they send with is for both. */
const byOrigin = new Map<string, Accounts>();

// The development server loads this module again after every change, and mails may still be waiting.
const kept = globalThis as { goodplayAccounts?: Kept };

function setUp(): Kept {
  const settings = readAccountSettings();
  if (settings) setInterval(() => void clearApps(sql).catch(() => {}), 10 * 60_000).unref();
  if (!settings) logLine("There are no accounts, because GOODPLAY_SECRET is not set. See .env.example.");
  return { settings, post: settings?.mail ? new Post(sendWith(settings.mail)) : null };
}

/** Without accounts only this process can recognise a trip. Never reuse a session signature. */
const local = inCommon("trip secret", () => randomBytes(32));
export function steamTripSecret() {
  const { settings } = (kept.goodplayAccounts ??= setUp());
  return createHmac("sha256", settings?.secret ?? local).update("GoodPlay Steam library trip").digest("hex");
}

/** Everything about accounts at the address that this request came to, or null when nobody can have one there. */
export function accountsFor(request: Request): Accounts | null {
  const { settings, post } = (kept.goodplayAccounts ??= setUp());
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
export function isFromHere(request: Request, { origin }: Pick<Accounts, "origin">): boolean {
  const site = request.headers.get("sec-fetch-site");
  return request.headers.get("origin") === origin && (site === null || site === "same-origin");
}

/** Whether the browser says that somebody is signed in. Only `who` knows whether that is true. */
export const hasSession = (request: Request) => /(?:^|;\s*)(?:__Host-)?goodplay\.session_token=[^;]/.test(request.headers.get("cookie") ?? "");

/** For answers that are about one person. */
export function own(headers = new Headers()): Headers {
  headers.set("cache-control", "no-store");
  return headers;
}

/** The address is validated by the report route. No user text enters a letter. */
export function reportList(to: string, origin: string, token: string) {
  const url = origin + "/shared-list/" + token;
  kept.goodplayAccounts?.post?.add(async () => ({ to, subject: "GoodPlay · List report / Listenmeldung", text: url, html: url }));
}
