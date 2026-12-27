import { describe, expect, test, vi } from "vitest";
import { germanTitle, type NamedInGerman } from "../core/catalog/german-titles.ts";

vi.hoisted(() => {
  process.env.GOODPLAY_LANGUAGE = "de";
});
const { readGerman } = await import("../core/feel/german.ts");
const { GERMAN_GRAMMAR, GERMAN_WORDS } = await import("../core/feel/german-words.ts");
const { NAMES } = await import("../app/feel/names.server.ts");
const { wordForTrait } = await import("../core/feel/vocabulary.ts");

const TITLES = new Set(["pflanzen gegen zombies", "der herr der ringe die zwei turme"]);
const ENGLISH = new Set("horror indie sandbox survival crafting coop cozy game games with a run where you die in the war so fun hat".split(" "));
const GAMES = new Set(["die sims", "winter"]);
const reader = readGerman(NAMES, TITLES);
const heard = (text: string) => reader.inEnglish(text, { word: (word) => ENGLISH.has(word), game: async (name) => GAMES.has(name) });
/** Without the fillers, which say nothing to the search. */
const read = async (text: string) => (await heard(text))?.replace(/\b(?:the|for|and)\b/g, " ").replace(/\s+/g, " ").replace(/ ,/g, ",").trim();

describe("a German sentence", () => {
  test("says what somebody wants and what not", async () => {
    expect(await read("gemütliches Spiel ohne Angst zum Bauen")).toBe(`cozy game without ${wordForTrait("feel.fear")}, building`);
    expect(await read("Kämpfe mag ich nicht")).toBe("without fighting");
    expect(await read("nicht zu schwer")).toBe("not too hard");
    // Whoever has no umlauts on their keys, and whoever types in a hurry.
    expect(await read("gemuetliches Spiel")).toBe("cozy game");
    expect(await read("gemütlches Spiel")).toBe("cozy game");
  });

  test("says with whom, how long, from when and on what", async () => {
    expect(await read("mit meiner Frau auf dem Sofa")).toBe("with my wife on couch");
    expect(await read("zu viert online")).toBe("4 people online");
    expect(await read("unter 10 Stunden")).toBe("under 10 hours");
    expect(await read("mein Sohn ist 8 Jahre alt")).toBe("my son 8 years old");
    expect(await read("aus den 90ern")).toBe("from 90s");
    expect(await read("von 2010 bis 2015")).toBe("from 2010 to 2015");
    expect(await read("Horrorspiele auf der Switch")).toMatch(/games on Switch$/);
  });

  test("keeps the names of games as they are", async () => {
    expect(await read("wie Zelda, aber kürzer")).toBe("like Zelda, but short");
    expect(await read("Spiele wie Stardew Valley ohne Zeitdruck")).toBe("games like Stardew Valley without time pressure");
    expect(await read("Pflanzen gegen Zombies aber schwerer")).toBe("Pflanzen gegen Zombies but hard");
    expect(await heard("so was wie die Sims")).toContain("like die Sims");
  });

  test("is one only when a word in it is German", async () => {
    for (const english of ["cozy game", "a game where you die in the war", "so fun with a hat", "Hollow Knight", "Red Dead Redemption", ""]) expect(await heard(english)).toBeNull();
  });

  test("each German word says one thing", () => {
    for (const list of [GERMAN_WORDS, GERMAN_GRAMMAR]) {
      const said = list.trim().split("\n").flatMap((line) => line.slice(line.indexOf(": ") + 2).split(", "));
      expect(said.filter((word, at) => said.indexOf(word) !== at || word.trim() === "")).toEqual([]);
    }
  });
});

describe("the German title of a game", () => {
  const game = (over: Partial<NamedInGerman>): NamedInGerman => ({ slug: "a-game", name: "The Settlers", popularity: 500, titles: [{ title: "Die Siedler™", isAlternative: false }], wikidata: null, ...over });

  test("of a well-known game needs a second word for it", () => {
    expect(germanTitle(game({}))).toBeNull();
    expect(germanTitle(game({ popularity: 3 }))).toBe("Die Siedler");
    expect(germanTitle(game({ wikidata: [{ name: "Die Siedler", language: "de" }] }))).toBe("Die Siedler");
    expect(germanTitle(game({ wikidata: [{ name: "The Settlers", language: "en" }] }))).toBeNull();
  });

  test("is the one that both know, and of several the shortest", () => {
    const titles = ["Die Siedler: Aufbruch", "Die Siedler", "Siedeln"].map((title) => ({ title, isAlternative: false }));
    expect(germanTitle(game({ popularity: 3, titles }))).toBe("Siedeln");
    expect(germanTitle(game({ titles, wikidata: [{ name: "Die Siedler", language: "de" }] }))).toBe("Die Siedler");
  });

  test("is none when it is only the same one again", () => {
    expect(germanTitle(game({ popularity: 3, titles: [{ title: "The Settlers®", isAlternative: false }] }))).toBeNull();
  });
});
