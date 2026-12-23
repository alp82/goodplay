import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { Judgement } from "../core/fingerprint/answer.ts";
import { restoreBackup, writeBackup } from "../core/fingerprint/backup.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { readProgress } from "../core/fingerprint/progress.ts";
import { settleAll } from "../core/fingerprint/settle.ts";
import { startList } from "../core/fingerprint/start.ts";
import { describeGames, takeGames } from "../core/fingerprint/work.ts";
import type { Database } from "../core/db/client.ts";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
/** The same catalog built again, where every game has another number. */
const other = await testDatabase();
const folder = await mkdtemp(join(tmpdir(), "goodplay-fingerprints-"));
afterAll(() => rm(folder, { recursive: true }));

const list = madeUpList();
const NOW = new Date("2026-12-23T01:00:00Z");
beforeAll(async () => {
  await other`select setval(pg_get_serial_sequence('games', 'id'), 5000)`;
  await Promise.all([sql, other].map(importMadeUpCatalog));
});
beforeEach(async () => {
  for (const database of [sql, other]) await database`truncate fingerprint_lists, fingerprint_refusals restart identity cascade`;
});

const start = (games: number, twice = 0) => startList(sql, MADE_UP_DEFINITION, { games, twice, now: NOW });
const take = async (writer: string, count = 5) => {
  const work = await takeGames(sql, { writer, count, now: NOW });
  return { ...work, ids: work.games.map((game) => game.id) };
};
const give = (writer: string, game: number, judgement: Judgement = madeUpJudgement(list, game, writer), database: Database = sql) =>
  handIn(database, { writer, text: JSON.stringify(asHandedIn(game, list, judgement)), now: NOW });
const says = (traits: Judgement["traits"]): Judgement => ({ knows: "well", traits, unknown: [] });
const fingerprintOf = async (game: number) => (await sql`select state, disputed, answers, traits, unknown from fingerprints where game_id = ${game}`)[0];

