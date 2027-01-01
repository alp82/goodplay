import { beforeEach, describe, expect, test } from "vitest";
import { atlasMatches } from "../app/feel/atlas-matches.server.ts";
import { atlasOf } from "../app/feel/atlas.server.ts";
import { ownAreas } from "../app/feel/own-areas.server.ts";
import { ownFit } from "../app/taste/answers.server.ts";
import { getGame } from "../core/catalog/game.ts";
import { allByFeel, gamesThatAre, findAspects, findByFeel, getAspects, readFeelQuery, understand } from "../core/feel/index.ts";
import { lookForNew, readFeel } from "../core/feel/memory.ts";
import { proveLikeness } from "../core/feel/proof.ts";
import { EMPTY_FORM, type TasteForm } from "../core/taste/verdicts.ts";
import { describeReasons } from "../core/similarity/reason.ts";
import { madeUpDatabase } from "./support/database.ts";
import { FEEL_DEFINITION, JUDGED, writeFeel } from "./support/feel.ts";

const sql = await madeUpDatabase();
const ids = new Map((await sql<{ id: number; igdb: number }[]>`select id, igdb_id as igdb from games`).map(({ id, igdb }) => [igdb, id]));
const idOf = (igdb: number) => ids.get(igdb)!;
await writeFeel(sql, JUDGED);
await lookForNew(sql);

/** Every test begins with the same fingerprints. */
beforeEach(async () => {
  await sql`delete from fingerprints where version = ${FEEL_DEFINITION.version} and game_id <> all(${Object.keys(JUDGED).map((igdb) => idOf(Number(igdb)))}::int[])`;
  await lookForNew(sql);
});

const search = (link: string) => findByFeel(sql, readFeelQuery(new URLSearchParams(link.replace(/like=(\d+)/g, (_, igdb) => `like=${idOf(Number(igdb))}`))));
const names = async (link: string) => (await search(link)).games.map((game) => game.name);
const resultOf = async (link: string, name: string) => (await search(link)).games.find((game) => game.name === name);
const addresses = (aspects: { address: string }[]) => aspects.map(({ address }) => address);

describe("games like another one", () => {
  test("come by how they feel, not by what they are called", async () => {
    expect((await names(`like=${10}`))[0]).toBe("Lamp Black");
    expect((await names("like=19"))[0]).toBe("Orthogonal");
    expect((await names("like=20"))[0]).toBe("Soil & Circuit");
  });

  test("don't have the game itself among them", async () => {
    expect(await names("like=10")).not.toContain("Skerry Light");
  });

  test("say what they share, in words from the list", async () => {
    const found = await resultOf("like=10", "Lamp Black");
    expect(found!.fit).toBeGreaterThan(60);
    expect(found!.reasons.length).toBeGreaterThanOrEqual(2);
    expect(found!.reasons.every(({ because }) => because === "shared")).toBe(true);
    expect(addresses(found!.reasons)).toContain("feel.fear");
  });

  test("lie between two games when both are named", async () => {
    const page = await search("like=10&like=12");
    expect(page.like.map((game) => game.name)).toEqual(["Skerry Light", "Tidelock"]);
    expect(page.games.map((game) => game.name)).not.toContain("Skerry Light");
    expect(page.games.length).toBeGreaterThan(0);
  });

  test("can't be found for a game without a fingerprint, and the page is told", async () => {
    const page = await search("like=24");
    expect(page.like).toMatchObject([{ name: "Bluff & Bastion", hasFingerprint: false }]);
    expect(page.games).toEqual([]);
  });
});

