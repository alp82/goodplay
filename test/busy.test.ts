import { beforeAll, expect, test } from "vitest";
import type { Crew } from "../app/calculating/crew.ts";
import { EMPTY_FORM } from "../core/taste/verdicts.ts";
import { madeUpDatabase } from "./support/database.ts";
import { openSite } from "./support/pages.ts";

const sql = await madeUpDatabase();
let open: Awaited<ReturnType<typeof openSite>>;
let loved: number[];
beforeAll(async () => {
  open = await openSite(sql);
  loved = (await sql<{ id: number }[]>`select game_id as id from fingerprints order by 1 limit 5`).map(({ id }) => id);
}, 60_000);

const ask = (what: string) => open(`/taste/${what}`, {
  method: "POST",
  body: JSON.stringify({ form: { ...EMPTY_FORM, games: loved.map((id) => ({ id, verdict: "loved", at: 1 })) }, id: loved[0], games: loved, text: "ash", search: "?more=weather.storm&me=1", count: 4 }),
});
const MANY = 60;
const manyTimes = <T>(once: () => Promise<T>) => Promise.all(Array.from({ length: MANY }, once));

test("when too many ask at once, some are told to come again, and all others get their answer", async () => {
  const answers = await manyTimes(() => ask("games"));
  const refused = answers.filter(({ status }) => status === 503);
  expect(refused.length).toBeGreaterThan(0);
  expect(answers.filter(({ status }) => status === 200)).toHaveLength(MANY - refused.length);
  for (const answer of refused) {
    expect(answer.headers.get("retry-after")).toBe("2");
    expect(await answer.text()).toBe("");
  }
  expect((await ask("games")).status).toBe(200);
});

test("a search that has to come again says so, with a link to itself, and the other pages open", async () => {
  const path = "/feel?more=weather.storm";
  const [answers, ...others] = await Promise.all([manyTimes(() => open(path)), open("/about"), open("/games"), open("/feel"), open("/for-you"), ask("cards"), ask("named")]);
  expect(others.map(({ status }) => status)).toEqual([200, 200, 200, 200, 200, 200]);
  const refused = answers.filter(({ status }) => status === 503);
  expect(refused.length).toBeGreaterThan(0);
  const html = await refused[0]!.text();
  expect(html).toContain("Goodplay is too busy right now");
  expect(html).toMatch(new RegExp(`<a href="${path.replace("?", "\\?")}"[^>]*>Try again</a>`));
});

/** The last one here, because nothing brings the workers back. */
test("only the workers compare games, and what needs none goes on without them", async () => {
  await (globalThis as { goodplayCrew?: Crew }).goodplayCrew!.close();
  const statusOf = async (what: string) => (await ask(what)).status;
  expect(await Promise.all(["games", "ask", "match", "feel"].map(statusOf))).toEqual([503, 503, 503, 503]);
  expect(await Promise.all(["cards", "named"].map(statusOf))).toEqual([200, 200]);
  expect((await open("/feel?more=weather.storm")).status).toBe(503);
  // What is the same for everybody was made before, and is kept.
  expect((await Promise.all(["/feel", "/for-you"].map((path) => open(path)))).map(({ status }) => status)).toEqual([200, 200]);
});
