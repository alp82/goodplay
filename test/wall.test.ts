import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { captionStrip, heldTogether, wrap } from "../app/wall/caption.ts";
import { newDeck, PASSING, refill, WAITING } from "../app/wall/deck.ts";
import { biggestFirst, type CoverSize, coverSize, sizeRuleText } from "../app/wall/cover-size.ts";
import { emptyShare, fillWall, layoutLike, layoutWall, type Screen, type WallLayout } from "../app/wall/layout.ts";
import { hasOtherLetters, languageOf, longestPiece, room } from "../app/wall/letters.ts";
import { type Box, nextBox } from "../app/wall/move.ts";

const both = (combined: number) => ({ combined, critics: combined, players: combined });
const onlyPlayers = (players: number) => ({ combined: null, critics: null, players });
const onlyCritics = (critics: number) => ({ combined: null, critics, players: null });
const nothing = { combined: null, critics: null, players: null };

describe("the size of a cover", () => {
  test.each([
    [44, 1],
    [79.4, 1],
    [79.5, 2],
    [84.4, 2],
    [84.5, 3],
    [89.4, 3],
    [89.5, 4],
    [100, 4],
  ])("follows the score as it is shown: %d gives size %i", (score, size) => {
    expect(coverSize(both(score), "both")).toBe(size);
  });

  test("is one smaller with half a score, whichever half it is", () => {
    expect([95, 87, 81, 60].map((score) => coverSize(onlyPlayers(score), "both"))).toEqual([3, 2, 1, 1]);
    expect([95, 87, 81, 60].map((score) => coverSize(onlyCritics(score), "both"))).toEqual([3, 2, 1, 1]);
  });

  test("is the smallest without a score", () => {
    expect(coverSize(nothing, "both")).toBe(1);
  });

  test("follows only the side that was picked, and players have steps of their own", () => {
    const game = { combined: 86, critics: 91, players: 79 };
    expect([coverSize(game, "critics"), coverSize(game, "both"), coverSize(game, "players")]).toEqual([4, 3, 1]);
    expect([79.4, 79.5, 85.5, 91.5].map((score) => coverSize(onlyPlayers(score), "players"))).toEqual([1, 2, 3, 4]);
  });

  test("asks nothing more of a game with one score when that side was picked", () => {
    expect(coverSize(onlyCritics(91), "critics")).toBe(4);
    expect(coverSize(onlyPlayers(99), "critics")).toBe(1);
  });
});

describe("the words for the rule", () => {
  test("name the points, and the half score only where one hangs", () => {
    expect(sizeRuleText([both(91), nothing], "both")).toBe("Covers grow at 80, 85 and 90 points.");
    expect(sizeRuleText([both(91), onlyPlayers(70)], "both")).toContain("A game with only critics or only players starts at 85.");
  });

  test("don't promise big covers where none hangs", () => {
    expect(sizeRuleText([both(71), nothing], "both")).toContain("None of these games is there yet");
    expect(sizeRuleText([nothing, nothing], "both")).toContain("Nobody has scored these games yet");
    // Players gave one of them 83, and its cover is small all the same.
    expect(sizeRuleText([onlyPlayers(83), both(71)], "both")).toContain("or from 85 with only critics or only players");
  });
});

describe("the words for one side", () => {
  test("name that side and its own points", () => {
    expect(sizeRuleText([both(91), onlyPlayers(70)], "critics")).toMatch(/critics/i);
    expect(sizeRuleText([both(91), onlyPlayers(70)], "critics")).toContain("80, 85 and 90");
    expect(sizeRuleText([both(95)], "players")).toMatch(/players/i);
    expect(sizeRuleText([both(95)], "players")).toContain("80, 86 and 92");
  });

  test("don't promise big covers where that side has none", () => {
    // Players love it, and critics never saw it.
    const games = [onlyPlayers(97), onlyPlayers(60)];
    expect(sizeRuleText(games, "critics")).not.toBe(sizeRuleText([both(91)], "critics"));
    expect(games.map((game) => coverSize(game, "critics"))).toEqual([1, 1]);
  });
});