describe("wishes", () => {
  test("bring those with a lot of it to the top, and say so", async () => {
    const page = await search("more=make.farming");
    expect(page.games.slice(0, 2).map((game) => game.name).toSorted()).toEqual(["Smoker & Veil", "Soil & Circuit"]);
    expect(page.games[0]!.reasons[0]).toMatchObject({ address: "make.farming", label: "Farming", because: "more", score: 9 });
    expect(page.more).toMatchObject([{ address: "make.farming", degree: null }]);
  });

  test("for a choice or a flag work too", async () => {
    expect((await names("more=world.places.lighthouse")).slice(0, 2).toSorted()).toEqual(["Lamp Black", "Skerry Light"]);
    expect((await names("more=together.couch")).slice(0, 2).toSorted()).toEqual(["Kart Kobolds", "Kart Kobolds 2"]);
  });

  test("turn a search from a game away from it", async () => {
    const [plain, turned] = await Promise.all([search("like=10"), search("like=10&less=feel.fear")]);
    const fitOf = (page: typeof plain, name: string) => page.games.find((game) => game.name === name)?.fit ?? 0;
    expect(fitOf(turned, "Lamp Black")).toBeLessThan(fitOf(plain, "Lamp Black"));
  });

  test("never shuts out what has it, and less only lowers the fit", async () => {
    expect(await names("more=feel.tension&less=fight.sneaking")).toContain("Lamp Black");
    expect(await names("more=feel.tension&never=fight.sneaking")).not.toContain("Lamp Black");
    expect(await names("more=feel.tension&never=world.places.lighthouse")).not.toContain("Skerry Light");
  });

  test("don't take unknown for nothing", async () => {
    const page = await search("more=feel.coziness&never=feel.fear");
    const unsure = page.games.find((game) => game.name === "Purl Harbour");
    expect(addresses(unsure!.unsure)).toEqual(["feel.fear"]);
    expect(page.games.find((game) => game.name === "Smoker & Veil")!.unsure).toEqual([]);
  });

  test("name what is hardly there", async () => {
    const found = await resultOf("more=feel.fear&more=make.farming", "Skerry Light");
    expect(addresses(found!.lacks)).toEqual(["make.farming"]);
  });

  test("for what stands in several places count a mere place for less", async () => {
    // It has no ship to sail, only one to walk on.
    expect((await resultOf("more=any.ships", "Zeppelin Weather"))!.reasons[0]).toMatchObject({ address: "any.ships", score: 6 });
  });

  test("that the list doesn't know are left out", async () => {
    expect(await search("more=feel.nonsense")).toMatchObject({ more: [], games: [], total: 0 });
  });
});

describe("what a search is about", () => {
  const lighthouse = ["Lamp Black", "Skerry Light"];

  test("is a must, however many other wishes a game grants", async () => {
    const found = await names("more=feel.calm&more=feel.coziness&more=world.places.lighthouse");
    expect(found.slice(0, 2).toSorted()).toEqual(lighthouse);
    // The place in the line doesn't matter, and neither does a word that says how much.
    expect(await names("more=world.places.lighthouse&more=feel.coziness&more=feel.calm")).toEqual(found);
    expect((await names("more=world.places.lighthouse&lots=feel.coziness&more=feel.calm")).slice(0, 2).toSorted()).toEqual(lighthouse);
  });

  test("is the game that somebody names, and then no wish is a must", async () => {
    // One puzzle is most like the other, and has no farm.
    expect((await names("like=23&more=make.farming"))[0]).toBe("Hexagonal Bees");
  });

  test("leaves the order to how the games feel", async () => {
    const [calm, tense] = await Promise.all([names("more=make.farming&more=feel.coziness"), names("more=make.farming&more=feel.tension")]);
    expect(calm.slice(0, 2).toSorted()).toEqual(tense.slice(0, 2).toSorted());
  });

  test("doesn't empty the page when hardly any game has it, and only those that do are counted", async () => {
    const page = await search("more=world.places.lighthouse&more=make.farming");
    expect(page.games.length).toBeGreaterThan(page.total);
    const [last] = page.games.slice(page.total);
    expect(last!.lacks.length).toBeGreaterThan(0);
  });

  test("is named first where it is missing", async () => {
    const found = await resultOf("more=feel.coziness&more=feel.tension&more=make.farming", "Skerry Light");
    expect(addresses(found!.lacks)).toEqual(["make.farming", "feel.coziness"]);
  });
});

