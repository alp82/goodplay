import { addScript } from "./command.ts";
import type { Names } from "./names.ts";
import type { Plan } from "./plan.ts";

/** A source that is asked about one game after another, by the id that IGDB knows. */
export function addSource(plan: Plan, names: Names, number: string): string[] {
  const { kebab, snake, camel, pascal, title } = names;
  addScript(plan, names);

  const locks = [...plan.read("core/db/locks.ts").matchAll(/471_(\d{3})/g)].map(([, last]) => Number(last));
  plan.above("core/db/locks.ts", "} as const;", `  ${camel}: 471_${String(Math.max(...locks) + 1).padStart(3, "0")},`);
  plan.replace("test/support/database.ts", "    truncate catalog_origin,", `    truncate ${snake}_items, catalog_origin,`);

  plan.create(`core/db/migrations/${number}_${snake}.sql`, `-- What ${title} says about games. Which game an id is gets decided in external_ids.
create table ${snake}_items (
  id text primary key,
  -- SCAFFOLD: a column for everything that the terms allow us to keep, and for nothing else.
  name text,
  checked_at timestamptz not null
);
comment on column ${snake}_items.name is 'Null when ${title.replaceAll("'", "''")} doesn''t know the id';
`);

  plan.create(`core/${kebab}/client.ts`, `import { describeError, retryAfter } from "../http.ts";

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
  | { kind: "item"; item: ${pascal}Item }
  | { kind: "unknown" }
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
        if (response.status === 404) return { kind: "unknown" };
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
  return typeof name === "string" ? { kind: "item", item: { name } } : { kind: "error", reason: "an answer that doesn't look as documented" };
}
`);

  plan.create(`core/${kebab}/import.ts`, `import type { Database } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { type Clock, sleepUntil, systemClock } from "../limiter.ts";
import type { ${pascal}Client, ${pascal}Item } from "./client.ts";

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

async function work(options: ${pascal}ImportOptions): Promise<${pascal}ImportResult> {
  const { sql, client, signal, limit = Infinity, maxAgeDays = 30, clock = systemClock, now = () => new Date(), log = () => {} } = options;
  const due = await dueIds(sql, new Date(now().getTime() - maxAgeDays * DAY));
  let [asked, stored, refusals, errors, place] = [0, 0, 0, 0, 0];
  let nextCall = clock.now();
  const done = (ended: ${pascal}ImportResult["ended"]): ${pascal}ImportResult => ({ asked, stored, ended });

  while (place < due.length) {
    if (asked >= limit) return done("limit reached");
    await sleepUntil(clock, nextCall, signal);
    if (signal?.aborted) return done("stopped");
    const id = due[place]!;
    asked += 1;
    nextCall = clock.now() + SPACING;
    const answer = await client.item(id);
    if (answer.kind === "slow-down") {
      refusals += 1;
      if (refusals >= MOST_IN_A_ROW) return done("refused");
      const wait = Math.max(answer.retryAfter ?? 0, Math.min(FIRST_WAIT * 2 ** (refusals - 1), LONGEST_WAIT));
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
    await storeItem(sql, id, answer.kind === "item" ? answer.item : null, now());
    stored += 1;
  }
  return done("nothing left");
}

/** Asking about an id doesn't mean that we rely on it. What comes back counts for a game once the id is verified. */
async function dueIds(sql: Database, before: Date): Promise<string[]> {
  const rows = await sql<{ id: string }[]>\`
    select e.external_id as id
    from external_ids e
    join games g on g.id = e.game_id and g.removed_at is null
    left join catalog c on c.game_id = g.id
    left join ${snake}_items i on i.id = e.external_id
    where e.source = '${kebab}' and e.decision <> 'rejected' and (i.id is null or i.checked_at <= \${before})
    group by e.external_id
    order by max(c.popularity) desc nulls last, e.external_id\`;
  return rows.map((row) => row.id);
}

async function storeItem(sql: Database, id: string, item: ${pascal}Item | null, at: Date): Promise<void> {
  await sql\`
    insert into ${snake}_items (id, name, checked_at) values (\${id}, \${item?.name ?? null}, \${at})
    on conflict (id) do update set name = excluded.name, checked_at = excluded.checked_at\`;
}
`);

  plan.create(`cli/${kebab}.ts`, `import { readOrigin } from "../core/igdb/store.ts";
import { create${pascal}Client } from "../core/${kebab}/client.ts";
import { import${pascal} } from "../core/${kebab}/import.ts";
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
`);

  plan.create(`made-up/fake-${kebab}.ts`, `import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface Fake${pascal} {
  apiUrl: string;
  /** Every id that was asked for, in order, with the name the program gave itself. */
  asked: { id: string; userAgent: string | undefined }[];
  /** Called before each answer. A returned status is sent instead. */
  interfere: ((id: string) => { status: number; headers?: Record<string, string> } | undefined) | null;
  close(): Promise<void>;
}

/** Answers like ${title}, about these items and no others. */
export async function startFake${pascal}(items: Map<string, { name: string }>): Promise<Fake${pascal}> {
  const server = createServer((request, response) => {
    const id = decodeURIComponent(request.url!.split("/").at(-1)!);
    fake.asked.push({ id, userAgent: request.headers["user-agent"] });
    const interference = fake.interfere?.(id);
    if (interference) return response.writeHead(interference.status, interference.headers).end();
    const item = items.get(id);
    if (!item) return response.writeHead(404).end();
    return response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(item));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const fake: Fake${pascal} = {
    apiUrl: \`http://127.0.0.1:\${(server.address() as AddressInfo).port}\`,
    asked: [],
    interfere: null,
    close: () =>
      new Promise((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
  return fake;
}
`);

  plan.create(`test/${kebab}.test.ts`, `import { beforeEach, expect, onTestFinished, test } from "vitest";
import { create${pascal}Client } from "../core/${kebab}/client.ts";
import { import${pascal}, type ${pascal}ImportOptions } from "../core/${kebab}/import.ts";
import { startFake${pascal} } from "../made-up/fake-${kebab}.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { fastClock, importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
beforeEach(() => emptyDatabase(sql));

const DAY = 24 * 60 * 60 * 1000;

/** Three games with an id, one of which the source doesn't know. */
async function setup() {
  await importMadeUpCatalog(sql);
  await sql\`insert into external_ids (game_id, source, external_id) select id, '${kebab}', 'id-' || igdb_id from games where igdb_id in (1, 2, 22)\`;
  const items = new Map([["id-1", { name: "Made-up one" }], ["id-2", { name: "Made-up two" }]]);
  const fake = await startFake${pascal}(items);
  onTestFinished(() => fake.close());
  let time = new Date("2026-12-02T00:00:00Z");
  return {
    items, fake,
    run: (more: Partial<${pascal}ImportOptions> = {}) => import${pascal}({ sql, client: create${pascal}Client(fake), clock: fastClock, now: () => time, ...more }),
    passDays(days: number) {
      time = new Date(time.getTime() + days * DAY);
    },
  };
}

const stored = async () => Object.fromEntries((await sql<{ id: string; name: string | null }[]>\`select id, name from ${snake}_items\`).map(({ id, name }) => [id, name]));

test("stores what the source says, and names the program and nobody", async () => {
  const { run, fake } = await setup();
  expect(await run()).toEqual({ asked: 3, stored: 3, ended: "nothing left" });
  expect(await stored()).toEqual({ "id-1": "Made-up one", "id-2": "Made-up two", "id-22": null });
  expect(new Set(fake.asked.map(({ userAgent }) => userAgent))).toEqual(new Set(["goodplay-import/1.0"]));
});

test("goes on where the last run ended, and asks again only when an answer is old", async () => {
  const { run, passDays } = await setup();
  expect(await run({ limit: 1 })).toMatchObject({ stored: 1, ended: "limit reached" });
  expect(await run()).toMatchObject({ stored: 2, ended: "nothing left" });
  expect(await run()).toMatchObject({ asked: 0 });
  passDays(31);
  expect(await run()).toMatchObject({ asked: 3 });
});

test("an outage takes nothing away", async () => {
  const { run, fake, passDays } = await setup();
  await run();
  const before = await stored();
  passDays(31);
  fake.interfere = () => ({ status: 500 });
  expect(await run()).toMatchObject({ asked: 3, stored: 0 });
  expect(await stored()).toEqual(before);
});

test("waits when it is asked to slow down, and then asks the same again", async () => {
  const { run, fake } = await setup();
  fake.interfere = () => (fake.asked.length === 1 ? { status: 429, headers: { "retry-after": "1" } } : undefined);
  expect(await run()).toEqual({ asked: 4, stored: 3, ended: "nothing left" });
  expect(fake.asked[0]!.id).toBe(fake.asked[1]!.id);
});
`);

  return [
    `Read ${title}'s terms first, and write into docs/research/game-data-sources.md what we may keep and show.`,
    `IGDB's name for it, in small letters, has to be the source in external_ids. The scaffold took '${kebab}'.`,
    "Go on with docs/recipes/data-source.md: matching, scores and the credit on the page are still missing.",
  ];
}
