import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { chooseJudged } from "../core/fingerprint/games.ts";
import { handIn } from "../core/fingerprint/hand-in.ts";
import { readProgress } from "../core/fingerprint/progress.ts";
import { startList } from "../core/fingerprint/start.ts";
import { describeGames, takeGames } from "../core/fingerprint/work.ts";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";
import { testDatabase } from "./support/database.ts";
import { importMadeUpCatalog } from "./support/world.ts";

const sql = await testDatabase();
const list = madeUpList();
const START = new Date("2026-12-23T01:00:00Z");
const later = (minutes: number) => new Date(START.getTime() + minutes * 60_000);

beforeAll(() => importMadeUpCatalog(sql));
beforeEach(() => sql`truncate fingerprint_lists, fingerprint_refusals restart identity cascade`.then(() => {}));

const start = (more: { games?: number; twice?: number; definition?: unknown; now?: Date } = {}) =>
  startList(sql, more.definition ?? MADE_UP_DEFINITION, { games: more.games ?? 100, twice: more.twice ?? 0, now: more.now ?? START });
const take = async (writer: string, count = 5, minute = 0) => {
  const work = await takeGames(sql, { writer, count, now: later(minute) });
  return { ...work, ids: work.games.map((game) => game.id) };
};
const answerFor = (game: number, writer: string) => asHandedIn(game, list, madeUpJudgement(list, game, writer));
const give = (writer: string, answers: unknown, minute = 0) =>
  handIn(sql, { writer, text: typeof answers === "string" ? answers : JSON.stringify(answers), now: later(minute) });