describe("degrees", () => {
  test("a bit of it finds those where it isn't the main thing", async () => {
    const [bit, lots] = await Promise.all([names("bit=feel.tension"), names("lots=feel.tension")]);
    expect(bit.indexOf("Tidelock")).toBeLessThan(bit.indexOf("Pressure Hull") === -1 ? Infinity : bit.indexOf("Pressure Hull"));
    expect(lots[0]).toBe("Pressure Hull");
    expect(lots).not.toContain("Tidelock");
  });

  test("a little less allows some of it, and hardly any doesn't", async () => {
    expect((await resultOf("slightly=feel.tension", "Tidelock"))!.fit).toBeGreaterThan(75);
    expect(await names("hardly=feel.tension")).not.toContain("Tidelock");
  });

  test("a bit more is a small step from the start game", async () => {
    // Orthogonal has 2 of it, Tidelock has 5, and Pressure Hull has 9.
    const [bit, lots] = await Promise.all([search("like=23&bit=feel.tension"), search("like=23&lots=feel.tension")]);
    const fitOf = (page: typeof bit, name: string) => page.games.find((game) => game.name === name)?.fit ?? 0;
    expect(fitOf(bit, "Tidelock") - fitOf(bit, "Pressure Hull")).toBeGreaterThan(fitOf(lots, "Tidelock") - fitOf(lots, "Pressure Hull"));
    expect(bit.more).toMatchObject([{ address: "feel.tension", degree: "little" }]);
  });

  test("are read from a sentence", async () => {
    const read = async (text: string) => {
      const { more, less, never } = await understand(sql, text);
      const say = ({ address, degree }: { address: string; degree: string | null }) => (degree ? `${address} ${degree}` : address);
      return { more: more.map(say), less: less.map(say), never: addresses(never) };
    };
    expect(await read("very tense")).toEqual({ more: ["feel.tension lots"], less: [], never: [] });
    expect(await read("a bit of farming, hardly any fighting")).toEqual({ more: ["make.farming little"], less: ["fight.amount lots"], never: [] });
    expect(await read("a little less scary and a lot more funny")).toMatchObject({ less: ["any.horror little"], more: ["humor.amount lots"] });
    // The opposite of a word turns the degree around with it.
    expect(await read("very easy")).toEqual({ more: [], less: ["challenge.difficulty lots"], never: [] });
  });
});

describe("filters and pages", () => {
  test("the catalog's filters hold here too", async () => {
    const page = await search("more=feel.calm&from=2020");
    expect(page.total).toBeGreaterThan(0);
    expect(page.games.every(({ releaseYear, outside }) => (releaseYear !== null && releaseYear >= 2020) === (outside.length === 0))).toBe(true);
  });

  test("where hardly anything passes them, games from other years follow, the nearest first", async () => {
    const [old, ...others] = (await search("more=make.farming")).games.filter(({ fit }) => fit >= 45).toSorted((a, b) => a.releaseYear! - b.releaseYear!);
    const page = await search(`more=make.farming&to=${old!.releaseYear}`);
    expect(page).toMatchObject({ total: 1, games: [{ name: old!.name, outside: [] }, { name: others[0]!.name, outside: ["years"] }] });
    expect(page.games.slice(1).every(({ fit, outside }) => fit < 45 && outside.length > 0)).toBe(true);
  });

  test("a platform is what somebody owns, so games for others follow only where nothing fits", async () => {
    const outside = async (link: string) => (await search(link)).games.filter((game) => game.outside.includes("platform")).length;
    expect(await outside("more=feel.calm&platform=mac")).toBe(0);
    const page = await search("more=world.places.lighthouse&platform=dc");
    expect(page.total).toBe(0);
    expect(page.games.every((game) => game.outside.includes("platform"))).toBe(true);
    expect(page.games.length).toBeGreaterThan(0);
  });

  test("a port that passes a filter stands for the game that was judged", async () => {
    await sql`insert into fingerprint_families (game_id, judged_game_id) values (${idOf(13)}, ${idOf(12)}) on conflict (game_id) do update set judged_game_id = excluded.judged_game_id`;
    expect((await search("like=13")).like).toMatchObject([{ name: "Tidelock: Below Zero Hour", hasFingerprint: true }]);
    expect(await ownAreas(sql, idOf(13))).toEqual(await ownAreas(sql, idOf(12)));
    expect(await atlasOf(sql, idOf(13))).toEqual(await atlasOf(sql, idOf(12)));
  });

  test("a port is as old as the game itself", async () => {
    const [first] = await sql<{ year: number }[]>`select release_year as year from catalog where game_id = ${idOf(12)}`;
    await sql`insert into fingerprint_families (game_id, judged_game_id) values (${idOf(13)}, ${idOf(12)}) on conflict (game_id) do update set judged_game_id = excluded.judged_game_id`;
    await sql`update catalog set release_year = ${first!.year + 9} where game_id = ${idOf(13)}`;
    expect(await names(`more=feel.tension&from=${first!.year}&to=${first!.year}`)).toContain("Tidelock");
    const later = (await search(`more=feel.tension&from=${first!.year + 5}`)).games.filter(({ name }) => name.startsWith("Tidelock"));
    expect(later.every(({ outside }) => outside.includes("years"))).toBe(true);
  });

  test("an empty search has ideas and no games", async () => {
    const page = await search("");
    expect(page).toMatchObject({ games: [], total: 0, searched: Object.keys(JUDGED).length });
    expect(page.ideas.length).toBeGreaterThan(3);
    expect(page.ideas.every(({ turn }) => turn === "more")).toBe(true);
  });

  test("ideas never repeat what was asked, and can lead away from a start game", async () => {
    const page = await search("like=10&more=feel.curiosity");
    expect(addresses(page.ideas)).not.toContain("feel.curiosity");
    expect(page.ideas.some(({ turn }) => turn === "less")).toBe(true);
  });
});