describe("the cover that a wall opens with", () => {
  const unknown = both(60);

  test("is the first of the biggest", () => {
    const games = [unknown, both(86), both(88)];
    expect(biggestFirst(games, "both")).toEqual([games[1], unknown, games[2]]);
  });

  test("stays for each side, to grow or shrink in its place", () => {
    const leads = { combined: 88, critics: 89, players: 87 };
    const loved = { combined: 84, critics: 77, players: 91 };
    for (const side of ["critics", "both", "players"] as const) expect(biggestFirst([unknown, loved, leads], side)[0]).toBe(leads);
  });

  test("gives way when that side thinks far less of it", () => {
    const forCritics = { combined: 86, critics: 95, players: 77 };
    const forPlayers = { combined: 82, critics: 70, players: 90 };
    expect(biggestFirst([forCritics, forPlayers], "both")[0]).toBe(forCritics);
    expect(biggestFirst([forCritics, forPlayers], "players")[0]).toBe(forPlayers);
  });
});

describe("the deck for a pick", () => {
  const wall = (count: number) => Array.from({ length: count }, (_, id) => ({ id }));
  /** The same numbers in every run, spread well enough to shuffle with. */
  const chance = (seed: number) => {
    let state = seed * 7_368_787;
    return () => ((state = (state * 48_271) % 2_147_483_647) / 2_147_483_647);
  };
  const ids = (cards: { id: number }[]) => cards.map((card) => card.id);

  test("deals every game once before one comes again", () => {
    const games = wall(40);
    const { cards, passing } = newDeck(games, { random: chance(7) });
    expect(passing).toBe(PASSING);
    expect(ids(cards.slice(passing)).toSorted((a, b) => a - b)).toEqual(ids(games));
  });

  test("lets any game be the pick, but not the one before", () => {
    const games = wall(5);
    const picks = new Set(Array.from({ length: 200 }, (_, seed) => newDeck(games, { last: games[2], random: chance(seed + 1) }).cards[PASSING]!.id));
    expect([...picks].toSorted()).toEqual([0, 1, 3, 4]);
  });

  test("lets only cards fly past whose picture is there, and none that waits behind the pick", () => {
    const isReady = (card: { id: number }) => card.id < 10;
    for (let seed = 1; seed < 50; seed++) {
      const deck = newDeck(wall(40), { isReady, random: chance(seed) }).cards;
      const passing = deck.slice(0, PASSING);
      expect(passing.every(isReady)).toBe(true);
      const inSight = ids(deck.slice(PASSING, PASSING + WAITING + 1));
      expect(passing.some((card) => inSight.includes(card.id))).toBe(false);
    }
  });

  test("deals the pick at once while a slow line has brought fewer than three pictures", () => {
    const games = wall(40);
    const { cards, passing } = newDeck(games, { last: games[1], isReady: ({ id }) => id < 2, random: chance(3) });
    expect(passing).toBe(0);
    expect(ids(cards).toSorted((a, b) => a - b)).toEqual(ids(games));
    expect(cards[0]!.id).not.toBe(1);
    expect(newDeck(wall(40), { isReady: ({ id }) => id < 3 }).passing).toBe(PASSING);
    expect(newDeck(wall(2)).passing).toBe(PASSING);
  });

  test.each([2, 3, 4, 7])("never puts a card on itself, and never ends, on a wall of %i", (count) => {
    const games = wall(count);
    for (let seed = 1; seed < 30; seed++) {
      const random = chance(seed);
      let deck = newDeck(games, { random }).cards;
      for (let at = PASSING; at < PASSING + 30; at++) deck = refill(deck, at, games, random);
      expect(deck.length).toBeGreaterThan(PASSING + 30 + WAITING);
      deck.forEach((card, index) => expect(card.id, `card ${index}`).not.toBe(deck[index + 1]?.id));
    }
  });
});

const SCREENS: Screen[] = ["phone", "tablet", "desk"];
const sizesOf = (text: string) => [...text].map(Number) as CoverSize[];

