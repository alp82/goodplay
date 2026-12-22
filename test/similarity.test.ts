import { describe, expect, test } from "vitest";
import { saysNothingAboutPlay } from "../core/similarity/noise.ts";
import { describeReasons } from "../core/similarity/reason.ts";
import { type SimilarityGame, SimilarityIndex, type Trait, type TraitKind } from "../core/similarity/similar.ts";

const trait = (kind: TraitKind, id: number): Trait => ({ kind, id });
const ADVENTURE = trait("genre", 1);
const FALCONRY = trait("keyword", 1);

function game(id: number, traits: Trait[], changes: Partial<SimilarityGame> = {}): SimilarityGame {
  return {
    id, traits, neighbours: [], versions: [], platforms: [], year: null, popularity: 0, erotic: false, suggestable: true,
    ...changes,
  };
}

/** Games that share nothing but a common genre, so that a rare trait can stand out. */
const crowd = (from: number, count: number, changes: Partial<SimilarityGame> = {}) =>
  Array.from({ length: count }, (_, index) => game(from + index, [ADVENTURE], changes));

const idsOf = (index: SimilarityIndex, id: number, options = {}) => index.similarTo(id, options).map((result) => result.id);

describe("which games are similar", () => {
  test("a rare shared trait beats a common one, even against famous games", () => {
    const index = new SimilarityIndex([
      game(1, [ADVENTURE, FALCONRY]), game(2, [FALCONRY]), ...crowd(100, 200, { popularity: 5000 }),
    ]);
    expect(idsOf(index, 1)[0]).toBe(2);
  });

  test("a game with every trait there is isn't similar to everything", () => {
    const everything = Array.from({ length: 60 }, (_, index) => trait("keyword", index + 1));
    const index = new SimilarityIndex([
      game(1, [FALCONRY, trait("keyword", 2)]), game(2, [FALCONRY, trait("keyword", 2)]), game(3, everything), ...crowd(100, 50),
    ]);
    expect(idsOf(index, 1).slice(0, 2)).toEqual([2, 3]);
  });

  test("IGDB's own neighbours count, also without a shared trait and from the other side", () => {
    const index = new SimilarityIndex([
      game(1, [ADVENTURE], { neighbours: [2] }), game(2, []), game(3, [], { neighbours: [1] }), ...crowd(100, 50),
    ]);
    const results = index.similarTo(1, { count: 60 });
    expect(results.find((result) => result.id === 2)!.reasons).toEqual([{ kind: "neighbour" }]);
    expect(results.map((result) => result.id)).toContain(3);
  });

  test("among equals the better known game comes first", () => {
    const index = new SimilarityIndex([game(1, [ADVENTURE]), ...crowd(100, 400), game(900, [ADVENTURE], { popularity: 800 })]);
    expect(idsOf(index, 1)[0]).toBe(900);
  });

  test("a game with nothing but a platform gets games for it from the same years", () => {
    const index = new SimilarityIndex([
      game(1, [], { platforms: [33], year: 1991 }), game(2, [], { platforms: [33], year: 1992, popularity: 9 }),
      game(3, [], { platforms: [33], year: 2020, popularity: 99 }), game(4, [], { platforms: [6], year: 1991 }),
    ]);
    expect(index.similarTo(1)).toEqual([{ id: 2, reasons: [{ kind: "platform", id: 33, year: 1992 }] }]);
  });
});

