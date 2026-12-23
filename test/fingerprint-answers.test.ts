import { describe, expect, test } from "vitest";
import { checkAnswer, readEntries } from "../core/fingerprint/answer.ts";
import { checkDefinition, describeList } from "../core/fingerprint/definition.ts";
import { asHandedIn, MADE_UP_DEFINITION, madeUpJudgement, madeUpList } from "../made-up/fingerprints.ts";

const list = madeUpList();
const answer = (more: Record<string, unknown> = {}) => ({ game: 1, version: list.version, knows: "well", ...more });
const problemsOf = (more: Record<string, unknown>) => checkAnswer(answer(more), list).problems;

describe("a list of traits", () => {
  const changed = (change: (definition: any) => void) => {
    const definition = structuredClone(MADE_UP_DEFINITION) as any;
    change(definition);
    return checkDefinition(definition);
  };

  test("keeps the order and gives every trait its address", () => {
    expect([...list.traits.keys()].slice(0, 4)).toEqual(["creatures.birds", "creatures.bees", "creatures.talking", "weather.storm"]);
    expect(list.traits.get("weather.seasons")!.choices.map((choice) => choice.key)).toEqual(["spring", "summer", "autumn", "winter"]);
  });

  test.each<[string, (definition: any) => void, string]>([
    ["no version", (d) => delete d.version, `The list: "version" must be a text.`],
    ["no groups", (d) => (d.groups = []), `The list: "groups" must be a list of objects with at least one in it.`],
    ["a group twice", (d) => (d.groups[1].key = "creatures"), `Group 2: the key "creatures" is used twice.`],
    ["a trait twice", (d) => (d.groups[0].traits[1].key = "birds"), `creatures, trait 2: the key "birds" is used twice.`],
    ["a key with a dot", (d) => (d.groups[0].traits[0].key = "a.b"), `creatures, trait 1: "key" must be lower case letters, digits and _, and begin with a letter. It is "a.b".`],
    ["an unknown kind", (d) => (d.groups[0].traits[0].kind = "number"), `creatures.birds: "kind" must be score, flag or choices. It is "number".`],
    ["a flag in the vector", (d) => (d.groups[0].traits[2].part = "vector"), `creatures.talking: the vector holds only scores, so this belongs to the attributes.`],
    ["a rubric that isn't there", (d) => (d.groups[0].traits[0].rubric = "depth"), `creatures.birds: there is no rubric "depth".`],
    ["no choices", (d) => delete d.groups[1].traits[2].choices, `weather.seasons: "choices" must be a list of objects with at least one in it.`],
    ["no meaning", (d) => (d.groups[0].traits[0].means = " "), `creatures.birds: "means" must be a text.`],
    ["a score above the scale", (d) => (d.rubrics.presence["11"] = "More"), `Rubric "presence": "11" is not a score from 0 to 10.`],
  ])("is refused with %s", (_, change, problem) => {
    const { list: checked, problems } = changed(change);
    expect(checked).toBeNull();
    expect(problems).toContain(problem);
  });

  test("may hold more than the format knows, and says so", () => {
    const { list: checked, notes } = changed((definition) => (definition.groups[0].traits[0].wieght = 2));
    expect(checked).not.toBeNull();
    expect(notes).toEqual([`creatures.birds: "wieght" is not part of the format. It is kept but has no effect.`]);
  });

  test("shows writers every trait, and an example that would be accepted", () => {
    const text = describeList(list);
    for (const address of list.traits.keys()) expect(text).toContain(address);
    const example = JSON.parse(text.split("\n").find((line) => line.startsWith("{"))!) as Record<string, unknown>;
    expect(checkAnswer(example, list).problems).toEqual([]);
  });
});

