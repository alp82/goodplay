import { beforeAll, describe, expect, test } from "vitest";
import { readCatalogQuery } from "../core/catalog/query.ts";
import { type FoundPage, findWished, readCompletions } from "../core/find/index.ts";
import { Completer } from "../core/find/complete.ts";
import { withoutSaid } from "../core/find/read.ts";
import { madeUpDatabase } from "./support/database.ts";

const sql = await madeUpDatabase();
const find = (address: string): Promise<FoundPage> => findWished(sql, readCatalogQuery(new URLSearchParams(address)), { withPlaces: true });
const namesOf = ({ games }: FoundPage) => games.map(({ name }) => name);
const NOTHING = { play: null, platform: null, from: null, to: null };

describe("what somebody types on all games", () => {
  test("is a name, and what the words mean", async () => {
    expect(namesOf(await find("q=skerry+light"))).toEqual(["Skerry Light"]);
    // Nobody has a game called so.
    expect(namesOf(await find("q=horror"))).toEqual(expect.arrayContaining(["Skerry Light", "Lamp Black"]));
    expect(namesOf(await find("q=scary+puzzles"))).toEqual(await find("genre=puzzle&theme=horror").then(namesOf));
  });

  test("finds what a word says of a game that nowhere has that word", async () => {
    const found = await find("q=storm");
    const names = await sql<{ name: string }[]>`select name from search_names where normalized like '%storm%'`;
    expect(names).toEqual([]);
    expect(found.total).toBeGreaterThan(0);
    expect(found.without).toBeNull();
  });

  test("says a console, years and company as a filter does", async () => {
    for (const [said, chosen] of [["q=ps5", "platform=ps5"], ["q=games+from+2018", "from=2018&to=2018"], ["q=games+for+two+on+one+screen", "play=two-on-one-screen"], ["q=horror+on+the+switch", "q=horror&platform=switch"]] as const) {
      const [typed, filtered] = await Promise.all([find(said), find(chosen)]);
      expect(typed.total, said).toBeGreaterThan(0);
      expect(namesOf(typed), said).toEqual(namesOf(filtered));
      expect(typed.total, said).toBe(filtered.total);
    }
    expect((await find("q=horror+on+the+switch")).said).toEqual({ ...NOTHING, platform: "switch" });
  });

  test("holds beside a filter that somebody has chosen", async () => {
    expect(namesOf(await find("q=ashfall&platform=ps5"))).toEqual(["Ashfall Keep II: The Thaw", "Ashfall Keep Remastered"]);
    expect(namesOf(await find("q=ashfall+ps5&from=2023&to=2023"))).toEqual(["Ashfall Keep II: The Thaw"]);
  });

  test("finds what is like a game, the most alike first", async () => {
    const found = await find("q=games+like+ashfall+keep");
    expect(found.total).toBeGreaterThan(1);
    expect(namesOf(found)).not.toContain("Ashfall Keep");
  });

  test("lets go of one thing when nothing is all of it, and says which", async () => {
    const typed = await find("q=horror+ps5&genre=puzzle");
    expect(typed.total).toBeGreaterThan(0);
    expect(typed.without).toMatchObject({ what: "text", words: "ps5", query: { text: "horror", genre: "puzzle" } });
    const chosen = await find("genre=puzzle&from=1950&to=1951");
    expect(chosen.without).toMatchObject({ what: "from", words: null, query: { genre: "puzzle", from: null, to: null } });
    expect(namesOf(chosen)).toEqual(namesOf(await find("genre=puzzle")));
    // There is nothing else to let go of.
    expect(await find("q=xqzzyqvw")).toMatchObject({ total: 0, without: null });
  });

  test("never lets go of an age, because it is there for a child", async () => {
    const found = await find("genre=puzzle&from=1950&to=1951&age=6");
    expect(found.without).toMatchObject({ what: "from", query: { age: 6, genre: "puzzle" } });
    expect(found.total).toBeGreaterThan(0);
    expect(namesOf(found)).toEqual(namesOf(await find("genre=puzzle&age=6")));
    // Without the age there would be some.
    expect((await find("theme=horror")).total).toBeGreaterThan(0);
    expect((await find("theme=horror&age=3")).without).toMatchObject({ what: "theme", query: { age: 3 } });
  });

  test("goes as a whole, with the small words before it", async () => {
    expect(await withoutSaid(sql, "horror on the super nintendo", { ...NOTHING, platform: "snes" })).toEqual({ platform: "horror" });
    expect(await withoutSaid(sql, "cozy switch games from 2019", { ...NOTHING, platform: "switch", from: 2019, to: 2019 })).toEqual({ platform: "cozy games from 2019", years: "cozy switch games" });
  });
});

