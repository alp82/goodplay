import { expect, test } from "vitest";
import { ownLists, pageOfList, wantedIn } from "../app/taste/own-lists.ts";
import { EMPTY_FORM, type Opinion, type PlayState, say, sayState, type TasteForm } from "../core/taste/verdicts.ts";

/** One press after the other, as somebody says them. */
const after = (...said: [id: number, word: PlayState | Opinion][]): TasteForm =>
  said.reduce((form, [id, word], at) => (word === "loved" || word === "fine" || word === "no" ? say(form, { id, name: "" }, word, at + 1) : sayState(form, { id, name: "" }, word, at + 1)), EMPTY_FORM);
const filled = (form: TasteForm) => Object.fromEntries(Object.entries(ownLists(form)).filter(([, ids]) => ids.length > 0));

test("a game with only a state has its list, the newest first, and what they play stands on top", () => {
  const form = after([1, "stopped"], [2, "finished"], [3, "played"], [4, "playing"], [5, "finished"]);
  expect(filled(form)).toEqual({ playing: [4], finished: [5, 2], played: [3], stopped: [1] });
  expect(Object.keys(ownLists(form))[0]).toBe("playing");
});

test("a game that they play stands by its opinion as well, and one that they are done with only there", () => {
  const form = after([1, "loved"], [1, "playing"], [2, "finished"], [2, "loved"], [3, "stopped"], [3, "no"], [4, "playing"], [4, "fine"]);
  expect(filled(form)).toEqual({ playing: [4, 1], loved: [2, 1], fine: [4], no: [3] });
});

test("what they want to play has a list of its own, and once more doesn't take it out of the others", () => {
  const form = after([1, "want"], [2, "loved"], [2, "want"], [3, "want"], [3, "playing"]);
  expect(wantedIn(form)).toEqual([2, 1]);
  expect(filled(form)).toEqual({ playing: [3], loved: [2] });
});

test("every unseen game comes next even if part or all of a page left", () => {
  const games = Array.from({ length: 106 }, (_, i) => i + 1);
  const first = pageOfList(games, [], 24);
  const next = pageOfList(games.slice(3), [first.current], 24);
  expect(next.current).toEqual(games.slice(24, 48));
  expect(next.pages).toBe(5);
  expect(next.previous).toEqual([games.slice(3, 24)]);
  const left = games.filter((id) => id > 3 && (id <= 24 || id > 48));
  const third = pageOfList(left, [...next.previous, next.current], 24);
  expect(third.current).toEqual(games.slice(48, 72));
  expect(third.previous).toEqual(next.previous);
  expect(pageOfList(left, third.previous.slice(0, -1), 24).current).toEqual(left.slice(0, 24));
});
