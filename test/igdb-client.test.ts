import { describe, expect, onTestFinished, test } from "vitest";
import { IgdbClient } from "../core/igdb/client.ts";
import { type Clock, RateLimiter } from "../core/limiter.ts";
import { madeUpCatalog } from "../made-up/catalog.ts";
import { startFakeIgdb } from "../made-up/fake-igdb.ts";
import { fastClock, steppedClock } from "./support/world.ts";

async function setup(options: Parameters<typeof startFakeIgdb>[1] = { enforceLimits: false }, clock: Clock = fastClock) {
  const igdb = await startFakeIgdb(madeUpCatalog(0), options);
  onTestFinished(() => igdb.close());
  return { igdb, client: new IgdbClient({ ...igdb, clock }) };
}

describe("IGDB's limits", () => {
  test("starts 4 requests a second at most and keeps 8 open at most, however long the answers take", async () => {
    const clock = steppedClock();
    const limiter = new RateLimiter({ perSecond: 4, maxOpen: 8, clock });
    const starts: number[] = [];
    let [open, mostOpen] = [0, 0];
    await Promise.all(Array.from({ length: 14 }, () => limiter.run(async () => {
      starts.push(clock.now());
      open += 1;
      mostOpen = Math.max(mostOpen, open);
      await clock.sleep(2600);
      open -= 1;
    })));
    expect(mostOpen).toBe(8);
    expect(Math.max(...starts.map((start) => starts.filter((other) => other > start - 1000 && other <= start).length))).toBe(4);
  });

  test("the client keeps to both", async () => {
    // The server answers nobody before eight are waiting, and then one after the other.
    const [clock, waiting] = [steppedClock(), [] as (() => void)[]];
    const slow: Clock = { now: clock.now, sleep: () => new Promise((resolve) => waiting.push(resolve)) };
    const { igdb, client } = await setup({ enforceLimits: false, latency: 1, clock: slow }, clock);
    const answers = Promise.all(Array.from({ length: 14 }, () => client.query("genres", "fields name; limit 1;")));
    await expect.poll(() => waiting.length, { timeout: 10_000 }).toBe(8);
    const answering = setInterval(() => waiting.shift()?.(), 1);
    await answers;
    clearInterval(answering);
    expect(igdb.seen.mostOpen).toBe(8);
    expect(clock.now()).toBeGreaterThanOrEqual(13 * 250);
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
