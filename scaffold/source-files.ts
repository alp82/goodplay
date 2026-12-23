import { keyOf, type Names } from "./names.ts";

/** Its place in core/sources.ts */
export const entry = ({ kebab, title }: Names): string => `  ${keyOf(kebab)}: {
    title: ${JSON.stringify(title)},
    // SCAFFOLD: where its credit leads, and what we have from it, for the foot of every page: "Some critics".
    url: "https://${kebab}.example/",
    gives: "Names",
    // SCAFFOLD: IGDB's number for it: select id, name from terms where kind = 'external-source'
    numberAtIgdb: 0,
  },`;

/** core/db/migrations/ */
export const migration = ({ snake, title }: Names): string => `-- What ${title} says about games. Which game an id is gets decided in external_ids.
create table ${snake}_items (
  id text primary key,
  -- SCAFFOLD: a column for everything that the terms allow us to keep, and for nothing else.
  name text,
  checked_at timestamptz not null
);
comment on column ${snake}_items.name is 'Null when ${title.replaceAll("'", "''")} doesn''t know the id';
`;

/** core/<name>/index.ts */
export const index = ({ pascal }: Names): string => `/** The way into this source. Whatever else is in this folder can change without anybody noticing. */
export { create${pascal}Client, type ${pascal}Client } from "./client.ts";
export { import${pascal}, type ${pascal}ImportOptions } from "./import.ts";
`;

/** core/<name>/client.ts */
export const client = ({ kebab, pascal, title }: Names): string => `import { describeError, retryAfter } from "../http.ts";

// SCAFFOLD: the address from ${title}'s own documentation.
const API_URL = "https://${kebab}.example/games";
/** Says what is asking, and never who. */
const USER_AGENT = "goodplay-import/1.0";
const REQUEST_TIMEOUT = 20_000;

/** What we keep of an answer. Everything else is dropped here. */
export interface ${pascal}Item {
  name: string;
}

export type ${pascal}Answer =
  /** Without an item when it doesn't know the id. */
  | { kind: "answer"; item: ${pascal}Item | null }
  | { kind: "slow-down"; retryAfter: number | undefined }
  | { kind: "error"; reason: string };

export interface ${pascal}Client {
  item(id: string): Promise<${pascal}Answer>;
}

export function create${pascal}Client(options: { apiUrl?: string } = {}): ${pascal}Client {
  const apiUrl = options.apiUrl ?? API_URL;
  return {
    async item(id) {
      try {
        const response = await fetch(\`\${apiUrl}/\${encodeURIComponent(id)}\`, {
          headers: { Accept: "application/json", "User-Agent": USER_AGENT },
          signal: AbortSignal.timeout(REQUEST_TIMEOUT),
        });
        if (response.status === 404) return { kind: "answer", item: null };
        if (response.status === 429 || response.status === 503) return { kind: "slow-down", retryAfter: retryAfter(response.headers) };
        if (!response.ok) return { kind: "error", reason: \`status \${response.status}\` };
        return readItem(await response.json());
      } catch (error) {
        return { kind: "error", reason: error instanceof SyntaxError ? "no valid JSON" : describeError(error) };
      }
    },
  };
}

function readItem(body: unknown): ${pascal}Answer {
  const { name } = (body ?? {}) as Partial<Record<keyof ${pascal}Item, unknown>>;
  return typeof name === "string" ? { kind: "answer", item: { name } } : { kind: "error", reason: "an answer that doesn't look as documented" };
}
`;