describe("the rest of a word", () => {
  let completer: Completer;
  beforeAll(async () => void (completer = new Completer(await readCompletions(sql))));
  const small = new Completer({ known: "the legend of zelda\nhorror\nportal\nport royale\npokémon\nassassin's creed\nstar wars", whole: "port\nstar", small: "the\nof" });

  test("comes from kinds, consoles and names", () => {
    expect(["horr", "swi", "ashf", "skerry l"].map((typed) => completer.restOf(typed))).toEqual(["or", "tch", "all keep", "ight"]);
  });

  test("fits what was typed, however it is written", () => {
    expect(["Horr", "zel", "POKE", "assassins c", "games with horr"].map((typed) => small.restOf(typed))).toEqual(["or", "", "mon", "reed", "or"]);
    expect(small.restOf("legend of z")).toBe("elda");
  });

  test("stays away where nothing is missing", () => {
    for (const typed of ["", "h", "horror", "horror ", "the", "xqz", "scary port"]) expect(small.restOf(typed), typed).toBe("");
  });

  test("a word that begins another is finished all the same, and half a one isn't", () => {
    expect([small.restOf("port"), small.isFinished("port")]).toEqual(["al", true]);
    expect([small.isFinished("horr"), small.isFinished("horror"), small.isFinished("halo 3"), small.isFinished("port ")]).toEqual([false, true, true, true]);
  });
});

test("eight online excludes a four-player game even with no other wishes", async () => {
  const eight = await find("q=online+for+8");
  expect(eight.said?.play).toBe("8-online");
  expect(namesOf(eight)).toEqual(await find("play=8-online").then(namesOf));
  expect(namesOf(eight)).toContain("Kart Kobolds");
  expect(namesOf(await find("q=online+for+8+on+Switch"))).toEqual(["Kart Kobolds"]);
  expect((await find("q=couch+co-op+for+6")).total).toBe(0);
});

test("upcoming needs a future date even for a vague release and newest order", async () => {
  const local = await madeUpDatabase();
  const today = new Date("2026-06-15");
  const look = (q: string, sort = "popular") => findWished(local, readCatalogQuery(new URLSearchParams({ q, sort })), { today });
  await local`update catalog set player_votes = 0, critic_votes = 0, release_year = 2026, release_date = '2026-06-15', release_precision = 'day'`;
  await local`update catalog set release_date = '2026-01-01', release_precision = 'year' where name = 'Ashfall Keep'`;
  await local`update catalog set release_date = '2026-06-16' where name = 'Kart Kobolds'`;
  await local`update catalog set release_year = 2027, release_date = '2027-01-01', release_precision = 'year' where name = 'Kart Kobolds 2'`;
  for (const q of ["upcoming", "unreleased", "not out yet"]) expect(namesOf(await look(q)).sort()).toEqual(["Kart Kobolds", "Kart Kobolds 2"]);
  expect(namesOf(await look("upcoming", "newest"))).toEqual(["Kart Kobolds 2", "Kart Kobolds"]);
  expect(namesOf(await look("upcoming this year"))).toEqual(["Kart Kobolds"]);
  expect(namesOf(await look("this year"))).not.toContain("Kart Kobolds 2");
});
