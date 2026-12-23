import { expect, test } from "vitest";
import { BRICK_SCREENS, rowsOf } from "../app/wall/bricks.ts";

const words = (...texts: string[]) => texts.map((text) => ({ text }));

test("the most telling word is the first brick, and no word is laid twice", () => {
  const all = words("open world", "hard choices", "castles and swords", "a hero with a personality", "wit", "horses");
  for (const screen of BRICK_SCREENS) {
    const laid = rowsOf(all, screen).flat();
    expect(laid[0]).toBe(all[0]);
    expect(new Set(laid).size).toBe(laid.length);
  }
});

test("a phone has three rows and a computer two, and the first row has at most two bricks", () => {
  const all = words("wit", "calm", "cats", "snow", "food", "chess", "speed", "maps", "love", "war");
  expect(rowsOf(all, "wide")).toHaveLength(2);
  expect(rowsOf(all, "narrow")).toHaveLength(3);
  for (const screen of BRICK_SCREENS) expect(rowsOf(all, screen)[0]!.length).toBeLessThanOrEqual(2);
});

test("a long word lets a shorter one that comes later stand beside it", () => {
  const [long, longer, short] = words("castles and swords", "a hero with a personality", "wit") as [{ text: string }, { text: string }, { text: string }];
  expect(rowsOf([long, longer, short], "wide")[0]).toEqual([long, short]);
});

test("without words there are no bricks", () => {
  expect(rowsOf([], "wide")).toEqual([]);
});
