import { expect, test } from "vitest";
import { Having } from "../core/word-planet/having.ts";
import { HAS } from "../core/word-planet/strength.ts";

/** Seventy games, so that they need more than two numbers of 32 bits, and three words. */
const ids = Uint32Array.from({ length: 70 }, (_, row) => 1000 + row);
const every = (step: number) => Uint8Array.from(ids, (_, row) => (row % step === 0 ? HAS : HAS - 1));
const having = new Having(ids, 3);
for (const [word, step] of [2, 3, 71].entries()) having.learn(word, every(step));
const ofStep = (step: number) => [...ids].filter((_, row) => row % step === 0);

test("games have all of the words, and all games have none", () => {
  expect(having.idsOf(having.all([]))).toEqual([...ids]);
  expect(having.idsOf(having.all([0]))).toEqual(ofStep(2));
  expect(having.idsOf(having.all([0, 1]))).toEqual(ofStep(6));
  expect(having.idsOf(having.all([0, 1, 2]))).toEqual([1000]);
});

test("each word says how many games it would leave, among some of them as well", () => {
  expect(having.counts(having.all([]))).toEqual([35, 24, 1]);
  expect(having.counts(having.all([1]))).toEqual([12, 24, 1]);
  // One of them has no words at all.
  const some = having.among(having.all([1]), [1000, 1003, 1006, 1069, 5]);
  expect(having.idsOf(some)).toEqual([1000, 1003, 1006, 1069]);
  expect(having.counts(some)).toEqual([2, 4, 1]);
});
