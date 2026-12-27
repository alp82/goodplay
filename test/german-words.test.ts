import { readFileSync } from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { plain } from "../app/charts/title.ts";
import { readCatalogQuery } from "../core/catalog/query.ts";
import type { FilterOptions } from "../core/catalog/overview.ts";
import { germanNames } from "./support/german-names.ts";

vi.hoisted(() => {
  process.env.GOODPLAY_LANGUAGE = "de";
});
const { titleOf, feelingOf } = await import("../app/charts/title.server.ts");
const { wishText } = await import("../app/feel/query.ts");
const { namedLike, traitCalled, namesToComplete } = await import("../app/feel/names.server.ts");
const { LANDS, ROUND_OF_WORDS } = await import("../app/word-planet/words.ts");
const { LOOK, PLACES, slugOf } = await import("../app/word-planet/groups.ts");
const { sharedName } = await import("../core/similarity/german.ts");
const { regionName } = await import("../app/texts/regions.ts");

const { words, said, groups, rare } = germanNames();
const twice = (texts: string[]) => texts.filter((text, at) => texts.indexOf(text) !== at);
/** Longer ones come into the next column at 1440 pixels, or past the edge of a phone. */
const [LONGEST, LONGEST_GROUP] = [32, 26];

describe("the German names", () => {
  test("every word and every group has one", () => {
    for (const file of ["app/word-planet/words.ts", "app/feel/words.ts", "app/word-planet/groups.ts"]) expect(readFileSync(file, "utf8")).toContain(" / ");
    // Those that are the same in both are named twice as well, so one that is missing shows.
    const lines = readFileSync("app/word-planet/words.ts", "utf8").match(/=[^;`\n]+(?=[;`])/g)!.filter((entry) => /^=[^=\s]/.test(entry));
    expect(lines.length).toBeGreaterThan(800);
    expect(lines.filter((entry) => !/^=.+ \/ .+$/.test(entry))).toEqual([]);
    expect(words.filter(({ text }) => !/\p{L}|\d/u.test(text))).toEqual([]);
    expect([words.length, groups.length]).toEqual([1537, 61]);
  });

  test("each trait of the list that isn't on the planet has one as well", () => {
    const { traits } = JSON.parse(readFileSync("verify/traits.json", "utf8")) as { traits: Record<string, string> };
    const all = Object.entries(traits).flatMap(([address, choices]) => (choices ? choices.split(" ").map((choice) => `${address}.${choice}`) : [address]));
    const known = new Set([...words, ...said].map(({ address }) => address).concat(rare.map(([address]) => address)));
    expect(all.length).toBeGreaterThan(1500);
    expect(all.filter((address) => !known.has(address))).toEqual([]);
    expect(rare.filter(([address]) => words.some((word) => word.address === address))).toEqual([]);
  });

  test("none stands twice in an area, and no two groups have the same", () => {
    for (const area of PLACES) expect(twice(ROUND_OF_WORDS.filter((word) => word.area === area).map(({ text }) => text.toLowerCase()))).toEqual([]);
    expect(twice(LANDS.map(({ name }) => name))).toEqual([]);
  });

  test("what is called the same in English is called the same in German, because the workers only say the English name", () => {
    const names = Map.groupBy(said, ({ en }) => en);
    expect([...names].filter(([, all]) => new Set(all.map(({ text }) => text)).size > 1)).toEqual([]);
  });

  test("they fit into the columns, on the wheels and on a phone", () => {
    expect(words.filter(({ text }) => text.length > LONGEST).map(({ text }) => text)).toEqual([]);
    expect(groups.filter(({ text }) => text.length > LONGEST_GROUP).map(({ text }) => text)).toEqual([]);
    expect(words.filter(({ text }) => Math.max(...text.split(/[ -]/).map((part) => part.length)) > 22).map(({ text }) => text)).toEqual([]);
  });

  test("addresses and what is stored stay English", () => {
    expect(ROUND_OF_WORDS.filter(({ en, slug }) => slug !== slugOf(en))).toEqual([]);
    expect(ROUND_OF_WORDS.filter(({ slug }) => !/^[a-z0-9-]+$/.test(slug))).toEqual([]);
  });

  test("every letter of them has been drawn", () => {
    const { faces } = JSON.parse(readFileSync("app/word-planet/letters.json", "utf8")) as { faces: { glyphs: Record<string, unknown> }[] };
    const all = [...ROUND_OF_WORDS.map(({ text }) => text), ...LANDS.map(({ name }) => name), ...PLACES.map((place) => LOOK[place].name), "ÄÖÜäöüß„“"].join("").normalize("NFC");
    for (const { glyphs } of faces) expect([...new Set(all)].filter((letter) => letter !== " " && !(letter in glyphs)), "Run node app/word-planet/letters.mjs").toEqual([]);
  });
});