describe("words", () => {
  const first = async (text: string) => (await findAspects(sql, text))[0]?.address;

  test.each([
    ["a label", "farming", "make.farming"],
    ["another word for it", "lonely", "feel.loneliness"],
    ["the beginning of a word", "lone", "feel.loneliness"],
    ["a typo", "lonley", "feel.loneliness"],
    ["a choice", "lighthouse", "world.places.lighthouse"],
    ["what stands in several places", "ships", "any.ships"],
    ["how long somebody has", "ten minutes", "any.short_sessions"],
  ])("are found by %s", async (_, text, address) => {
    expect(await first(text)).toBe(address);
  });

  test("that mean the opposite say so", async () => {
    expect((await findAspects(sql, "easy"))[0]).toMatchObject({ address: "challenge.difficulty", turn: "less" });
  });

  test("that mean nothing find nothing", async () => {
    expect(await findAspects(sql, "xqzzyqvw")).toEqual([]);
    expect(await findAspects(sql, "  ")).toEqual([]);
  });

  test("come with how many games have them", async () => {
    expect((await findAspects(sql, "lighthouse"))[0]!.games).toBe(2);
    const groups = await getAspects(sql);
    expect(groups[0]!.key).toBe("any");
    expect(groups.find(({ key }) => key === "make")!.aspects.map(({ label }) => label)).toEqual(["Farming", "Crafting"]);
  });
});

describe("a sentence", () => {
  test("names games and wishes", async () => {
    const { like, more, never, left } = await understand(sql, "like Skerry Light, but with more farming and no fighting");
    expect(like.map((game) => game.name)).toEqual(["Skerry Light"]);
    expect(addresses(more)).toEqual(["make.farming"]);
    expect(addresses(never)).toEqual(["fight.amount"]);
    expect(left).toEqual([]);
  });

  test("names a game without saying so, also with a typo after like", async () => {
    expect((await understand(sql, "Tidelock but scarier")).like.map((game) => game.name)).toEqual(["Tidelock"]);
    expect((await understand(sql, "like skery light")).like.map((game) => game.name)).toEqual(["Skerry Light"]);
  });

  test("leaves small words where they belong to something", async () => {
    const meant = async (text: string) => {
      const { more, less, never } = await understand(sql, text);
      return [more, less, never].map(addresses);
    };
    // "With friends" is one thing, and "no" before something the list has as a whole isn't a refusal.
    expect(await meant("with friends")).toEqual([["together.with"], [], []]);
    expect(await meant("no fighting")).toEqual([[], [], ["fight.amount"]]);
    expect(await meant("a farm")).toEqual([["make.farming"], [], []]);
    expect(await meant("not too hard, not scary")).toEqual([[], ["challenge.difficulty", "any.horror"], []]);
  });

  test("says which words it didn't understand", async () => {
    expect((await understand(sql, "farming with xqzzyqvw")).left).toEqual(["xqzzyqvw"]);
  });
});

