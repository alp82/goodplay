import { afterEach, expect, test, vi } from "vitest";
import { Cards } from "../app/planet/cards.ts";
import type { Ground } from "../app/planet/ground.ts";

const ground = {
  file: "/planet/map-new.bin", games: { ids: [10, 20] },
  tiers: [{ who: [0, 0, 1, 0], sheets: [{ from: 0, count: 2 }] }],
} as unknown as Ground;

afterEach(() => vi.unstubAllGlobals());

test("a partial sheet gets one fresh request for this map", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValueOnce(Response.json([{ id: 10 }])).mockResolvedValueOnce(Response.json([{ id: 10 }, { id: 20 }]));
  vi.stubGlobal("fetch", fetch);
  const cards = new Cards(ground, vi.fn<() => void>());
  expect(await cards.bring(1)).toMatchObject({ id: 20 });
  expect(fetch).toHaveBeenLastCalledWith("/planet/games/0?map=map-new.bin", { cache: "reload" });
  expect(cards.get(0)).toMatchObject({ id: 10 });
});

test("a retired map asks for an update once, even across many frames", async () => {
  const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response(null, { status: 409 })));
  vi.stubGlobal("fetch", fetch);
  const other = vi.fn<() => void>();
  const cards = new Cards(ground, other);
  await cards.bring(1);
  for (let frame = 0; frame < 60; frame++) cards.get(1);
  expect(other).toHaveBeenCalledOnce();
  expect(fetch).toHaveBeenCalledOnce();
});
