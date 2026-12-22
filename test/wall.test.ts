import { describe, expect, test } from "vitest";
import { captionStrip } from "../app/wall/caption.ts";
import { type CoverSize, coverSize, sizeRuleText } from "../app/wall/cover-size.ts";
import { emptyShare, fullWallCount, layoutWall, type Screen, type WallLayout } from "../app/wall/layout.ts";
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
    expect(coverSize(both(score))).toBe(size);
  });

  test("is one smaller with half a score, whichever half it is", () => {
    expect([95, 87, 81, 60].map((score) => coverSize(onlyPlayers(score)))).toEqual([3, 2, 1, 1]);
    expect([95, 87, 81, 60].map((score) => coverSize(onlyCritics(score)))).toEqual([3, 2, 1, 1]);
  });

  test("is the smallest without a score", () => {
    expect(coverSize(nothing)).toBe(1);
  });
});

describe("the words for the rule", () => {
  test("name the points, and the half score only where one hangs", () => {
    expect(sizeRuleText([both(91), nothing])).toBe("Covers grow at 80, 85 and 90 points.");
    expect(sizeRuleText([both(91), onlyPlayers(70)])).toContain("With only critics or only players, they stay one size smaller.");
  });

  test("don't promise big covers where none hangs", () => {
    expect(sizeRuleText([both(71), nothing])).toContain("None of these games is there yet");
    expect(sizeRuleText([nothing, nothing])).toContain("Nobody has scored these games yet");
    // Players gave one of them 83, and its cover is small all the same.
    expect(sizeRuleText([onlyPlayers(83), both(71)])).toContain("or from 85 with only critics or only players");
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

  test("finds how many games fill it to a straight edge", () => {
    const sizes = sizesOf("4".repeat(3) + pages["the most popular games"]);
    const emptyWith = (count: number) => emptyShare(layoutWall(sizes.slice(0, count), "desk"));
    const count = fullWallCount(sizes, 19);
    expect(count).toBeGreaterThanOrEqual(19);
    for (let other = 19; other <= sizes.length; other++) expect(emptyWith(count)).toBeLessThanOrEqual(emptyWith(other));
    expect(fullWallCount(sizesOf("32"), 5)).toBe(2);
    expect(fullWallCount([], 5)).toBe(0);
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
  const stripFor = (names: string[], screen: Screen) => {
    const layout = layoutWall(names.map(() => 1), screen);
    return captionStrip(names.map((name) => ({ name, size: 1, note: null })), screen, layout, 2);
  };
  const names = (name: string) => Array.from({ length: 24 }, () => name);

  test("get a second line before a name loses its last word", () => {
    expect(stripFor(names("Pong"), "desk").lines).toBe(1);
    expect(stripFor(names("Team Fortress Classic 2"), "desk").lines).toBe(2);
    expect(stripFor(names("The Lord of the Rings: The Battle for Middle-earth II"), "desk").lines).toBe(3);
  });

  test("take the room they need on a phone", () => {
    expect(stripFor(names("Pong"), "phone")).toEqual({ height: 0, lines: 6 });
  });
});