describe("a game's own feel", () => {
  test("begins with what makes it what it is", async () => {
    const { areas } = (await ownAreas(sql, idOf(20)))!;
    expect(areas.map(({ area }) => area)).toContain("building");
    expect(areas.find(({ area }) => area === "building")!.words[0]).toMatchObject({ sign: expect.any(String), key: "make.farming", text: "farming", area: "building", slug: "farming" });
    expect(areas.length).toBeLessThanOrEqual(4);
    expect(areas.filter(({ words }) => words.length === 0 || words.length > 3)).toEqual([]);
  });

  test("leaves out what is hardly there, and what says no more than its area", async () => {
    const keys = async (igdb: number) => (await ownAreas(sql, idOf(igdb)))!.areas.flatMap(({ words }) => words.map(({ key }) => key));
    expect(await keys(20)).not.toContain("world.nature");
    expect(await keys(28)).not.toContain("story.importance");
    expect(await keys(1)).not.toContain("fight.amount");
  });

  test("the count and the covers require every word at the strength of the game, once per family", async () => {
    const words = ["feel.fear", "feel.tension"];
    const list = (igdb: number) => atlasMatches(sql, idOf(igdb), words, 0);
    // Both have equal tension. One has more fear.
    expect(await list(10)).toMatchObject({ count: 1, games: [{ id: idOf(10) }] });
    const lower = await list(11);
    expect(lower).toMatchObject({ count: 2, games: [{ id: idOf(11) }, { id: idOf(10) }] });
    expect(await list(20)).toBeNull();
    expect(await atlasMatches(sql, idOf(10), ["story.importance"], 0)).toBeNull();
    await writeFeel(sql, { 21: { traits: { "feel.tension": 10 }, unknown: ["feel.fear"] } });
    await sql`insert into fingerprint_families (game_id, judged_game_id) values (${idOf(13)}, ${idOf(11)}) on conflict (game_id) do update set judged_game_id = excluded.judged_game_id`;
    await lookForNew(sql);
    expect(await list(13)).toEqual(lower);
  });

  test("only a faint word still opens the details, but no words leave no way in", async () => {
    await writeFeel(sql, { 21: { traits: { "feel.calm": 3 } }, 24: { traits: { "feel.calm": 2 } } });
    await lookForNew(sql);
    expect(await ownAreas(sql, idOf(21))).toMatchObject({ count: 1, areas: [] });
    expect(await atlasOf(sql, idOf(21))).toMatchObject([{ key: "feel.calm", strong: false }]);
    expect(await ownAreas(sql, idOf(24))).toBeNull();
    expect(await atlasOf(sql, idOf(24))).toEqual([]);
  });

  test("is nothing for a game that nobody has judged", async () => {
    expect(await ownAreas(sql, idOf(24))).toBeNull();
  });
});

describe("new fingerprints", () => {
  test("show up without a restart, and changed ones too", async () => {
    expect(await names("more=make.farming")).not.toContain("Pocket Apiary");
    await writeFeel(sql, { 21: { traits: { "make.farming": 10, "feel.calm": 6 } } });
    await lookForNew(sql);
    expect((await names("more=make.farming"))[0]).toBe("Pocket Apiary");
    await writeFeel(sql, { 21: { traits: { "feel.calm": 6 } } });
    await lookForNew(sql);
    expect(await names("more=make.farming")).not.toContain("Pocket Apiary");
  });

  test("leave a search that is under way alone", async () => {
    const before = (await readFeel(sql))!.prints;
    await writeFeel(sql, { 21: { traits: { "make.farming": 10 } } });
    await lookForNew(sql);
    expect(before.size).toBe(Object.keys(JUDGED).length);
    expect((await readFeel(sql))!.prints.size).toBe(before.size + 1);
  });

  test("can come between somebody's taste and their search, which then goes without them", async () => {
    const form: TasteForm = { ...EMPTY_FORM, games: [9, 19, 23].map((igdb) => ({ id: idOf(igdb), verdict: "loved", at: 1 })) };
    const query = readFeelQuery(new URLSearchParams("more=make.farming"));
    const own = await ownFit(sql, form);
    await writeFeel(sql, { 21: { traits: { "make.farming": 10, "feel.calm": 6 } } });
    await lookForNew(sql);
    const found = async (by: typeof own) => (await findByFeel(sql, query, { own: by! })).games.map(({ name }) => name);
    const before = await found(own);
    expect(before).toContain("Soil & Circuit");
    expect(before).not.toContain("Pocket Apiary");
    expect(await found(await ownFit(sql, form))).toContain("Pocket Apiary");
  });
});

