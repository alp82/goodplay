import { createHmac } from "node:crypto";
import { isIPv4, isIPv6 } from "node:net";
import { logLine } from "../log.ts";
import type { Database, Queryable } from "../db/client.ts";

const [MINUTE, HOUR] = [60, 3600];

/**
 * So many tries in so many seconds. An address that nobody has an account with
 * counts just the same, or the limit itself would tell which ones exist.
 */
const LIMITS = {
  /** Mails to one address, whoever asks for them. No longer than a link works, or a stranger could use them up and leave nobody a way in. */
  "mail to": [4, 30 * MINUTE],
  "mails from": [20, HOUR],
  /** All links that people ask for, from everywhere together. GoodPlay is no use to somebody who wants to fill strangers' mailboxes. */
  "mails of all": [300, HOUR],
  /** Passwords for one address. Somebody who gets shut out this way still has the link by mail and all other ways. */
  "password for": [10, 15 * MINUTE],
  "passwords from": [40, 15 * MINUTE],
  /** Links that are opened, and visits to Google, Steam or Discord that begin or end. */
  "links from": [60, 15 * MINUTE],
  "ways from": [60, 15 * MINUTE],
  /** Changes to one account's list, and looks at it. Every open page asks now and then. */
  "list of": [600, 5 * MINUTE],
  "published by": [30, HOUR],
  "published from": [100, HOUR],
  "reported from": [5, HOUR],
  "reports of all": [100, HOUR],
  "reported list": [1, HOUR],
  "collections from": [1800, 5 * MINUTE],
  "apps from": [600, HOUR],
  "apps of all": [30_000, HOUR],
  "renewals for": [12, 15 * MINUTE],
  "apps for": [20, HOUR],
  "oauth from": [300, 15 * MINUTE],
  "calls from": [1200, 5 * MINUTE],
  "calls for": [300, 5 * MINUTE],
  "searches for": [1000, 5 * MINUTE],
  "writes for": [3000, HOUR],
  // Even a full import must leave room to take it all back.
  "undos for": [60, HOUR],
} as const;

export type Limit = keyof typeof LIMITS;

/** Counts tries in the database, so that a restart or a second server doesn't forget them. */
export class Limits {
  readonly #sql: Database;
  readonly #secret: string;

  constructor(sql: Database, secret: string) {
    this.#sql = sql;
    this.#secret = secret;
  }

  /** Nobody who reads the table learns an address from it. */
  key = (limit: Limit, whom: string) => createHmac("sha256", this.#secret).update(`tries ${limit} ${whom}`).digest("base64url");

  /** Counts a try. Null when it is fine, or else the seconds until the next one is. */
  async take(limit: Limit, whom: string, cost = 1, sql: Queryable = this.#sql): Promise<number | null> {
    const [most, seconds] = LIMITS[limit];
    const [row] = await sql<[{ tries: number; left: number }]>`
      insert into account_tries as t (key, tries, ends_at) values (${this.key(limit, whom)}, ${cost}, now() + ${seconds} * interval '1 second')
      on conflict (key) do update set
        tries = case when t.ends_at <= now() then excluded.tries else t.tries + excluded.tries end,
        ends_at = case when t.ends_at <= now() then excluded.ends_at else t.ends_at end
      returning tries, ceil(extract(epoch from ends_at - now()))::int as left`;
    // A single warning when the shared counter crosses 80%, even across several servers.
    if (limit === "apps of all" && row.tries >= most * 0.8 && row.tries - cost < most * 0.8) {
      logLine(`Warning: MCP registrations ${row.tries} of ${most}`);
    }
    return row.tries > most ? Math.max(1, row.left) : null;
  }

  /** Counts for one after the other, up to the first that says no. So whoever has tried too often uses up nothing of anybody else's. */
  async takeAll(...tries: [Limit, string][]): Promise<number | null> {
    for (const [limit, whom] of tries) {
      const wait = await this.take(limit, whom);
      if (wait) return wait;
    }
    return null;
  }
}

/**
 * Whom to count as one: an IPv4 address, or the first three groups of an IPv6
 * one, because a single customer can have everything behind them. Visits whose
 * address isn't known share one count.
 */
export function networkOf(address: string | null | undefined): string {
  const ip = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address ?? "")?.[1] ?? address ?? "";
  if (isIPv4(ip)) return ip;
  if (!isIPv6(ip)) return "unknown";
  const [before = "", after] = ip.split("%")[0]!.split("::");
  const groups = (side: string | undefined) => (side ? side.split(":") : []);
  const [left, right] = [groups(before), groups(after)];
  const zeros = Array.from({ length: Math.max(0, 8 - left.length - right.length) }, () => "0");
  return [...left, ...(after === undefined ? [] : zeros), ...right].slice(0, 3).map((group) => Number.parseInt(group, 16).toString(16)).join(":");
}
