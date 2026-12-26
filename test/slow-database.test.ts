import { beforeAll, expect, test, vi } from "vitest";
import type { Crew } from "../app/calculating/crew.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  open = await openSite(sql);
}, 60_000);

test("a cold page waits for a known origin before showing scores", async () => {
  await sql.begin(async (tx) => {
    await tx`lock table catalog_origin in access exclusive mode`;
    const answer = await open("/games");
    expect(answer.status).toBe(503);
    expect(await answer.text()).not.toContain('class="score-value');
  });
  const answer = await open("/games");
  expect(answer.status).toBe(200);
  expect(await answer.text()).toContain('class="made-up"');
});

/** As a migration does that changes the table of all games. */
const whileLocked = (work: () => Promise<void>) =>
  sql.begin(async (tx) => {
    await tx`lock table catalog in access exclusive mode`;
    await work();
  });

test("while the catalog is locked a page says so and offers to try again, and the others are there at once", async () => {
  // Warm the static route before measuring it, as on a site that has been running.
  await open("/about");
  const failures = vi.spyOn(console, "error").mockImplementation(() => {});
  await whileLocked(async () => {
    // More than there are connections.
    const stuck = Promise.all(Array.from({ length: 12 }, () => open("/games?q=ashfall")));
    const start = performance.now();
    for (const [path, status] of [["/about", 200], ["/no-such-page", 404]] as const) expect((await open(path)).status, path).toBe(status);
    expect(performance.now() - start, "Pages that need no database don't wait for it").toBeLessThan(1_000);
    for (const answer of await stuck) {
      expect(answer.status).toBe(503);
      expect(answer.headers.get("retry-after")).toBe("5");
      const html = await answer.text();
      expect(html).toContain('<header class="site-header">');
      expect(html).toMatch(/<a href="\/games\?q=ashfall" class="button">Try again<\/a>/);
    }
  });
  // The log names the kind of error and its place, and nothing that somebody typed.
  const said = failures.mock.calls.map(([line]) => String(line));
  expect(said.length).toBeGreaterThan(0);
  for (const line of said) expect(line).toMatch(/^\S+Z An answer failed: PostgresError 5(5P03|7014)( at [\w.$<>]+( \(\S+\))?)?$/);
  expect((await open("/games?q=ashfall")).status).toBe(200);
}, 30_000);

test("a query that takes too long is ended, and its connection is free again", async () => {
  const { sql: pages } = (await import("../app/database.server.ts")) as { sql: typeof sql };
  await expect(pages`select pg_sleep(20)`).rejects.toMatchObject({ code: "57014" });
  expect(await pages`select 1 as one`).toEqual([{ one: 1 }]);
}, 15_000);

test("a start while the database is slow leaves no empty table behind, and no empty wall", async () => {
  const covers = async (path: string) => (await (await open(path)).text()).split("data-game=").length - 1;
  vi.spyOn(console, "error").mockImplementation(() => {});
  // The pages have read the fingerprints, and new workers can't.
  await open("/which-game");
  await sql.begin(async (tx) => {
    await tx`lock table fingerprint_lists in access exclusive mode`;
    (globalThis as { goodplayCrew?: Crew }).goodplayCrew!.renew();
    for (const path of ["/for-you", "/feel?more=weather.storm"]) expect((await open(path)).status, `${path} says that it can't be loaded`).toBe(503);
    expect(await (await open("/")).text()).not.toContain('aria-label="Ideas"');
    expect((await open("/ready")).status).toBe(503);
  });
  // Nobody has asked for anything, and the workers try again by themselves.
  await vi.waitFor(async () => expect((await open("/ready")).status).toBe(200), { timeout: 10_000, interval: 100 });
  expect(await covers("/for-you")).toBe(8);
  expect(await covers("/")).toBeGreaterThan(8);
  expect(await (await open("/")).text()).toContain('aria-label="Ideas"');
}, 60_000);

test("the first catalog keeps the unnumbered list and pages and requests remember its stamp", async () => {
  const { catalogStamp } = await import("../core/db/migrate.ts");
  const stamp = await catalogStamp(sql);
  expect(await (await open("/about")).text()).toContain(`data-catalog="${stamp}"`);
  await sql.begin(async (tx) => {
    await tx`update migrations set applied_at = '2026-12-25T18:00:00Z'`;
    expect(await catalogStamp(tx)).toBe("");
    await tx`update migrations set applied_at = '2026-12-27T18:00:00Z'`;
    expect(await catalogStamp(tx)).not.toBe("");
  });
  expect(await (await open("/about")).text()).toContain(`data-catalog="${stamp}"`);
  const answer = await open("/taste/cards", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ form: { goodplay: "taste", version: 1, games: [], traits: {} }, games: [] }) });
  expect(answer.status).toBe(200);
});
