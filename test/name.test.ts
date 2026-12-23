import { expect, test } from "vitest";
import { misspelledIn } from "../verify/guards/name.ts";

test("the guard finds the site's name with a small p or as two words, and leaves technical names alone", () => {
  // Put together here, or the guard would find this file.
  const [small, apart] = [`Good${"play"}`, `Good ${"Play"}`];
  expect(misspelledIn(`GoodPlay\n${small}'s score\n<b>${small}</b>\nWelcome to ${apart}`)).toEqual([2, 3, 4]);
  expect(misspelledIn("GoodPlay, GOODPLAY_URL, goodplay_demo, goodplay.taste, __Host-goodplay, good play")).toEqual([]);
});