/** Every cell with the game that covers it. Fails when two games want the same one. */
function cellsOf({ columns, rows, places }: WallLayout): (number | null)[][] {
  const cells = Array.from({ length: rows }, () => new Array<number | null>(columns).fill(null));
  places.forEach(({ column, row, span, down, alone }, game) => {
    for (let y = row - 1; y < row - 1 + down; y++) {
      for (let x = column - 1; x < (alone ? columns : column - 1 + span); x++) {
        expect(cells[y]?.[x], `row ${y + 1}, column ${x + 1}`).toBeNull();
        cells[y]![x] = game;
      }
    }
  });
  return cells;
}

describe("the wall", () => {
  // Pages of the real catalog: its first page, consoles old and new, a list by score, and games without one.
  const pages = {
    "the most popular games": "111212111213312313113231",
    "popular games with two of 90": "231141421111123241223134",
    "Super Nintendo": "332232121113212131122111",
    "one good game among unknown ones": "111111211111111111111111",
    "the highest scores": "444444433333333333333333",
    "no score at all": "111111111111111111111111",
    "a few results": "31121",
    "one result": "4",
  };

  test.each(SCREENS.flatMap((screen) => Object.entries(pages).map(([name, sizes]) => [screen, name, sizes] as const)))(
    "on a %s hangs %s without two covers in one place",
    (screen, _, sizes) => {
      const layout = layoutWall(sizesOf(sizes), screen);
      expect(layout.places).toHaveLength(sizes.length);
      expect(layout.places[0]).toMatchObject({ column: 1, row: 1 });
      cellsOf(layout);
    },
  );

  test.each(
    (["phone", "desk"] as const).flatMap((screen) =>
      (["the most popular games", "popular games with two of 90", "Super Nintendo", "no score at all"] as const).map(
        (name) => [screen, name] as const,
      ),
    ),
  )("on a %s leaves no gap between %s", (screen, name) => {
    const layout = layoutWall(sizesOf(pages[name]), screen);
    expect(layout.holes).toBe(0);
    // Only the end may be ragged, as in any list.
    expect(cellsOf(layout).slice(0, -4).flat()).not.toContain(null);
  });

  test.each(["tablet", "desk"] as const)("on a %s keeps the width of covers whose size stays when another side is picked", (screen) => {
    const forBoth = sizesOf("411131111211111121111111");
    const forPlayers = sizesOf("311121111113111111111211");
    const wall = layoutLike(forBoth, forPlayers, screen);
    expect(wall.columns).toBe(layoutWall(forBoth, screen).columns);
    expect(wall.holes).toBeLessThan(2);
    cellsOf(wall);
    // Even rows have cells of their own, so there is nothing to keep.
    expect(layoutLike(sizesOf("1111"), forPlayers, screen)).toEqual(layoutWall(forPlayers, screen));
  });

  test("puts the words beside a big cover on a phone when no small ones are left to stand there", () => {
    const { places } = layoutWall(sizesOf("33311"), "phone");
    expect(places.map((place) => place.alone ?? false)).toEqual([false, true, true, false, false]);
  });

  test("keeps the first game at the top left of a phone, also when it is a small one", () => {
    expect(layoutWall(sizesOf("131"), "phone").places).toEqual([
      { column: 1, row: 1, span: 2, down: 1 },
      { column: 3, row: 1, span: 4, down: 2 },
      { column: 1, row: 2, span: 2, down: 1 },
    ]);
  });

  test("leaves no gap on a phone beside one of the biggest among big ones", () => {
    const layout = layoutWall(sizesOf("4333343333"), "phone");
    expect(cellsOf(layout).flat()).not.toContain(null);
  });

  test.each(SCREENS)("on a %s gives a better game a bigger cover", (screen) => {
    const sizes = sizesOf("4321432143214321");
    const spans = layoutWall(sizes, screen).places.map((place) => place.span);
    const bySize = ([1, 2, 3, 4] as const).map((size) => new Set(spans.filter((_, index) => sizes[index] === size)));
    for (const set of bySize) expect(set.size).toBe(1);
    const [one, two, three, four] = bySize.map((set) => [...set][0]!);
    expect(one! < two! && two! < three! && three! < four!).toBe(true);
  });

  test("keeps small covers readable: a third of a phone, never less than a twelfth of a desk", () => {
    for (const sizes of Object.values(pages).filter((page) => page.includes("1"))) {
      const phone = layoutWall(sizesOf(sizes), "phone");
      const spans = phone.places.map((place) => place.span / phone.columns);
      expect(Math.min(...spans)).toBeCloseTo(1 / 3);
      expect(layoutWall(sizesOf(sizes), "desk").columns).toBeLessThanOrEqual(12);
    }
  });

  test("gives the same wall every time, so the server and the browser agree", async () => {
    const sizes = sizesOf(pages["popular games with two of 90"]);
    const first = layoutWall(sizes, "desk");
    // Enough other walls to push it out of the memory.
    for (let n = 0; n < 2_100; n++) layoutWall(sizesOf(n.toString(4).replaceAll("0", "4")), "phone");
    expect(layoutWall(sizes, "desk")).toEqual(first);
    expect(layoutWall(sizes, "desk")).not.toBe(first);
  });

  describe("where the page may choose", () => {
    const hang = (sizes: string, choice: { keep: number; least: number }) => {
      const chosen = fillWall(sizesOf(sizes), choice);
      return { chosen, empty: emptyShare(layoutWall(chosen.map((game) => sizesOf(sizes)[game]!), "desk")) };
    };

    test("ends the list where the covers fill the wall to a straight edge", () => {
      const { chosen, empty } = hang("4".repeat(3) + pages["the most popular games"], { keep: 9, least: 19 });
      expect(chosen.length).toBeGreaterThanOrEqual(19);
      expect(chosen).toEqual(chosen.map((_, index) => index));
      expect(empty).toBe(0);
    });

    test("skips a few near the end when a shorter list leaves a gap", () => {
      const { chosen, empty } = hang("333343324312", { keep: 6, least: 8 });
      expect(chosen.slice(0, 6)).toEqual([0, 1, 2, 3, 4, 5]);
      expect(chosen.length).toBeGreaterThanOrEqual(8);
      expect(empty).toBe(0);
    });

    test("takes all when there are few", () => {
      expect(fillWall(sizesOf("32"), { keep: 6, least: 8 })).toEqual([0, 1]);
      expect(fillWall([], { keep: 6, least: 8 })).toEqual([]);
    });
  });

  test("keeps an order that someone asked for", () => {
    // Sorted by score. A small cover would fit well beside a big one, but it belongs near the end.
    for (const [screen, sizes] of [["desk", "444433333332222222211111111"], ["tablet", "444444433333333333333333"]] as const) {
      const { places } = layoutWall(sizesOf(sizes), screen, { inOrder: true });
      const inWall = places.map((place, game) => ({ ...place, game })).sort((a, b) => a.row - b.row || a.column - b.column);
      expect(Math.max(...inWall.map(({ game }, index) => Math.abs(game - index)))).toBeLessThanOrEqual(6);
    }
  });

  test("has nothing to hang without games", () => {
    expect(layoutWall([], "desk").places).toEqual([]);
  });
});

