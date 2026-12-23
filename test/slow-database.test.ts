import { beforeAll, expect, test, vi } from "vitest";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
beforeAll(async () => {
  open = await openSite(sql);
  // Once while all is well, as on a site that has been running.
  await open("/about");
}, 60_000);

/** As a migration does that changes the table of all games. */
const whileLocked = (work: () => Promise<void>) =>
  sql.begin(async (tx) => {
    await tx`lock table catalog in access exclusive mode`;
    await work();
  });

test("while the catalog is locked a page says so and offers to try again, and the others are there at once", async () => {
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
