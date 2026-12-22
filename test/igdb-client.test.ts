import { describe, expect, onTestFinished, test } from "vitest";
import { IgdbClient } from "../core/igdb/client.ts";
import { type Clock, RateLimiter, systemClock } from "../core/limiter.ts";
import { madeUpCatalog } from "../made-up/catalog.ts";
import { startFakeIgdb } from "../made-up/fake-igdb.ts";
import { fastClock } from "./support/world.ts";

async function setup(options: Parameters<typeof startFakeIgdb>[1] = { enforceLimits: false }, clock: Clock = fastClock) {
  const igdb = await startFakeIgdb(madeUpCatalog(0), options);
  onTestFinished(() => igdb.close());
  return { igdb, client: new IgdbClient({ ...igdb, clock }) };
}

describe("IGDB's limits", () => {
  test("holds 4 requests a second and 8 open ones in real time", async () => {
    // Answers take longer than two seconds, so requests pile up to the limit of open ones.
    const { igdb, client } = await setup({ latency: 2600 }, systemClock);
    const start = performance.now();
    await Promise.all(Array.from({ length: 14 }, () => client.query("genres", "fields name; limit 1;")));
    expect(igdb.seen).toMatchObject({ tooMany: 0, mostOpen: 8 });
    expect(performance.now() - start).toBeGreaterThan(3000);
  });

  test("a pause holds back every request", async () => {
    let now = 0;
    const clock: Clock = {
      now: () => now,
      sleep: async (milliseconds) => {
        now += milliseconds;
      },
    };
    const limiter = new RateLimiter({ perSecond: 4, maxOpen: 8, clock });
    const starts: number[] = [];
    const task = async () => void starts.push(now);
    await limiter.run(task);
    limiter.pause(5000);
    await limiter.run(task);
    await limiter.run(task);
    expect(starts).toEqual([0, 5000, 5270]);
  });

  test("backs off after 429 and then gets its answer", async () => {
    const { igdb, client } = await setup();
    let refusals = 2;
    igdb.interfere = () => (refusals-- > 0 ? { status: 429, headers: { "retry-after": "2" } } : undefined);
    expect(await client.query("genres", "fields name; where id = 5; limit 1;")).toEqual([{ id: 5, name: "Shooter" }]);
    expect(igdb.seen.requests).toHaveLength(3);
  });
});

describe("credentials", () => {
  test("one token serves all requests", async () => {
    const { igdb, client } = await setup();
    await Promise.all(Array.from({ length: 6 }, () => client.count("games")));
    expect(igdb.seen.tokens).toBe(1);
  });

  test("a token that expires is renewed once for all requests", async () => {
    const { igdb, client } = await setup();
    await client.count("games");
    igdb.expireTokens();
    await Promise.all(Array.from({ length: 6 }, () => client.count("games")));
    expect(igdb.seen.tokens).toBe(2);
  });

  test("wrong credentials fail at once and are not quoted", async () => {
    const { igdb } = await setup();
    const client = new IgdbClient({ ...igdb, credentials: { clientId: "id", clientSecret: "hush-hush" }, clock: fastClock });
    const error = await client.count("games").catch((reason: unknown) => reason);
    expect(String(error)).toContain("Check IGDB_CLIENT_ID");
    expect(String(error)).not.toContain("hush-hush");
  });
});

test("a query IGDB doesn't understand is not repeated", async () => {
  const { igdb, client } = await setup();
  await expect(client.query("games", "nonsense;")).rejects.toThrow("400");
  expect(igdb.seen.requests).toHaveLength(1);
});