describe("similar games on a game's page", () => {
  const similarTo = async (igdb: number) => {
    const lookup = await getGame(sql, idOf(igdb));
    if (lookup?.found !== "page") throw new Error(`Game ${igdb} has no page.`);
    return lookup.page.similar;
  };

  test("put what feels alike first and say what is in common", async () => {
    const [first] = await similarTo(20);
    expect(first).toMatchObject({ name: "Soil & Circuit" });
    expect(first!.reason).toMatch(/^In common: |, in common: /);
  });

  test("keep those that nobody has judged yet, with the reason they had", async () => {
    const similar = await similarTo(9);
    expect(similar.find((game) => game.name === "Gull's Errand")!.reason).toContain("falconry");
  });

  test("stay as they were for a game without a fingerprint", async () => {
    const [row] = await sql<{ items: { id: number }[] }[]>`select items from similar_games where game_id = ${idOf(24)}`;
    expect((await similarTo(24)).map((game) => game.id)).toEqual(row!.items.map(({ id }) => id));
  });

  test("have neither the game itself nor another version of it, and few of its series", async () => {
    const own = (await similarTo(1)).map((game) => game.name);
    expect(own).not.toContain("Ashfall Keep");
    expect(own).not.toContain("Ashfall Keep Remastered");
    expect(own.filter((name) => name.startsWith("Ashfall")).length).toBeLessThanOrEqual(2);
    expect(own).not.toContain("Velvet Hours");
  });

  test("leave out a mod of the game, however much it feels like it", async () => {
    await writeFeel(sql, { 37: JUDGED[10]! });
    await lookForNew(sql);
    expect((await similarTo(11)).map((game) => game.name)).toContain("Darker Nights");
    expect((await similarTo(10)).map((game) => game.name)).not.toContain("Darker Nights");
  });

  test("name what is in common one by one, because a label can have a comma of its own", () => {
    const reason = describeReasons([{ kind: "developer", id: 1 }, { kind: "keyword", id: 2 }], (kind) => (kind === "company" ? "Quillfern Studio" : "falconry"), ["One idea, taken far", "Runs"]);
    expect(reason).toBe("Same developer (Quillfern Studio), in common: one idea, taken far · runs");
  });
});

test("the proof counts series without being told about them", async () => {
  const proof = (await proveLikeness(sql))!;
  expect(proof.games).toBe(Object.keys(JUDGED).length);
  expect(proof.series.asked).toBeGreaterThan(3);
  expect(proof.series.order).toBeGreaterThan(0.9);
  // The invented list has few of the traits that the code has words for.
  expect(proof.lost).toContain("feel.unease");
  expect(proof.lost).not.toContain("feel.tension");
});

test("a list without warnings only promises exclusions that are known", async () => {
  const never = [{ address: "feel.fear" }];
  const { ids: matches } = await gamesThatAre(sql, { more: [], less: [], never });
  expect(matches).toContain(idOf(20));
  expect(matches).not.toContain(idOf(26));
});

test("a ranked list without warnings also requires known exclusions", async () => {
  const found = await allByFeel(sql, readFeelQuery(new URLSearchParams("more=feel.coziness&never=feel.fear")));
  expect(found).toContain(idOf(20));
  expect(found).not.toContain(idOf(26));
});
