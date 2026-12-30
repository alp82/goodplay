import { expect, test } from "vitest";
import { hasChapter, traitsOf } from "../app/feel/atlas.server.ts";
import { isSpoiler } from "../app/word-planet/spoilers.ts";
import { ROUND_OF_WORDS } from "../app/word-planet/words.ts";
import { Fingerprints } from "../core/feel/fingerprints.ts";
import { checkDefinition } from "../core/fingerprint/definition.ts";
import { REAL_LIST } from "./support/real-list.ts";

const list = checkDefinition(REAL_LIST).list!;

test("no words that give the story away reach either the short description or Atlas", async () => {
  const hidden = ROUND_OF_WORDS.filter(({ address }) => isSpoiler(address));
  expect(hidden.length).toBeGreaterThan(10);
  expect(hidden.filter(({ address }) => hasChapter(address))).toEqual([]);
  const prints = new Fingerprints(list, [
    { gameId: 1, traits: { "story.ending": ["shock"], "story.motifs": ["betrayal"], "story.twists": 10, "feel.calm": 2.5 }, unknown: [] },
  ]);
  expect(await traitsOf(prints, 0)).toEqual([]);
});

test("one choice is enough for Tonight and doesn't need a score", async () => {
  const prints = new Fingerprints(list, [{ gameId: 1, traits: { "shape.sitting": ["m5_15"] }, unknown: [] }]);
  expect(await traitsOf(prints, 0)).toMatchObject([{ area: "good", text: "5–15 min", graded: false, strong: true }]);
});

test("the detail counts known answers only, with half steps and ties, and follows a new table", async () => {
  const prints = new Fingerprints(list, [
    { gameId: 1, traits: { "feel.calm": 5.5 }, unknown: [] },
    { gameId: 2, traits: { "feel.calm": 6 }, unknown: [] },
    { gameId: 3, traits: { "feel.calm": 5.5 }, unknown: [] },
    { gameId: 4, traits: { "feel.calm": 5 }, unknown: [] },
    { gameId: 5, traits: {}, unknown: ["feel.calm"] },
    { gameId: 6, traits: {}, unknown: [] },
  ]);
  const [light, strong] = await Promise.all([traitsOf(prints, 0), traitsOf(prints, 1)]);
  expect(light).toMatchObject([{ key: "feel.calm", strong: false, count: 3, known: 5 }]);
  expect(strong).toMatchObject([{ key: "feel.calm", strong: true, count: 1, known: 5 }]);
  const next = new Fingerprints(list, [{ gameId: 3, traits: {}, unknown: [] }], prints);
  expect(await traitsOf(next, 0)).toMatchObject([{ count: 2, known: 5 }]);
});