describe("moving over the wall with arrow keys", () => {
  //  a a b
  //  a a c
  //  d e
  const box = (left: number, top: number, size = 10): Box => ({ left, top, right: left + size, bottom: top + size });
  const boxes = [box(0, 0, 22), box(24, 0), box(24, 12), box(0, 24), box(12, 24)];

  test.each([
    ["right from the big cover to the one beside it", 0, "right", 1],
    ["down to the next one in the column", 1, "down", 2],
    ["left back to the big cover", 2, "left", 0],
    ["down from the big cover to the nearer one below", 0, "down", 3],
    ["up to the big cover", 4, "up", 0],
  ] as const)("goes %s", (_, from, direction, to) => {
    expect(nextBox(boxes, from, direction)).toBe(to);
  });

  test("stays where the wall ends", () => {
    expect(nextBox(boxes, 0, "left")).toBeNull();
    expect(nextBox(boxes, 1, "up")).toBeNull();
    expect(nextBox(boxes, 4, "down")).toBeNull();
  });
});

describe("the words below a cover", () => {
  const linesFor = (names: string[], screen: "desk" | "tablet" = "desk") => {
    const layout = layoutWall(names.map(() => 1), screen);
    return captionStrip(names.map((name) => ({ name, size: 1, note: null })), screen, layout, 2).lines;
  };
  const names = (name: string) => Array.from({ length: 24 }, () => name);

  test("get a second line before a name loses its last word", () => {
    expect(linesFor(names("Pong"))).toBe(1);
    expect(linesFor(names("Team Fortress Classic 2"))).toBe(2);
    expect(linesFor(names("The Lord of the Rings: The Battle for Middle-earth II"))).toBe(3);
  });

  test("get a fourth line rather than cut a long name, but never a fifth", () => {
    expect(linesFor(names("Grand Theft Auto: Vice City Stories 20th Anniversary Edition"), "tablet")).toBe(4);
    expect(linesFor(names("The Lord of the Rings: The Battle for Middle-earth II"), "tablet")).toBe(3);
    expect(linesFor(names("ひぐらしのなく頃に粋 ".repeat(9)), "tablet")).toBe(4);
  });

  test("get as many lines in the styles as the wall makes room for", () => {
    const styles = readFileSync(new URL("../app/app.css", import.meta.url), "utf8");
    expect(styles).toMatch(/--most-lines: 3;/);
    expect(styles).toMatch(/--most-lines-small: 4;/);
  });

  test("keep a number and the word before it on one line", () => {
    expect(heldTogether("Team Fortress 2")).toBe("Team Fortress\u00a02");
    expect(heldTogether("Baldur's Gate III")).toBe("Baldur's Gate\u00a0III");
    expect(heldTogether("Cyberpunk 2077")).toBe("Cyberpunk 2077");
    expect(heldTogether("Uncharted 2: Among Thieves")).toBe("Uncharted\u00a02: Among Thieves");
    expect(heldTogether("Counter-Strike 2")).toBe("Counter-\u2060Strike\u00a02");
    expect(heldTogether("Inside")).toBe("Inside");
  });
});

