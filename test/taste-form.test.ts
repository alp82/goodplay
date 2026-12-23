import { describe, expect, test } from "vitest";
import { EMPTY_FORM, FORM_VERSION, joinForms, lean, MOST_GAMES, readForm, say, type TasteForm } from "../core/taste/verdicts.ts";

const form = (games: unknown[], traits: unknown = {}) => readForm({ goodplay: "taste", version: FORM_VERSION, games, traits });
const said = ({ games }: TasteForm) => games.map(({ id, verdict }) => [id, verdict]);

describe("a form from outside", () => {
  test("comes back as it was kept", () => {
    const kept = lean(say(say(EMPTY_FORM, { id: 7, name: "Skerry Light" }, "loved", 1000), { id: 9, name: "Tidelock" }, "want", 2000), "feel.fear", "against");
    expect(readForm(JSON.parse(JSON.stringify(kept)))).toEqual(kept);
  });

  test("is refused as a whole when it is something else, or from a later Goodplay", () => {
    for (const other of [null, undefined, 7, "taste", [], {}, { goodplay: "taste" }, { goodplay: "taste", version: FORM_VERSION + 1, games: [] }, { version: FORM_VERSION, games: [] }]) {
      expect(readForm(other)).toBeNull();
    }
  });

  test("loses only the entries that make no sense", () => {
    const read = form([
      { id: 1, verdict: "loved", at: 5 }, { id: "2", verdict: "loved", at: 5 }, { id: -3, verdict: "loved" }, { id: 4, verdict: "great" }, null, 7, { id: 5, verdict: "no", at: "yesterday" },
    ], { "feel.fear": "against", "feel.calm": "maybe", "Drop Table": "for", constructor: "for" });
    expect(said(read!)).toEqual([[1, "loved"], [5, "no"]]);
    expect(read!.traits).toEqual({ "feel.fear": "against" });
  });

  test("keeps no more than a page can send along, and the newest of those", () => {
    const read = form(Array.from({ length: MOST_GAMES + 5 }, (_, index) => ({ id: index + 1, verdict: "fine", at: index + 1 })))!;
    expect(read.games).toHaveLength(MOST_GAMES);
    expect(read.games.at(-1)!.id).toBe(MOST_GAMES + 5);
  });

  test("has one word about a game, the newest", () => {
    expect(said(form([{ id: 1, verdict: "loved", at: 9 }, { id: 2, verdict: "fine", at: 3 }, { id: 1, verdict: "no", at: 4 }])!)).toEqual([[1, "loved"], [2, "fine"]]);
  });

  test("carries nothing else along, whatever stood in it", () => {
    const read = form([{ id: 1, verdict: "loved", at: 5, email: "somebody@example.com" }]);
    expect(JSON.stringify(read)).not.toContain("example.com");
  });
});

describe("saying something", () => {
  const start = say(say(EMPTY_FORM, { id: 1, name: "One" }, "loved", 1), { id: 2, name: "Two" }, "fine", 2);

  test("another word about a game takes the place of the first and stands at the end", () => {
    expect(said(say(start, { id: 1, name: "One" }, "no", 3))).toEqual([[2, "fine"], [1, "no"]]);
  });

  test("nothing said about it takes it out", () => {
    expect(said(say(start, { id: 1, name: "One" }, null, 3))).toEqual([[2, "fine"]]);
  });

  test("a trait can be corrected, and given back to what the games say", () => {
    const corrected = lean(start, "feel.fear", "against");
    expect(corrected.traits).toEqual({ "feel.fear": "against" });
    expect(lean(corrected, "feel.fear", null)).toEqual(start);
  });

  test("the form before stays as it was, so that a step can be taken back", () => {
    const before = structuredClone(start);
    say(start, { id: 1, name: "One" }, "no", 3);
    lean(start, "feel.fear", "for");
    expect(start).toEqual(before);
  });
});

describe("a file that is opened where something was said already", () => {
  const here: TasteForm = { ...EMPTY_FORM, games: [{ id: 1, verdict: "loved", at: 10 }, { id: 2, verdict: "fine", at: 20 }], traits: { "feel.fear": "for" } };
  const file: TasteForm = { ...EMPTY_FORM, games: [{ id: 1, verdict: "no", at: 5 }, { id: 2, verdict: "loved", at: 30 }, { id: 3, verdict: "want", at: 15 }], traits: { "feel.calm": "for", "feel.fear": "against" } };

  test("adds its games, and of two words about one game the newer counts", () => {
    expect(said(joinForms(here, file))).toEqual([[1, "loved"], [3, "want"], [2, "loved"]]);
  });

  test("brings its corrected traits along", () => {
    expect(joinForms(here, file).traits).toEqual({ "feel.calm": "for", "feel.fear": "against" });
  });

  test("changes nothing when it holds the same", () => {
    expect(joinForms(here, here)).toEqual(here);
  });
});
