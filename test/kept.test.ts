import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keep } from "../app/calculating/kept.ts";

let now = 0;
beforeEach(() => void vi.spyOn(performance, "now").mockImplementation(() => now));
afterEach(() => vi.restoreAllMocks());

/** Makes 1, 2, 3 and so on, each only when the test says so. */
function maker() {
  const orders: { finish: () => void; fail: () => void }[] = [];
  const make = vi.fn<() => Promise<number>>(() => new Promise((resolve, reject) => {
    const number = make.mock.calls.length;
    orders.push({ finish: () => resolve(number), fail: () => reject(new Error("no")) });
  }));
  return { make, orders };
}

test("everybody who comes at once shares one, and nothing is made again before it is old", async () => {
  const { make, orders } = maker();
  const read = keep(make, 1000);
  const all = [read(), read(), read()];
  orders[0]!.finish();
  expect(await Promise.all(all)).toEqual([1, 1, 1]);
  now += 1000;
  expect(await read()).toBe(1);
  expect(make).toHaveBeenCalledTimes(1);
});

test("nobody waits for the next one", async () => {
  const { make, orders } = maker();
  const read = keep(make, 1000);
  const first = read();
  orders[0]!.finish();
  await first;
  now += 1001;
  // The second one is on its way and never comes before the test says so.
  expect(await Promise.all([read(), read()])).toEqual([1, 1]);
  expect(make).toHaveBeenCalledTimes(2);
  orders[1]!.finish();
  await vi.waitFor(async () => expect(await read()).toBe(2));
});

test("when one can't be made, the old one stays and the next visitor tries again", async () => {
  const { make, orders } = maker();
  const read = keep(make, 1000);
  const first = read();
  orders[0]!.fail();
  await expect(first).rejects.toThrow("no");
  const second = read();
  orders[1]!.finish();
  expect(await second).toBe(2);
  now += 1001;
  expect(await read()).toBe(2);
  orders[2]!.fail();
  await vi.waitFor(async () => {
    expect(await read()).toBe(2);
    expect(make).toHaveBeenCalledTimes(4);
  });
});

test("whoever joins one that fails gets the next, because the reason may be over", async () => {
  const { make, orders } = maker();
  const read = keep(make, 1000);
  const [first, ...later] = [read(), read(), read()];
  orders[0]!.fail();
  await expect(first).rejects.toThrow("no");
  orders[1]!.finish();
  expect(await Promise.all(later)).toEqual([2, 2]);
  expect(make).toHaveBeenCalledTimes(2);
});