describe("second opinions", () => {
  const birds = says({ "creatures.birds": 8, "house.doors": 4 });
  const fewBirds = says({ "creatures.birds": 6, "house.doors": 4 });
  const bees = says({ "creatures.bees": 9, "house.doors": 4 });

  test("the best known games go to two writers, who don't learn of each other", async () => {
    await start(3, 2);
    const anna = await take("anna");
    const ben = await take("ben");
    expect(anna.ids).toHaveLength(3);
    expect(ben.ids).toEqual(anna.ids.slice(0, 2));
    expect(describeGames(ben.games)).toBe(describeGames(anna.games.slice(0, 2)));
    expect((await take("cleo")).next).toMatchObject({ inOtherHands: 3 });
    await give("anna", anna.ids[0]!, birds);
    expect(describeGames((await take("ben")).games)).toBe(describeGames(ben.games));
  });

  test("answers that agree are settled between the two", async () => {
    await start(1, 1);
    const { ids: [game] } = await take("anna");
    await take("ben");
    await give("anna", game!, birds);
    expect(await fingerprintOf(game!)).toMatchObject({ state: "waiting", answers: 1, traits: birds.traits });
    await give("ben", game!, fewBirds);
    expect(await fingerprintOf(game!)).toEqual({
      state: "settled", disputed: false, answers: 2, traits: { "creatures.birds": 7, "house.doors": 4 }, unknown: [],
    });
    expect(await take("cleo")).toMatchObject({ ids: [], next: null });
  });

  test("a clash goes to a third writer, and what two of three say stands", async () => {
    await start(1, 1);
    const { ids: [game] } = await take("anna");
    await take("ben");
    await give("anna", game!, birds);
    await give("ben", game!, bees);
    expect(await fingerprintOf(game!)).toMatchObject({ state: "waiting", disputed: true });
    expect((await readProgress(sql, { now: NOW })).games).toMatchObject({ done: 0, forThirdWriter: 1 });
    // Not to one of the two again, and only to one other.
    expect(await take("anna")).toMatchObject({ ids: [], next: null });
    expect((await take("cleo")).ids).toEqual([game]);
    expect((await take("dan")).ids).toEqual([]);
    await give("cleo", game!, fewBirds);
    expect(await fingerprintOf(game!)).toMatchObject({ state: "settled", disputed: false, answers: 3, traits: { "creatures.birds": 6, "house.doors": 4 } });
    expect((await readProgress(sql, { now: NOW })).games).toMatchObject({ done: 1, forThirdWriter: 0 });
  });

  test("a third writer who barely knows the game ends it too", async () => {
    await start(1, 1);
    const { ids: [game] } = await take("anna");
    await take("ben");
    await give("anna", game!, birds);
    await give("ben", game!, bees);
    await take("cleo");
    await give("cleo", game!, { knows: "barely", traits: {}, unknown: [] });
    expect(await fingerprintOf(game!)).toMatchObject({ state: "settled", disputed: true, answers: 2 });
    expect((await take("dan")).ids).toEqual([]);
    expect(await settleAll(sql)).toMatchObject({ disputed: { waiting: 0, decided: 1 } });
  });

  test("a game that is barely known has no fingerprint", async () => {
    await start(1);
    const { ids: [game] } = await take("anna");
    await give("anna", game!, { knows: "barely", traits: {}, unknown: [] });
    expect(await fingerprintOf(game!)).toBeUndefined();
    expect((await readProgress(sql, { now: NOW })).games).toMatchObject({ done: 1, barelyKnown: 1 });
  });

  test("settling again changes nothing, and lists the traits that differ most", async () => {
    await start(4, 4);
    const { ids } = await take("anna");
    await take("ben");
    for (const id of ids) {
      await give("anna", id, says({ "creatures.birds": 9, "house.doors": 5, "weather.seasons": ["spring", "summer"] }));
      await give("ben", id, says({ "creatures.birds": 8, "house.doors": id === ids[0] ? 5 : 2, "weather.seasons": ["summer"] }));
    }
    const before = await sql`select * from fingerprints order by game_id`;
    const { compared, traits } = await settleAll(sql);
    expect(await sql`select * from fingerprints order by game_id`).toEqual(before);
    expect(compared).toBe(4);
    expect(traits.map(({ address, games, average }) => [address, games, Number(average.toFixed(3))])).toEqual([
      ["weather.seasons", 4, 0.5], ["house.doors", 4, 0.225], ["creatures.birds", 4, 0.1],
    ]);
    expect(traits[1]!.widest.values).toEqual([5, 2]);
  });

  test("asking for a second opinion later opens settled games again", async () => {
    await start(2);
    const { ids } = await take("anna");
    for (const id of ids) await give("anna", id);
    expect(await take("ben")).toMatchObject({ ids: [], next: null });
    await start(2, 1);
    expect((await take("ben")).ids).toEqual([ids[0]]);
    expect(await fingerprintOf(ids[0]!)).toMatchObject({ state: "waiting" });
  });
});

