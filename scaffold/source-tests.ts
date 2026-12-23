import type { Names } from "./names.ts";

/** made-up/fake-<name>.ts */
export const fake = ({ pascal, title }: Names): string => `import { createServer } from "node:http";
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
    const id = decodeURIComponent((request.url ?? "").replace(/.*\\//, ""));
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
`;

/** test/<name>.test.ts */
export const test = ({ kebab, snake, pascal }: Names): string => `import { beforeEach, expect, onTestFinished, test } from "vitest";
import { create${pascal}Client, import${pascal}, type ${pascal}ImportOptions } from "../core/${kebab}/index.ts";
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
`;
