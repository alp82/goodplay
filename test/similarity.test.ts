import { describe, expect, test } from "vitest";
import { saysNothingAboutPlay } from "../core/similarity/noise.ts";
import { loadSimilarityGames, rebuildSimilarGames } from "../core/similarity/rebuild.ts";
import { describeReasons } from "../core/similarity/reason.ts";
import { type Reason, type SimilarityGame, SimilarityIndex, type Trait, type TraitKind } from "../core/similarity/similar.ts";
import { meaningOf } from "../core/similarity/vocabulary.ts";
import { madeUpDatabase } from "./support/database.ts";

const trait = (kind: Trait["kind"], id: number, changes: Partial<Trait> = {}): Trait => ({
  kind, id, weight: 1, named: true, covers: [], ...changes,
});
const reason = (kind: TraitKind, id: number): Reason => ({ kind, id });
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

  test("several things in common beat a single rare one", () => {
    const common = [2, 3, 4].map((id) => trait("theme", id));
    const index = new SimilarityIndex([
      game(1, [FALCONRY, ...common]), game(2, [FALCONRY, trait("theme", 5), trait("theme", 6), trait("theme", 7)]), game(3, [ADVENTURE, ...common]),
      ...Array.from({ length: 60 }, (_, number) => game(100 + number, [common[number % 3]!, ADVENTURE])), ...crowd(200, 2000),
    ]);
    const ids = idsOf(index, 1, { count: 100 });
    expect(ids[0]).toBe(3);
    expect(ids).toContain(2);
  });

  test("IGDB's own neighbours get ahead, from either side, but are no reason by themselves", () => {
    const index = new SimilarityIndex([
      game(1, [FALCONRY], { neighbours: [8, 9] }), ...[2, 3, 4, 5, 6].map((id) => game(id, [FALCONRY])),
      game(7, [FALCONRY], { neighbours: [1] }), game(8, [FALCONRY]), game(9, []), ...crowd(100, 50),
    ]);
    expect(idsOf(index, 1)).toEqual([8, 7, 2, 3, 4, 5, 6]);
  });

  test("a good reason comes before a weak one, which only fills a short list", () => {
    const index = new SimilarityIndex([
      game(1, [ADVENTURE, FALCONRY]), game(2, [FALCONRY, ...[11, 12, 13, 14].map((id) => trait("keyword", id))]),
      ...crowd(100, 200, { popularity: 5000 }),
    ]);
    const ids = idsOf(index, 1);
    expect(ids[0]).toBe(2);
    expect(ids).toHaveLength(6);
  });

  test("what a trait means too little to name helps to rank and never stands alone", () => {
    const accent = trait("detail", 1, { named: false });
    const index = new SimilarityIndex([
      game(1, [FALCONRY, accent]), game(2, [FALCONRY]), game(3, [FALCONRY, accent]), game(4, [accent]), ...crowd(100, 50),
    ]);
    expect(index.similarTo(1)).toEqual([
      { id: 3, reasons: [reason("keyword", 1)] }, { id: 2, reasons: [reason("keyword", 1)] },
    ]);
  });

  test("among equals the better known game comes first", () => {
    const index = new SimilarityIndex([game(1, [ADVENTURE]), ...crowd(100, 400), game(900, [ADVENTURE], { popularity: 800 })]);
    expect(idsOf(index, 1)[0]).toBe(900);
  });

  test("a platform that thousands of games are for is nothing in common", () => {
    const index = new SimilarityIndex([
      game(1, [], { platforms: [6], year: 1991 }),
      ...Array.from({ length: 5001 }, (_, number) => game(10 + number, [], { platforms: [6], year: 1991 })),
    ]);
    expect(index.similarTo(1)).toEqual([]);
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

describe("what a term of IGDB means", () => {
  const labelOf = (kind: Parameters<typeof meaningOf>[0], name: string) => meaningOf(kind, name)?.label;
  const coveredBy = (word: string) => meaningOf("keyword", word)!.covers.map((meaning) => meaning.label);

  test.each([
    ["shmup", "shoot 'em up"], ["Shoot 'em Up", "shoot 'em up"], ["scrolling shooter", "shoot 'em up"], ["zombie survival", "zombies"],
    ["deckbuilding", "deck-building"], ["funny", "comedy"], ["post-apocalyptic", "the end of the world"],
  ])("the keyword %s is %s", (keyword, label) => {
    expect(labelOf("keyword", keyword)).toBe(label);
  });

  test.each(["british accent", "canonical death", "forced slow walking", "steam achievements", "gravity"])(
    "the keyword %s is nothing to choose a game by",
    (keyword) => expect(meaningOf("keyword", keyword)).toBeNull(),
  );

  test("a genre or theme reads well in a sentence, also one that IGDB adds later", () => {
    expect(labelOf("genre", "Role-playing (RPG)")).toBe("role-playing");
    expect(labelOf("genre", "Hack and slash/Beat 'em up")).toBe("hack and slash");
    expect(labelOf("theme", "4X (explore, expand, exploit, and exterminate)")).toBe("4X strategy");
    expect(labelOf("genre", "Party Quiz")).toBe("party quiz");
    expect(meaningOf("genre", "Walking Simulator")).toBe(meaningOf("keyword", "walking simulator"));
  });

  test("what fits thousands of games of every kind isn't worth naming", () => {
    expect(meaningOf("genre", "Indie")).toBeNull();
    expect(meaningOf("mode", "Single player")).toBeNull();
    expect(meaningOf("genre", "Adventure")!.worth).toBe("general");
    expect(meaningOf("perspective", "First person")!.worth).toBe("general");
  });

  test("the specific says the general too, over several steps", () => {
    expect(coveredBy("bullet hell")).toEqual(expect.arrayContaining(["shoot 'em up", "shooter"]));
    expect(coveredBy("space combat")).toEqual(expect.arrayContaining(["space", "science fiction"]));
  });
});

describe("the traits of a game", async () => {
  const sql = await madeUpDatabase();
  const labelsOf = async (igdbId: number) => {
    const [row] = await sql<{ id: number }[]>`select id from games where igdb_id = ${igdbId}`;
    const { traits } = (await loadSimilarityGames(sql)).find((candidate) => candidate.id === row!.id)!;
    const terms = await sql<{ kind: string; id: number; name: string }[]>`select kind, id, name from terms`;
    return traits.filter((own) => own.named).flatMap((own) => {
      const term = terms.find((candidate) => candidate.kind === own.kind && candidate.id === own.id);
      return term ? [meaningOf(term.kind as "keyword", term.name)?.label ?? term.name] : [];
    });
  };

  test("include what their keywords already say", async () => {
    expect(await labelsOf(25)).toEqual(expect.arrayContaining(["deck-building", "card and board games"]));
  });

  test("leave out scenery when the game has many keywords", async () => {
    expect(await labelsOf(23)).toContain("portals");
    await sql`
      with added as (
        insert into terms (kind, id, name) select 'keyword', 9000 + n, 'thing ' || n from generate_series(1, 20) n returning id
      )
      update games set keyword_ids = keyword_ids || (select array_agg(id) from added) where igdb_id = 23`;
    expect(await labelsOf(23)).not.toContain("portals");
  });
});

describe("the reason", () => {
  const names: Record<string, string> = {
    "series:1": "Ashfall Keep", "franchise:1": "Ashfall Keep", "company:1": "Quillfern Studio", "keyword:1": "falconry",
    "keyword:2": "dragon", "keyword:3": "shmup", "keyword:4": "scrolling shooter", "theme:3": "Fantasy", "platform:33": "Game Boy",
  };
  const reasonFor = (...reasons: Reason[]) => describeReasons(reasons, (kind, id) => names[`${kind}:${id}`]);

  test("is one short line that names what is shared", () => {
    expect(reasonFor(reason("series", 1), reason("developer", 1), reason("keyword", 1))).toBe(
      "Same series (Ashfall Keep), same developer (Quillfern Studio), shares falconry",
    );
    expect(reasonFor(reason("keyword", 1), reason("keyword", 2), reason("theme", 3))).toBe("Shares falconry, dragons and fantasy");
    expect(reasonFor({ kind: "platform", id: 33, year: 1992 })).toBe("Also on Game Boy, 1992");
  });

  test("says nothing twice", () => {
    expect(reasonFor(reason("keyword", 3), reason("keyword", 4))).toBe("Shares shoot 'em up");
  });

  test("names the specific and not the general it includes", () => {
    const shooter = trait("genre", 5);
    const bulletHell = trait("keyword", 6, { covers: [shooter] });
    const shared = [shooter, bulletHell, FALCONRY];
    const index = new SimilarityIndex([game(1, shared), game(2, shared), ...crowd(100, 100)]);
    expect(index.similarTo(1)[0]!.reasons).toEqual([reason("keyword", 6), reason("keyword", 1)]);
  });

  test("names the series first, and neither its franchise nor its studio", () => {
    const shared = [ADVENTURE, FALCONRY, trait("franchise", 1), trait("developer", 1), trait("series", 1)];
    const index = new SimilarityIndex([game(1, shared), game(2, shared), ...crowd(100, 100)]);
    const { reasons } = index.similarTo(1)[0]!;
    expect(reasons).toEqual([reason("series", 1), reason("keyword", 1), reason("genre", 1)]);
  });

  test("names the two most telling traits", () => {
    const shared = [ADVENTURE, trait("theme", 1), FALCONRY];
    const index = new SimilarityIndex([
      game(1, shared), game(2, shared), ...crowd(100, 100), ...Array.from({ length: 10 }, (_, number) => game(300 + number, [trait("theme", 1)])),
    ]);
    expect(index.similarTo(1)[0]!.reasons).toEqual([reason("keyword", 1), reason("theme", 1)]);
  });
});

test("the generator recovers deck-building neighbours from traits after the saved lists are gone", async () => {
  const sql = await madeUpDatabase();
  await sql`delete from similar_games`;
  await rebuildSimilarGames(sql, new Date("2026-12-26"));
  const rows = await sql`
    select o.igdb_id from similar_games s join games g on g.id = s.game_id,
      jsonb_array_elements(s.items) with ordinality i(item, place) join games o on o.id = (item->>'id')::int
    where g.igdb_id = 24 order by place`;
  expect(rows.map(({ igdb_id }) => igdb_id)).toContain(25);
});