describe("a backup", () => {
  let files = 0;
  const path = () => join(folder, `${(files += 1)}`, "backup.jsonl.gz");
  /** Everything worth keeping, by the games' numbers at IGDB. */
  const contents = async (database: Database) => ({
    lists: [...(await database`select * from fingerprint_lists order by version`)],
    queue: [...(await database`
      select version, igdb_id, position, answers_wanted from fingerprint_queue q join games g on g.id = q.game_id order by version, position`)],
    answers: [...(await database`
      select version, igdb_id, writer, knows, traits, unknown, left_out, written_at from fingerprint_answers a join games g on g.id = a.game_id order by a.id`)],
    fingerprints: [...(await database`
      select version, igdb_id, state, disputed, answers, traits, unknown from fingerprints f join games g on g.id = f.game_id order by version, igdb_id`)],
  });
  const fill = async () => {
    await start(20, 5);
    for (const writer of ["anna", "ben"]) for (const id of (await take(writer, 20)).ids) await give(writer, id);
  };

  test("brings everything back into a catalog that was built anew", async () => {
    await fill();
    await sql`update fingerprint_answers set left_out = '{"weather.seasons": ["monsoon"]}' where id = (select min(id) from fingerprint_answers)`;
    const file = path();
    expect(await writeBackup(sql, file, NOW)).toEqual({ lists: 1, answers: 25 });
    expect(await readdir(join(file, ".."))).toEqual(["backup.jsonl.gz"]);
    expect(await restoreBackup(other, file, NOW)).toEqual({ lists: 1, answers: 25, alreadyThere: 0, missing: [] });
    expect(await contents(other)).toEqual(await contents(sql));
    const [shifted] = await other<{ id: number }[]>`select min(game_id) as id from fingerprint_answers`;
    expect(shifted!.id).toBeGreaterThan(5000);

    // The work goes on there, and what was handed in before is known.
    const [answered] = await other<{ game_id: number; writer: string }[]>`select game_id, writer from fingerprint_answers order by id limit 1`;
    const traits = (await other`select knows, traits, unknown from fingerprint_answers order by id limit 1`)[0] as unknown as Judgement;
    expect(await give(answered!.writer, answered!.game_id, traits, other)).toMatchObject([{ result: "already there" }]);
    // Doing it again adds nothing.
    expect(await restoreBackup(other, file, NOW)).toEqual({ lists: 0, answers: 0, alreadyThere: 25, missing: [] });
  });

  test("adds only what is missing, and leaves newer answers alone", async () => {
    await start(3);
    const { ids } = await take("anna");
    await give("anna", ids[0]!);
    const file = path();
    await writeBackup(sql, file);
    await give("anna", ids[1]!);
    await sql`delete from fingerprint_answers where game_id = ${ids[0]!}`;
    expect(await restoreBackup(sql, file, NOW)).toMatchObject({ answers: 1, alreadyThere: 0 });
    expect((await sql`select game_id from fingerprint_answers order by game_id`).map((row) => row.game_id)).toEqual(ids.slice(0, 2).toSorted((a, b) => a - b));
  });

  test("names the games that the catalog doesn't have", async () => {
    await fill();
    const file = path();
    await writeBackup(sql, file);
    const [gone] = await sql<{ igdb_id: number; name: string }[]>`
      select igdb_id, name from fingerprint_answers a join games g on g.id = a.game_id order by a.id limit 1`;
    await other`update games set igdb_id = -1 where igdb_id = ${gone!.igdb_id}`;
    const { answers, missing } = await restoreBackup(other, file, NOW);
    await other`update games set igdb_id = ${gone!.igdb_id} where igdb_id = -1`;
    expect(answers + missing.length).toBe(25);
    expect(missing[0]).toBe(`${gone!.name} (IGDB ${gone!.igdb_id}), judged by anna`);
  });

  test("never replaces an earlier one", async () => {
    await fill();
    const file = path();
    await writeBackup(sql, file);
    const before = await readFile(file);
    await sql`truncate fingerprint_lists cascade`;
    await expect(writeBackup(sql, file)).rejects.toThrow("exists already");
    expect(await readFile(file)).toEqual(before);
    expect(await readdir(join(file, ".."))).toEqual(["backup.jsonl.gz"]);
  });

  test("that is damaged changes nothing", async () => {
    await fill();
    const file = path();
    await writeBackup(sql, file);
    const whole = await readFile(file);
    const lines = gunzipSync(whole).toString().split("\n");
    const broken: [string, Buffer | string][] = [
      ["cut off", whole.subarray(0, whole.length - 200)],
      ["without its last lines", gzipSync(lines.slice(0, -4).join("\n"))],
      ["not compressed", "hello"],
      ["something else", gzipSync(`{"is": "something else"}\n`)],
      ["empty", ""],
    ];
    for (const [name, content] of broken) {
      await writeFile(join(folder, name), content);
      await expect(restoreBackup(other, join(folder, name))).rejects.toThrow(`${name} can't be used as a backup`);
    }
    await expect(restoreBackup(other, join(folder, "nowhere"))).rejects.toThrow("nowhere can't be used as a backup");
    expect(await other`select from fingerprint_lists`).toHaveLength(0);
    expect(await other`select from fingerprint_answers`).toHaveLength(0);
  });

  test("doesn't fit when the version means something else here", async () => {
    await fill();
    const file = path();
    await writeBackup(sql, file);
    await startList(other, { ...MADE_UP_DEFINITION, rubrics: { presence: { "0": "No", "10": "Yes" } } }, { games: 1 });
    await expect(restoreBackup(other, file)).rejects.toThrow("has another content in this database");
    expect(await other`select from fingerprint_answers`).toHaveLength(0);
  });
});