describe("an answer", () => {
  test("comes out by address, without zeros and with whole groups spelled out", () => {
    const { judgement } = checkAnswer(
      answer({
        scores: { creatures: { bees: 3, birds: 0 } }, flags: { creatures: { talking: false } },
        choices: { weather: { seasons: ["winter", "spring", "winter"] } }, unknown: ["house.*", "weather.storm"],
      }), list);
    expect(judgement).toEqual({
      knows: "well", traits: { "creatures.bees": 3, "weather.seasons": ["spring", "winter"] },
      unknown: ["weather.storm", "house.doors", "house.lamps", "house.cellar", "house.rent"],
    });
  });

  test("can leave open what else there is, in a group or among the choices", () => {
    const { judgement } = checkAnswer(
      answer({ scores: { creatures: { birds: 4 } }, choices: { weather: { seasons: ["winter"] } }, unknown: ["creatures.*", "weather.seasons"] }), list);
    expect(judgement).toMatchObject({
      traits: { "creatures.birds": 4, "weather.seasons": ["winter"] }, unknown: ["creatures.bees", "creatures.talking", "weather.seasons"],
    });
  });

  test("needs nothing else when the writer barely knows the game", () => {
    expect(checkAnswer(answer({ knows: "barely" }), list).judgement).toEqual({ knows: "barely", traits: {}, unknown: [] });
  });

  test.each<[string, Record<string, unknown>, string]>([
    ["an extra key", { mood: 1 }, `"mood" doesn't belong in an answer.`],
    ["an unknown trait", { scores: { creatures: { cats: 4 } } }, `scores: there is no trait "creatures.cats".`],
    ["an unknown group", { scores: { zoo: { a: 1 } } }, `scores: there is no group "zoo".`],
    ["a name every object has", { scores: { constructor: { name: 1 } } }, `scores: there is no group "constructor".`],
    ["a score above ten", { scores: { creatures: { birds: 11 } } }, "creatures.birds must be a whole number from 0 to 10. It is 11."],
    ["half a point", { scores: { creatures: { birds: 7.5 } } }, "creatures.birds must be a whole number from 0 to 10. It is 7.5."],
    ["a number as text", { scores: { creatures: { birds: "7" } } }, `creatures.birds must be a whole number from 0 to 10. It is "7".`],
    ["null", { scores: { creatures: { birds: null } } }, "creatures.birds must be a whole number from 0 to 10. It is null."],
    ["a flag among the scores", { scores: { house: { cellar: 1 } } }, `house.cellar is a flag, so it belongs in "flags", not in "scores".`],
    ["one choice without a list", { choices: { weather: { seasons: "spring" } } }, `weather.seasons must be a list of choices. It is "spring".`],
    ["a choice that is no word", { choices: { weather: { seasons: ["spring", 3, null] } } }, "weather.seasons has no choice 3, null."],
    ["an unknown address in unknown", { unknown: ["sound.*"] }, `unknown: there is no trait or group "sound.*".`],
    ["a value that is unknown too", { scores: { creatures: { birds: 0 } }, unknown: ["creatures.birds"] }, `creatures.birds has a value and is also in "unknown". Keep one of the two.`],
    ["another word for knows", { knows: "very" }, `"knows" must be well, partly or barely. It is "very".`],
  ])("is refused for %s", (_, more, problem) => {
    expect(problemsOf(more)).toEqual([problem]);
  });

  const seasons = (...words: unknown[]) => ({ choices: { weather: { seasons: words } } });

  test("is kept without the choices that the list doesn't have", () => {
    expect(checkAnswer(answer({ ...seasons("fall", "spring", "monsoon", "fall"), unknown: ["house.rent"] }), list)).toEqual({
      judgement: { knows: "well", traits: { "weather.seasons": ["spring"] }, unknown: ["house.rent"] }, problems: [], leftOut: { "weather.seasons": ["fall", "monsoon"] },
    });
  });

  test("says nothing about a trait when all its choices were invented", () => {
    expect(checkAnswer(answer(seasons("fall")), list).judgement).toEqual({ knows: "well", traits: {}, unknown: ["weather.seasons"] });
    expect(checkAnswer(answer({ ...seasons("fall"), unknown: ["weather.seasons"] }), list).judgement!.unknown).toEqual(["weather.seasons"]);
    expect(checkAnswer(answer(seasons()), list).judgement!.unknown).toEqual([]);
  });

  test("is refused with more than five invented choices", () => {
    expect(problemsOf(seasons("a", "b", "c", "d", "e", "winter"))).toEqual([]);
    expect(problemsOf(seasons("a", "b", "c", "d", "e", "f"))).toEqual([
      "6 choices are not in the list. At most 5 are left out, and with more the answer is refused.", `weather.seasons has no choice "a", "b", "c", "d", "e", "f".`,
    ]);
  });

  test("names invented choices too when something else is wrong", () => {
    expect(problemsOf({ ...seasons("fall"), knows: "very" })).toEqual([`"knows" must be well, partly or barely. It is "very".`, `weather.seasons has no choice "fall".`]);
  });

  test("is told about all mistakes at once", () => {
    expect(problemsOf({ knows: 1, scores: { creatures: { birds: 11, cats: 1 } }, unknown: "none" })).toHaveLength(4);
  });

  test("made up for any game is a valid one", () => {
    for (let game = 1; game <= 300; game += 1) {
      const judgement = madeUpJudgement(list, game, "anna");
      expect(checkAnswer(asHandedIn(game, list, judgement), list)).toEqual({ judgement, problems: [], leftOut: {} });
    }
  });
});