const results = (entries: { result: string }[]) => entries.map((entry) => entry.result);
const idOf = async (igdbId: number) => (await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`)[0]!.id;

describe("which games are judged", () => {
  test("the best known main games, without editions, remasters, bundles in others, unreleased and erotic ones", async () => {
    await start();
    const queue = (await sql<{ igdb_id: number }[]>`
      select g.igdb_id from fingerprint_queue q join games g on g.id = q.game_id order by q.position`).map((row) => row.igdb_id);
    expect(queue.slice(0, 3)).toEqual([22, 2, 24]);
    // Two editions, an add-on, a remaster, a sequel for next year, two without a date, and an erotic game.
    for (const left of [3, 17, 4, 5, 6, 18, 31, 32, 33]) expect(queue).not.toContain(left);
    // A mod is a game of its own.
    expect(queue).toContain(37);
    expect(await start({ games: 3 })).toMatchObject({ queued: 3 });
  });

  const choose = (popularity: Record<number, number>, forms: [number, number][], bundles: [number, number][] = []) =>
    Object.fromEntries(chooseJudged({
      popularity: new Map(Object.entries(popularity).map(([id, value]) => [Number(id), value])),
      forms: forms.map(([game, of]) => ({ game, of })), bundles: bundles.map(([bundle, holds]) => ({ bundle, holds })),
    }));

  test("the best known form speaks for all, also over several steps", () => {
    expect(choose({ 1: 90, 2: 10, 3: 5 }, [[2, 1], [3, 2]])).toEqual({ 2: 1, 3: 1 });
    // A famous port of an obscure original.
    expect(choose({ 1: 0, 2: 90, 3: 5 }, [[2, 1], [3, 1]])).toEqual({ 1: 2, 3: 2 });
  });

  test("games that point at each other end somewhere", () => {
    expect(choose({ 1: 5, 2: 5 }, [[1, 2], [2, 1]])).toEqual({ 2: 1 });
  });

  test("a bundle goes to its best known game, unless it is better known than all of them", () => {
    expect(choose({ 1: 50, 2: 80, 9: 60 }, [], [[9, 1], [9, 2]])).toEqual({ 9: 2 });
    expect(choose({ 1: 1, 2: 2, 9: 60 }, [], [[9, 1], [9, 2]])).toEqual({});
    // The bundle holds a remaster, and the original speaks for that.
    expect(choose({ 1: 90, 2: 3, 9: 60 }, [[2, 1]], [[9, 2]])).toEqual({ 2: 1, 9: 1 });
  });
});

describe("handing out games", () => {
  test("gives each writer other games, the best known first", async () => {
    await start();
    const anna = await take("anna", 3);
    const ben = await take("ben", 3);
    const order = (await sql<{ id: number }[]>`select game_id as id from fingerprint_queue order by position limit 6`).map((row) => row.id);
    expect([...anna.ids, ...ben.ids]).toEqual(order);
  });

  test("tells what the catalog knows, and nothing about other answers", async () => {
    await start();
    const text = describeGames((await take("anna", 30)).games);
    const own = text.split("\n\n").find((game) => game.includes("Ashfall Keep (2018)"));
    expect(own).toBe(`## game ${await idOf(1)}: Ashfall Keep (2018)
Also called: AFK, 灰の砦
Same game as: Ashfall Keep Remastered (2026)
Developer: Quillfern Studio
Publisher: Brasswick Interactive
Platforms: PC (Microsoft Windows), PlayStation 4, Xbox One
Genres: Role-playing (RPG), Strategy
Themes: Fantasy, Survival
Modes: Single player
View: Bird view / Isometric
Keywords: falconry, crafting, dragons
Summary: Hold a mountain fortress through one long winter, with a falcon as your only scout.`);
    expect(text).not.toContain("keepthelamp.exe");
    expect(text).not.toContain("e3 2031");
  });

  test("ten writers at the same moment never get the same game", async () => {
    await start();
    const works = await Promise.all(Array.from({ length: 10 }, (_, index) => take(`writer-${index}`, 4)));
    const ids = works.flatMap((work) => work.ids);
    expect(new Set(ids).size).toBe(ids.length);
    expect(works.at(-1)!.version).toBe(list.version);
  });

  test("asking again gives the games in hand first, so a crash loses nothing", async () => {
    await start();
    const { ids } = await take("anna", 3);
    expect((await take("anna", 3, 10)).ids).toEqual(ids);
    await give("anna", answerFor(ids[1]!, "anna"), 11);
    const again = await take("anna", 3, 12);
    expect(again.ids.slice(0, 2)).toEqual([ids[0], ids[2]]);
    expect(ids).not.toContain(again.ids[2]);
  });

  test("a writer that dies gives its games back after an hour", async () => {
    await start();
    const { ids } = await take("anna", 3);
    expect((await take("ben", 3, 59)).ids).not.toEqual(ids);
    expect((await take("cleo", 3, 61)).ids).toEqual(ids);
  });

  test("handing in keeps the other games in hand", async () => {
    await start();
    const { ids } = await take("anna", 3);
    await give("anna", answerFor(ids[0]!, "anna"), 50);
    expect((await take("ben", 2, 90)).ids).not.toContain(ids[1]);
    expect((await take("cleo", 2, 111)).ids).toEqual([ids[1], ids[2]]);
  });

  test("says when to come back while the last games are in other hands", async () => {
    await start({ games: 2 });
    const { ids } = await take("anna", 2);
    expect(await take("ben")).toMatchObject({ ids: [], next: { inOtherHands: 2, freeAt: later(60) } });
    await give("anna", ids.map((id) => answerFor(id, "anna")));
    expect(await take("ben")).toMatchObject({ ids: [], next: null });
  });

  test("two versions stand side by side, and writers get the one started last", async () => {
    await start({ games: 2 });
    const { ids } = await take("anna", 2);
    const second = { ...MADE_UP_DEFINITION, version: "0.0.2-made-up" };
    await start({ definition: second, games: 2, now: later(5) });
    expect(await take("ben", 2, 6)).toMatchObject({ version: "0.0.2-made-up", ids });
    // Work on the first version still counts.
    expect(results(await give("anna", answerFor(ids[0]!, "anna"), 7))).toEqual(["stored"]);
    expect((await give("anna", { ...answerFor(ids[1]!, "anna"), version: "0.0.2-made-up" }, 7))[0]!.problems).toEqual([
      `"version" must be 0.0.1-made-up. It is "0.0.2-made-up".`,
    ]);
  });

  test("a list in use can't change under the same version, and starting it again keeps the answers", async () => {
    await start({ games: 2 });
    const changed = structuredClone(MADE_UP_DEFINITION);
    changed.groups[0]!.label = "Animals";
    await start({ definition: changed, games: 2 });
    const { ids } = await take("anna", 1);
    await give("anna", answerFor(ids[0]!, "anna"));
    await expect(start({ games: 2 })).rejects.toThrow("Give the changed list a new version.");
    await start({ definition: changed, games: 5 });
    expect((await readProgress(sql, { now: START })).games).toMatchObject({ wanted: 5, done: 1 });
  });
});

describe("taking answers in", () => {
  test("stores the good ones and says what is wrong with the others", async () => {
    await start();
    const { ids } = await take("anna", 3);
    const file = [answerFor(ids[0]!, "anna"), { ...answerFor(ids[1]!, "anna"), knows: "sure" }, answerFor(ids[2]!, "anna"), 7];
    const taken = await give("anna", file);
    expect(results(taken)).toEqual(["stored", "refused", "stored", "refused"]);
    expect(taken[1]!.problems).toEqual([`"knows" must be well, partly or barely. It is "sure".`]);
    expect(taken[3]).toEqual({ subject: "Entry 4", result: "refused", problems: ["An answer must be a JSON object. It is 7."], leftOut: [] });
    expect(await sql`select version, game_id, writer, written_at from fingerprint_answers order by id`).toEqual(
      [ids[0], ids[2]].map((game_id) => ({ version: list.version, game_id, writer: "anna", written_at: START })));
  });

  test("the same file again changes nothing", async () => {
    await start();
    const { ids } = await take("anna", 3);
    const file = ids.map((id) => answerFor(id, "anna"));
    await give("anna", file);
    const before = await sql`select * from fingerprint_answers order by id`;
    expect(results(await give("anna", file, 30))).toEqual(["already there", "already there", "already there"]);
    expect(await sql`select * from fingerprint_answers order by id`).toEqual(before);
  });

  test("the same answer written differently is the same, and another one doesn't replace it", async () => {
    await start();
    const { ids: [id] } = await take("anna", 1);
    const base = { game: id, version: list.version, knows: "well" };
    await give("anna", { ...base, scores: { creatures: { birds: 4 } }, unknown: ["house.*"] });
    const same = { ...base, unknown: ["house.rent", "house.cellar", "house.lamps", "house.doors"], scores: { creatures: { bees: 0, birds: 4 } } };
    expect(results(await give("anna", same))).toEqual(["already there"]);
    expect(await give("anna", { ...base, scores: { creatures: { birds: 5 } } })).toMatchObject([
      { result: "refused", problems: ["You already handed in a different answer for this game. The first one stays."] },
    ]);
    expect((await sql`select traits from fingerprint_answers`)[0]!.traits).toEqual({ "creatures.birds": 4 });
  });

  test("keeps the choices that the list lacks beside the answer, and names the most frequent ones", async () => {
    await start();
    const { ids } = await take("anna", 4);
    const naming = (id: number, ...seasons: string[]) => ({ game: id, version: list.version, knows: "well", choices: { weather: { seasons } } });
    const words = [["monsoon", "winter"], ["monsoon"], ["fall", "\u0000drought\ud800\n", "x".repeat(500)], ["winter"]];
    const taken = await give("anna", ids.map((id, index) => naming(id, ...words[index]!)));
    expect(taken.map(({ result, leftOut }) => [result, leftOut.length])).toEqual([["stored", 1], ["stored", 1], ["stored", 1], ["stored", 0]]);
    expect(taken[0]!.leftOut).toEqual([`weather.seasons has no choice "monsoon".`]);
    expect(await sql`select traits, unknown, left_out from fingerprint_answers order by id`).toEqual([
      { traits: { "weather.seasons": ["winter"] }, unknown: [], left_out: { "weather.seasons": ["monsoon"] } },
      { traits: {}, unknown: ["weather.seasons"], left_out: { "weather.seasons": ["monsoon"] } },
      { traits: {}, unknown: ["weather.seasons"], left_out: { "weather.seasons": ["fall", "drought", "x".repeat(60)] } },
      { traits: { "weather.seasons": ["winter"] }, unknown: [], left_out: {} },
    ]);
    expect((await readProgress(sql, { words: 2 })).leftOut).toEqual([
      { address: "weather.seasons", word: "monsoon", games: 2 }, { address: "weather.seasons", word: "drought", games: 1 },
    ]);
    // Without the invented word it is still the same answer.
    expect(results(await give("anna", [naming(ids[0]!, "winter"), naming(ids[1]!, "monsoon")]))).toEqual(["already there", "already there"]);
  });

  test("an answer for a game the writer never got is a mix-up", async () => {
    await start();
    await take("anna", 1);
    const { ids: [bens] } = await take("ben", 1);
    const [mixedUp] = await give("anna", answerFor(bens!, "anna"));
    expect(mixedUp!.problems[0]).toMatch(/^This game was never given to you/);
    expect((await give("anna", answerFor(999_999, "anna")))[0]!.problems).toEqual(["There is no game 999999."]);
    expect((await give("anna", answerFor(1e12, "anna")))[0]!.problems).toEqual([`"game" must be the number of the game. It is 1000000000000.`]);
  });

  test("an answer that comes too late still counts", async () => {
    await start();
    const { ids } = await take("anna", 2);
    expect((await take("ben", 2, 61)).ids).toEqual(ids);
    expect(results(await give("anna", ids.map((id) => answerFor(id, "anna")), 70))).toEqual(["stored", "stored"]);
    // Ben doesn't get them again, and whatever Ben did in the meantime is welcome.
    expect((await take("ben", 2, 71)).ids).not.toContain(ids[0]);
    expect(results(await give("ben", answerFor(ids[0]!, "ben"), 72))).toEqual(["stored"]);
  });

  test.each(["", "\u0000{", "[]", "[[1]]", `{"game": "\\u0000", "\\u0000": 1, "version": "\\u0000", "knows": "\\ud800"}`])("rubbish is refused and noted: %j", async (text) => {
    await start();
    expect(results(await give("anna", text))).toEqual(["refused"]);
    expect(await sql`select from fingerprint_answers`).toHaveLength(0);
    expect(await sql`select writer from fingerprint_refusals`).toEqual([{ writer: "anna" }]);
  });
});

describe("watching", () => {
  test("names a writer who invents many choices", async () => {
    await start();
    const { ids } = await take("anna", 10);
    await give("anna", ids.map((id) => ({ ...answerFor(id, "anna"), knows: "well", choices: { weather: { seasons: ["winter", "fall", "monsoon"] } } })));
    expect((await readProgress(sql)).warnings).toContainEqual({ writer: "anna", reason: "An answer names 2.0 choices on average that are not in the list." });
  });

  test("counts what is done, in work and refused, and forgets a refusal once it is corrected", async () => {
    await start({ games: 10 });
    const { ids } = await take("anna", 4);
    await take("ben", 2, 10);
    await give("anna", [answerFor(ids[0]!, "anna"), { ...answerFor(ids[1]!, "anna"), knows: "barely", scores: {}, flags: {}, choices: {}, unknown: [] }], 20);
    await give("anna", [{ ...answerFor(ids[2]!, "anna"), knows: "" }, { ...answerFor(ids[3]!, "anna"), version: "9" }], 20);
    const progress = () => readProgress(sql, { now: later(30) });
    expect(await progress()).toMatchObject({
      games: { wanted: 10, done: 2, inWork: 4, refused: 2, barelyKnown: 1 }, answers: { wanted: 10, given: 2 }, perHour: null, endsAt: null,
      writers: [
        { writer: "anna", answers: 2, lastHour: 2, inHand: 2, refused: 2, lastSeen: later(20) },
        { writer: "ben", answers: 0, lastHour: 0, inHand: 2, refused: 0, lastSeen: later(10) },
      ],
    });
    await give("anna", answerFor(ids[2]!, "anna"), 25);
    expect((await progress()).games).toMatchObject({ done: 3, inWork: 3, refused: 1 });
  });

  test("measures the speed over the last hour and says when it ends", async () => {
    await start({ games: 30 });
    for (let round = 0; round < 2; round += 1) {
      const { ids } = await take("anna", 6, round * 15);
      await give("anna", ids.map((id) => answerFor(id, "anna")), round * 15 + 15);
    }
    const { answers, perHour, endsAt } = await readProgress(sql, { now: later(30) });
    expect({ answers, perHour }).toEqual({ answers: { wanted: await wantedGames(), given: 12 }, perHour: 24 });
    expect(endsAt).toEqual(later(30 + ((answers.wanted - 12) / 24) * 60));
    // After a pause of two hours the last hour says nothing.
    expect(await readProgress(sql, { now: later(150) })).toMatchObject({ perHour: null, endsAt: null });
  });

  const wantedGames = async () => (await sql<{ games: number }[]>`select count(*)::int as games from fingerprint_queue`)[0]!.games;
});