describe("a sentence around any of them", () => {
  const options = { genres: [], themes: [], platforms: [{ slug: "switch", name: "Switch" }] } as unknown as FilterOptions;
  const title = (search: string, feeling = "") => plain(titleOf({ ...readCatalogQuery(new URLSearchParams(search)), sort: "best" }, options, feeling));

  test("a title needs no endings", () => {
    expect(title("words=with-drones")).toBe("Die besten Spiele mit Drohnen");
    expect(title("words=coziness+building")).toBe("Die besten Spiele: Gemütlichkeit und Bauen");
    expect(title("words=coziness+with-drones+in-japan+building&platform=switch&from=2020&to=2020")).toBe("Die besten Spiele aus 2020 für Switch mit Drohnen und in Japan: Gemütlichkeit und Bauen");
    expect(title("words=party-games+dark-humor")).toBe("Die besten Partyspiele: schwarzer Humor");
    expect(title("words=dragons-to-fly")).toBe("Die besten Spiele: auf Drachen fliegen");
  });

  test("every word stands in its title as it is", () => {
    const titles = ROUND_OF_WORDS.map((word) => ({ word, says: title(`words=${word.slug}`) }));
    expect(titles.filter(({ word, says }) => !says.endsWith(word.text)).map(({ says }) => says)).toEqual([]);
    // Behind "Spiele" without a colon there has to be something that begins with a small word.
    expect(titles.filter(({ says }) => /^Die besten Spiele (?!\p{Ll}+ )/u.test(says) && !says.endsWith("gestrandet")).map(({ says }) => says)).toEqual([]);
  });

  test("the small words before it fit too", () => {
    const wish = (key: string, amount: "never" | "less" | "more" | "lots", compared = false) => wishText({ key, amount }, compared, {});
    expect([wish("humor.deadpan", "never"), wish("humor.deadpan", "more", true), wish("feel.fear", "less", true), wish("feel.fear", "lots")]).toEqual(["ohne trockenen Humor", "mehr trockener Humor", "weniger Angst", "jede Menge Angst"]);
    expect([wish("play.power.drones", "never"), wish("world.places.ship", "never")]).toEqual(["nicht mit Drohnen", "nicht auf einem Schiff"]);
    const refused = ROUND_OF_WORDS.map(({ address, text }) => wishText({ key: address, amount: "never" }, false, { [address]: text }));
    expect(refused.filter((says) => /^ohne (?:in|im|am|auf|aus|als|mit|bei|für|zum|nach|unter|über|vom?|durch|ohne|fast) /.test(says))).toEqual([]);
  });

  test("a sentence of the search by feel goes on from the title", () => {
    const names = new Map([[1, "Zelda"]]);
    const search = (feel: string) => title(`words=with-drones+coziness&${feel}`, feelingOf(feel, names));
    expect(search("never=feel.fear&lots=humor.amount")).toBe("Die besten Spiele mit Drohnen: Gemütlichkeit, ohne Angst und jede Menge Humor");
    expect(search("like=1&less=feel.fear")).toBe("Die besten Spiele mit Drohnen wie Zelda, aber weniger Angst: Gemütlichkeit");
  });
});

describe("typing one", () => {
  const first = (text: string) => namedLike(text, 5)[0]?.address;
  test("finds it by its name and by its beginning", () => {
    expect([first("drohnen"), first("mit drohnen"), first("droh"), first("gemütlichkeit"), first("gemuetlich")]).toEqual(["play.power.drones", "play.power.drones", "play.power.drones", "feel.coziness", "feel.coziness"]);
    expect(ROUND_OF_WORDS.filter(({ address, text }) => !namedLike(text.toLowerCase(), 9).some((one) => one.address === address && one.isExact)).map(({ text }) => text)).toEqual([]);
  });

  test("in the line it is the trait itself, however somebody writes it", () => {
    expect([traitCalled("Gemütlichkeit"), traitCalled("GEMUETLICHKEIT"), traitCalled("Drohnen"), traitCalled("mit Drohnen"), traitCalled("strassenrennen"), traitCalled("Tetris")]).toEqual([
      "feel.coziness", "feel.coziness", "play.power.drones", "play.power.drones", "kind.names.street_racer", null,
    ]);
    expect(namesToComplete()).toEqual(expect.arrayContaining(["gemütlichkeit", "drohnen", "mit drohnen"]));
  });
});

test("what the planet of all games and the reasons say has German names too", () => {
  expect([regionName("Cozy"), regionName("Soulslikes"), sharedName("time loop"), sharedName("roguelike")]).toEqual(["Gemütlich", "Soulslikes", "Zeitschleife", "Roguelike"]);
});