describe("what is left out", () => {
  test("the game itself and other versions of it, whichever names the other", () => {
    const index = new SimilarityIndex([
      game(1, [FALCONRY], { versions: [2] }), game(2, [FALCONRY], { versions: [1] }),
      game(3, [FALCONRY], { versions: [1] }), game(4, [FALCONRY]),
    ]);
    expect(idsOf(index, 1)).toEqual([4]);
  });

  test("a second version of a game that is already listed", () => {
    const index = new SimilarityIndex([
      game(1, [FALCONRY]), game(2, [FALCONRY], { versions: [3], popularity: 5 }), game(3, [FALCONRY], { versions: [2] }),
    ]);
    expect(idsOf(index, 1)).toEqual([2]);
  });

  test("more than two games of one series", () => {
    const series = trait("series", 1);
    const index = new SimilarityIndex([
      ...[1, 2, 3, 4, 5].map((id) => game(id, [series, FALCONRY])), game(9, [FALCONRY]),
    ]);
    const ids = idsOf(index, 1);
    expect(ids.filter((id) => id <= 5)).toHaveLength(2);
    expect(ids).toContain(9);
  });

  test("cancelled games, and erotic ones unless the game itself is", () => {
    const index = new SimilarityIndex([
      game(1, [FALCONRY]), game(2, [FALCONRY], { suggestable: false }), game(3, [FALCONRY], { erotic: true }),
      game(4, [FALCONRY], { erotic: true }), game(5, [FALCONRY]),
    ]);
    expect(idsOf(index, 1)).toEqual([5]);
    expect(idsOf(index, 3)).toEqual(expect.arrayContaining([4, 5]));
    expect(idsOf(index, 2)).toHaveLength(2);
  });
});

test.each([
  ["steam achievements", true], ["pax east 2016", true], ["fan translation - portuguese", true], ["game jam", true],
  ["dualshock 4 support for pc", true], ["year in the title", true], ["loot boxes", true],
  ["steampunk", false], ["witch", false], ["falconry", false], ["free running", false], ["pirates", false], ["pve", false],
])("the keyword %s says nothing about how a game plays: %s", (keyword, expected) => {
  expect(saysNothingAboutPlay(keyword)).toBe(expected);
});

describe("the reason", () => {
  const names: Record<string, string> = {
    "series:1": "Ashfall Keep", "franchise:1": "Ashfall Keep", "company:1": "Quillfern Studio", "keyword:1": "falconry",
    "keyword:2": "dragons", "theme:3": "Fantasy", "platform:33": "Game Boy", "genre:7": "Role-playing (RPG)", "perspective:8": "First person",
  };
  const reasonFor = (...reasons: Parameters<typeof describeReasons>[0]) =>
    describeReasons(reasons, (kind, id) => names[`${kind}:${id}`]);

  test("is one short line that names what is shared", () => {
    expect(reasonFor(trait("series", 1), trait("developer", 1), trait("keyword", 1))).toBe(
      "Same series (Ashfall Keep), same developer (Quillfern Studio), shares falconry",
    );
    expect(reasonFor(trait("keyword", 1), trait("keyword", 2), trait("theme", 3))).toBe("Shares falconry, dragons and fantasy");
    expect(reasonFor({ kind: "neighbour" })).toBe("Suggested by IGDB");
    expect(reasonFor({ kind: "platform", id: 33, year: 1992 })).toBe("Also on Game Boy, 1992");
  });

  test("names what a reader understands before what hardly any game has", () => {
    const cheetah = trait("keyword", 9);
    const shared = [ADVENTURE, FALCONRY, cheetah];
    const index = new SimilarityIndex([
      game(1, shared), game(2, shared), ...Array.from({ length: 10 }, (_, number) => game(10 + number, [FALCONRY])), ...crowd(100, 30_000),
    ]);
    expect(index.similarTo(1)[0]).toEqual({ id: 2, reasons: [FALCONRY, ADVENTURE, cheetah] });
  });

  test("writes genres as part of a sentence, but keeps abbreviations", () => {
    expect(reasonFor(trait("genre", 7), trait("perspective", 8))).toBe("Shares role-playing (RPG) and first person");
  });

  test("names the series first, and not again as a franchise", () => {
    const shared = [ADVENTURE, FALCONRY, trait("franchise", 1), trait("series", 1)];
    const index = new SimilarityIndex([game(1, shared), game(2, shared), ...crowd(100, 100)]);
    const { reasons } = index.similarTo(1)[0]!;
    expect(reasons[0]).toEqual(trait("series", 1));
    expect(reasons).not.toContainEqual(trait("franchise", 1));
  });

  test("names the most telling traits first", () => {
    const index = new SimilarityIndex([game(1, [ADVENTURE, FALCONRY]), game(2, [ADVENTURE, FALCONRY]), ...crowd(100, 100)]);
    expect(index.similarTo(1)[0]!.reasons[0]).toEqual(FALCONRY);
  });
});