/** core/<name>/import.ts */
export const importer = ({ camel, pascal, title }: Names): string => `import type { Database } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { type Clock, sleepUntil, systemClock } from "../limiter.ts";
import type { ${pascal}Client } from "./client.ts";
import { dueIds, storeItem } from "./items.ts";

const DAY = 24 * 60 * 60 * 1000;
// SCAFFOLD: the rate that ${title}'s terms allow, with a sentence that says so.
const SPACING = 1000;
/** After this many refusals or errors in a row the run ends. The next one goes on from the same place. */
const MOST_IN_A_ROW = 6;
const FIRST_WAIT = 30_000;
const LONGEST_WAIT = 15 * 60_000;

export interface ${pascal}ImportOptions {
  sql: Database;
  client: ${pascal}Client;
  /** Questions in this run at most. */
  limit?: number;
  /** Answers younger than this are left alone. */
  maxAgeDays?: number;
  signal?: AbortSignal;
  clock?: Clock;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface ${pascal}ImportResult {
  asked: number;
  stored: number;
  ended: "nothing left" | "limit reached" | "stopped" | "refused" | "too many errors";
}

/**
 * Asks about every game that has an id at ${title}, the best known first. Every
 * answer is stored before the next question, so a run can stop at any moment.
 */
export function import${pascal}(options: ${pascal}ImportOptions): Promise<${pascal}ImportResult> {
  return withLock(options.sql, LOCK.${camel}, ${JSON.stringify(`Another import from ${title} is running on this database.`)}, () => work(options));
}

/** As long as the source says, and longer each time that it refuses. */
const waitAfter = (refusals: number, told = 0): number => Math.max(told, Math.min(FIRST_WAIT * 2 ** (refusals - 1), LONGEST_WAIT));

async function work(options: ${pascal}ImportOptions): Promise<${pascal}ImportResult> {
  const { sql, client, signal, limit = Infinity, maxAgeDays = 30, clock = systemClock, now = () => new Date(), log = () => {} } = options;
  const due = await dueIds(sql, new Date(now().getTime() - maxAgeDays * DAY));
  let [asked, stored, refusals, errors, place] = [0, 0, 0, 0, 0];
  let nextCall = clock.now();
  const done = (ended: ${pascal}ImportResult["ended"]): ${pascal}ImportResult => ({ asked, stored, ended });

  for (;;) {
    const id = due[place];
    if (id === undefined) return done("nothing left");
    if (asked >= limit) return done("limit reached");
    await sleepUntil(clock, nextCall, signal);
    if (signal?.aborted) return done("stopped");
    asked += 1;
    nextCall = clock.now() + SPACING;
    const answer = await client.item(id);
    if (answer.kind === "slow-down") {
      refusals += 1;
      if (refusals >= MOST_IN_A_ROW) return done("refused");
      const wait = waitAfter(refusals, answer.retryAfter);
      log(\`${title.replaceAll("`", "'")} asks us to slow down. Waiting \${Math.round(wait / 1000)} s.\`);
      nextCall = clock.now() + wait;
      continue;
    }
    refusals = 0;
    place += 1;
    // An outage must not wipe what we know, so an error leaves the last answer in place.
    if (answer.kind === "error") {
      log(\`\${id}: \${answer.reason}\`);
      errors += 1;
      if (errors >= MOST_IN_A_ROW) return done("too many errors");
      continue;
    }
    errors = 0;
    await storeItem(sql, id, answer.item, now());
    stored += 1;
  }
}
`;

/** core/<name>/items.ts */
export const items = ({ kebab, snake, pascal }: Names): string => `import type { Database } from "../db/client.ts";
import { claimedIds } from "../matching/counts.ts";
import type { ${pascal}Item } from "./client.ts";

/** Asking about an id doesn't mean that we rely on it. What comes back counts for a game once the id is verified. */
export async function dueIds(sql: Database, before: Date): Promise<string[]> {
  const rows = await sql<{ id: string }[]>\`
    select e.external_id as id
    from \${claimedIds(sql, "${kebab}")} e
    join games g on g.id = e.game_id and g.removed_at is null
    left join catalog c on c.game_id = g.id
    left join ${snake}_items i on i.id = e.external_id
    where e.decision <> 'rejected' and (i.id is null or i.checked_at <= \${before})
    group by e.external_id
    order by max(c.popularity) desc nulls last, e.external_id\`;
  return rows.map((row) => row.id);
}

export async function storeItem(sql: Database, id: string, item: ${pascal}Item | null, at: Date): Promise<void> {
  await sql\`
    insert into ${snake}_items (id, name, checked_at) values (\${id}, \${item?.name ?? null}, \${at})
    on conflict (id) do update set name = excluded.name, checked_at = excluded.checked_at\`;
}
`;

/** cli/<name>.ts */
export const command = ({ kebab, pascal, title }: Names): string => `import { readOrigin } from "../core/igdb/store.ts";
import { create${pascal}Client, import${pascal} } from "../core/${kebab}/index.ts";
import { readFlags, run, wholeNumber } from "./run.ts";

const flags = readFlags(["limit"]);
const limit = wholeNumber("limit", flags.limit);

await run(async ({ sql, signal, log }) => {
  if ((await readOrigin(sql)) !== "igdb") throw new Error(${JSON.stringify(`${title} knows real games only. Import the real catalog first.`)});
  const client = create${pascal}Client();
  const result = await import${pascal}({ sql, client, signal, log, ...(limit === undefined ? {} : { limit }) });
  log(\`\${result.asked} questions, \${result.stored} answers stored, ended because: \${result.ended}.\`);
  if (result.ended !== "nothing left") log("Run the same command again to go on from here.");
});
`;
