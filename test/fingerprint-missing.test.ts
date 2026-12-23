import { beforeEach, expect, test } from "vitest";
import { chooseJudged, rebuildFamilies } from "../core/fingerprint/games.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { takeTurn } from "../core/fingerprint/lists.ts";
import { lineUpMissing, missingFingerprints } from "../core/fingerprint/missing.ts";
import { startList } from "../core/fingerprint/start.ts";
import { takeGames } from "../core/fingerprint/work.ts";
import { rebuildAll } from "../core/rebuild.ts";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";
import { emptyDatabase, testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
const list = madeUpList();
const NOW = new Date("2026-12-23T01:00:00Z");
beforeEach(async () => {
  await emptyDatabase(sql);
  await sql`truncate fingerprint_lists, fingerprint_refusals restart identity cascade`;
  await importMadeUpCatalog(sql);
});

const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;
/** Judges the games that are next, as one writer. */
async function judge(count: number, writer = "anna", now = NOW): Promise<number[]> {
  const { games } = await takeGames(sql, { writer, count, now });
  await handIn(sql, { writer, text: JSON.stringify(games.map(({ id }) => asHandedIn(id, list, madeUpJudgement(list, id, writer)))), now });
  return games.map(({ id }) => id);
}

test("lists the best known games without a fingerprint, and writers take them once they are lined up", async () => {
  await startList(sql, MADE_UP_DEFINITION, { games: 3, twice: 0, now: NOW });
  const judged = await judge(3);
  expect(await missingFingerprints(sql, { now: NOW })).toEqual({ version: list.version, among: 3, missing: [] });

  // A game comes out that everybody talks about.
  await sql`update catalog set popularity = 1000000 where game_id = ${await idOf(9)}`;
  const { missing, version } = await missingFingerprints(sql, { now: NOW });
  expect(missing).toEqual([expect.objectContaining({ id: await idOf(9), position: 1, why: "new", given: 0, linedUp: false })]);
  // Nothing happens by itself.
  expect((await takeGames(sql, { writer: "ben", count: 5, now: NOW })).games).toEqual([]);
  await lineUpMissing(sql, version, missing);
  expect((await missingFingerprints(sql, { now: NOW })).missing).toMatchObject([{ position: 1, linedUp: true }]);
  expect(await judge(5, "ben")).toEqual([await idOf(9)]);
  expect((await missingFingerprints(sql, { now: NOW })).missing).toEqual([]);
  // More games than the list was made for, when somebody asks for them.
  const more = await missingFingerprints(sql, { games: 8, now: NOW });
  expect(more.missing).toHaveLength(8 - judged.length - 1);
  expect(more.missing.map(({ position }) => position)).toEqual(more.missing.map(({ position }) => position).toSorted((a, b) => a - b));
});

test("tells an answer to an old list and one from before the release from none at all", async () => {
  await startList(sql, MADE_UP_DEFINITION, { games: 4, twice: 0, now: NOW });
  const [first, second] = await judge(2);
  // The second one came out after somebody had judged it.
  await sql`update catalog set release_date = '2027-01-10', release_precision = 'day' where game_id = ${second!}`;
  const later = new Date("2027-02-01T00:00:00Z");
  const { missing, version } = await missingFingerprints(sql, { now: later });
  expect(missing.map(({ id, why, given, linedUp }) => ({ id, why, given, linedUp }))).toEqual([
    { id: second, why: "judged too early", given: 1, linedUp: false },
    { id: expect.any(Number), why: "new", given: 0, linedUp: true },
    { id: expect.any(Number), why: "new", given: 0, linedUp: true },
  ]);
  await lineUpMissing(sql, version, missing);
  // The same writer doesn't judge a game twice, so another one does.
  expect(await judge(1, "ben", later)).toEqual([second]);
  expect((await missingFingerprints(sql, { now: later })).missing.map(({ why }) => why)).toEqual(["new", "new"]);

  await startList(sql, { ...(MADE_UP_DEFINITION as object), version: "9.0.0" }, { games: 4, twice: 0, now: later });
  const old = await missingFingerprints(sql, { version: "9.0.0", now: later });
  expect(old.missing.find(({ id }) => id === first)).toMatchObject({ why: "old list", given: 0 });
});

test("a game that was judged goes on speaking for its family, also when a port gets better known", async () => {
  const [original, port] = [await idOf(1), await idOf(3)];
  const input = { forms: [{ game: port, of: original }], bundles: [], popularity: new Map([[original, 10], [port, 90]]) };
  expect(chooseJudged(input).get(original)).toBe(port);

  await startList(sql, MADE_UP_DEFINITION, { games: 30, twice: 0, now: NOW });
  await judge(20);
  const families = () => sql`select game_id, judged_game_id from fingerprint_families where game_id <> judged_game_id order by 1`;
  await takeTurn(sql, (tx) => rebuildFamilies(tx, NOW));
  const before = await families();
  expect(before.length).toBeGreaterThan(0);
  const { game_id: form, judged_game_id: judged } = before[0]!;
  await sql`update catalog set popularity = 1000000 where game_id = ${form}`;
  await takeTurn(sql, (tx) => rebuildFamilies(tx, NOW));
  expect(await sql`select judged_game_id from fingerprint_families where game_id = ${form}`).toEqual([{ judged_game_id: judged }]);
  expect((await missingFingerprints(sql, { now: NOW })).missing.map(({ id }) => id)).not.toContain(form);
  await rebuildAll(sql);
});