describe("a name in any script", () => {
  test("takes the room of its letters: Asian ones are twice as wide, marks take none", () => {
    expect(room("ゼルダの伝説")).toBe(12);
    expect(room("รัก")).toBe(room("รก"));
    expect(room("Elden Ring")).toBeCloseTo(10, 0);
  });

  test("breaks where its script allows it", () => {
    // Ten letters fit on a line, and an Asian letter counts for two.
    expect(wrap("ゼルダの伝説", 10)).toBe(2);
    expect(wrap("배틀 그라운드", 10)).toBe(2);
    expect(longestPiece("ゼルダの伝説")).toBe(2);
    expect(longestPiece("배틀 그라운드")).toBe(8);
  });

  test("breaks a word only when no line is long enough for it", () => {
    expect(wrap("aaaaaaaaaaaaaaaaaaaa", 11.5)).toBe(2);
    expect(wrap("aa aaaaaaaa", 11.5)).toBe(2);
  });

  test("says its language only where the letters leave no doubt", () => {
    expect(languageOf("ゼルダの伝説")).toBe("ja");
    expect(languageOf("배틀그라운드")).toBe("ko");
    // Chinese and Japanese share these, and Russian isn't the only language in Cyrillic.
    expect(languageOf("三國志")).toBeUndefined();
    expect(languageOf("Тетрис")).toBeUndefined();
    expect(languageOf("Pokémon")).toBeUndefined();
  });

  test("is set in other letters only when it has some", () => {
    expect(["Тетрис", "三國志", "لعبة", "NieR ニーア"].every(hasOtherLetters)).toBe(true);
    expect(["Pokémon", "Ōkami", "Half-Life 2: Episode 1", "★ 100%"].some(hasOtherLetters)).toBe(false);
  });
});
