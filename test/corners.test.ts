import { expect, test } from "vitest";
import { BY_KEY, cornerOf, orderIn, saidIn, wordsIn } from "../app/corners/order.ts";
import { SAYS, shortOf } from "../app/taste/words.ts";
import { isOn } from "../app/planet/corners.ts";

test("each word has a key, a sign and a corner of its own", () => {
  expect(BY_KEY).toEqual(["loved", "fine", "no", "want", "playing", "finished", "stopped", "played"]);
  expect(new Set(BY_KEY.map((word) => SAYS[word].icon)).size).toBe(BY_KEY.length);
  expect(BY_KEY.filter((word) => cornerOf(word) === "right")).toEqual(["loved", "fine", "no"]);
  expect(BY_KEY.map(shortOf).every((text) => text.length <= 10)).toBe(true);
});

test("what was said lies at the corner, and the others keep their order", () => {
  expect(orderIn("left", {})).toEqual(["want", "playing", "finished", "stopped"]);
  expect(orderIn("left", { state: "stopped" })).toEqual(["stopped", "want", "playing", "finished"]);
  expect(orderIn("right", { opinion: "no" })).toEqual(["no", "loved", "fine"]);
  expect([saidIn("left", { state: "played", opinion: "fine" }), saidIn("right", { state: "played", opinion: "fine" }), saidIn("right", { state: "played" })]).toEqual(["played", "fine", undefined]);
});

test("only a game that was once called played has a sign for that, so that it can be taken back", () => {
  expect(wordsIn("left", false)).not.toContain("played");
  expect(orderIn("left", { state: "played" })).toEqual(["played", "want", "playing", "finished", "stopped"]);
  expect(orderIn("left", {}, true), "It stays while they are here").toEqual(["want", "playing", "finished", "stopped", "played"]);
});

test("a hand is on a cover of the planet as it is drawn, also where that is turned", () => {
  const cover = { x: 100, y: 100, w: 90, turn: 0, facing: 1 };
  expect([isOn(cover, { x: 140, y: 155 }), isOn(cover, { x: 150, y: 100 }), isOn(cover, { x: 100, y: 165 })]).toEqual([true, false, false]);
  const lying = { ...cover, turn: Math.PI / 2 };
  expect([isOn(lying, { x: 155, y: 100 }), isOn(lying, { x: 100, y: 155 })]).toEqual([true, false]);
  expect(isOn({ ...cover, facing: 0 }, { x: 100, y: 100 }), "It lies behind the edge").toBe(false);
  expect(isOn({ ...cover, w: 30 }, { x: 100, y: 100 }), "Nobody can aim at so small a one").toBe(false);
});