describe("a file", () => {
  test("can hold one answer, a list of them, or one per line", () => {
    const one = JSON.stringify(answer());
    expect(readEntries(JSON.stringify(answer(), null, 2))).toEqual([{ value: answer(), place: "The answer", problems: [] }]);
    expect(readEntries(`[${one}, ${one}]`).map((entry) => entry.place)).toEqual(["Entry 1", "Entry 2"]);
    expect(readEntries(`${one}\n\n${one}\n`).map((entry) => entry.place)).toEqual(["Line 1", "Line 3"]);
  });

  test("can hold several answers one after the other, as models write them", () => {
    const spread = JSON.stringify(answer({ scores: { creatures: { birds: 3 } } }), null, 2);
    const entries = readEntries(`\`\`\`json\n${spread}\n\n${spread}\n\`\`\``);
    expect(entries.map(({ place, problems }) => ({ place, problems }))).toEqual([
      { place: "The part from line 2", problems: [] }, { place: "The part from line 13", problems: [] },
    ]);
    expect(entries[1]!.value).toEqual(answer({ scores: { creatures: { birds: 3 } } }));
  });

  test("with something broken between good answers names it and keeps the good ones", () => {
    const one = JSON.stringify(answer());
    const spread = JSON.stringify(answer(), null, 2);
    // A list with a comma too many, a remark that costs nothing, and an answer that breaks off.
    expect(readEntries(`[\n${one},\n{"game": 2,,},\n${one}\n]`).map((entry) => entry.problems.length)).toEqual([0, 1, 0]);
    expect(readEntries(`Here you go:\n${spread}\n`).map((entry) => entry.problems.length)).toEqual([0]);
    expect(readEntries(`${spread}\n${spread.slice(0, -10)}`).map((entry) => entry.problems.length)).toEqual([0, 1]);
  });

  test("with a broken line keeps the other lines", () => {
    const entries = readEntries(`${JSON.stringify(answer())}\n{"game": 2,`);
    expect(entries.map((entry) => entry.problems.length)).toEqual([0, 1]);
    expect(entries[1]!.problems[0]).toMatch(/^This is not valid JSON: /);
  });

  test.each(["", "not JSON", `{"game": 1,`, "\u0000\u0001{{{"])("that is rubbish is refused as a whole: %j", (text) => {
    const [entry, ...others] = readEntries(text);
    expect(others).toEqual([]);
    expect(entry!.problems[0]).toMatch(/^This is not valid JSON: /);
    expect(entry!.problems[0]).not.toContain("\u0000");
  });

  test("that opens a group twice is caught, because half of it would be lost", () => {
    const twice = `{"game": 1, "scores": {"creatures": {"birds": 1}, "house": {"doors": 1}, "creatures": {"bees": 2}}}`;
    const message = `"scores.creatures" is written twice, and only one of them would count.`;
    expect(readEntries(twice)[0]!.problems).toEqual([message]);
    expect(readEntries(`[{"game": 2, "a": ["game", "game"], "b": {"game": "\\"{"}}, ${twice}]`).map((entry) => entry.problems)).toEqual([[], [message]]);
  });
});
