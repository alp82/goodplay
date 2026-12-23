import { describe, expect, test } from "vitest";
import type { GameCard } from "../core/catalog/search.ts";
import type { Portrait, SmallGame, Why } from "../app/taste/answers.server.ts";
import { dealAnew, EMPTY_TABLE, isSame, settle, type Table, tableOf } from "../app/taste/table.ts";
import { butText, moreLovedText, tasteName, togetherText, whyText } from "../app/taste/words.ts";

const game = (name: string): SmallGame => ({ id: name.length, name, slug: name.toLowerCase(), coverImageId: null });
const why = (more: Partial<Why>): Why => ({ like: [], shared: [], but: [], ...more });

describe("why a game fits", () => {
  const all = why({ like: [game("Celeste"), game("Hades"), game("Braid")], shared: ["runs", "triumph"] });

  test("begins with a capital letter and names two games at most", () => {
    expect(whyText(all)).toBe("Runs, triumph, like Celeste and Hades");
  });

  test("is shorter below a small cover", () => {
    expect(whyText({ ...all, but: [{ word: "grind", like: null }] }, true)).toBe("Runs, like Celeste");
  });

  test("ends with what may not please", () => {
    expect(whyText({ ...all, but: [{ word: "grind", like: null }] })).toBe("Runs, triumph, like Celeste and Hades. But grind");
    expect(whyText(why({ but: [{ word: "grind", like: "Rust" }] }))).toBe("But grind");
  });

  test("says nothing when there is nothing to say", () => {
    expect(whyText(why({}))).toBe("");
  });
});

describe("what may not please", () => {
  test("names the game that says so, once for all its words", () => {
    expect(butText([{ word: "grind", like: null }])).toBe("grind");
    expect(butText([{ word: "triumph", like: "Elden Ring" }, { word: "swordplay", like: "Elden Ring" }])).toBe("triumph and swordplay, as in Elden Ring");
  });

  test("puts the words with a game last, so that nobody takes the others for its", () => {
    expect(butText([{ word: "horses", like: "Elden Ring" }, { word: "grind", like: null }])).toBe("grind and horses, as in Elden Ring");
  });

  test("keeps the words of two games apart", () => {
    expect(butText([{ word: "guns", like: "Rust" }, { word: "horses", like: "Elden Ring" }])).toBe("guns, as in Rust; and horses, as in Elden Ring");
  });
});

describe("a taste in words", () => {
  const portrait = (...kinds: string[][]): Portrait => ({
    kinds: kinds.map((texts) => ({ words: texts.map((text) => ({ key: text, text: text.replace("not ", ""), out: text.startsWith("not ") })), games: [], loved: 3 })), against: [], alone: [], loved: 5,
  });

  test("says two loves one after the other", () => {
    expect(togetherText(portrait(["coziness", "gathering", "farming"], ["fear", "loneliness", "a hunter after you"]))).toBe("coziness and gathering, but also fear and loneliness");
  });

  test("has more words for a single love", () => {
    expect(togetherText(portrait(["runs", "triumph", "jumping", "pressure"]))).toBe("runs, triumph, and jumping");
  });

  test("says nothing when the games have little in common", () => {
    expect(togetherText(portrait([]))).toBeNull();
  });

  test("leaves out a word that they took out", () => {
    expect(togetherText(portrait(["not fear", "sneaking", "loneliness"]))).toBe("sneaking and loneliness");
  });

  test("is named after the word that says the most", () => {
    expect(tasteName("a hero with a personality")).toBe("A hero with a personality");
    expect(tasteName("“one more go”")).toBe("One more go");
  });

  test("says how many loved games are still missing", () => {
    expect([1, 2, 3].map(moreLovedText)).toEqual(["One more game you loved", "Two more games you loved", "Three games you loved"]);
  });
});

describe("the table of covers at the start", () => {
  const cards = (...ids: number[]) => ids.map((id) => ({ id }) as GameCard);
  const lies = ({ places }: Table) => places.map((card) => card?.id ?? null);
  const table = tableOf(cards(1, 2, 3, 4, 5, 6), 3);
  const known = (...ids: number[]) => new Set(ids);

  test("puts the next game where one was taken, and leaves the others where they are", () => {
    expect(lies(settle(table, known(2), 3))).toEqual([1, 4, 3]);
    expect(lies(settle(settle(table, known(2), 3), known(2, 1), 3))).toEqual([5, 4, 3]);
  });

  test("keeps a seat free until the next game is there", () => {
    const empty = settle(tableOf(cards(1, 2), 3), known(1), 3);
    expect(lies(empty)).toEqual([null, 2, null]);
    expect(lies(settle({ ...empty, deck: cards(7, 8) }, known(1), 3))).toEqual([7, 2, 8]);
  });

  test("gives a game its seat back when the word about it is taken back", () => {
    const taken = settle(table, known(2), 3);
    const back = settle(taken, known(), 3);
    expect(lies(back)).toEqual([1, 2, 3]);
    // The one that lay there meanwhile is the next again.
    expect(back.deck.map(({ id }) => id)).toEqual([4, 5, 6]);
    expect(back.taken).toEqual([]);
  });

  test("never shows a game twice, or one that was said elsewhere", () => {
    expect(lies(settle({ ...table, deck: cards(3, 1, 9, 5) }, known(2, 9), 3))).toEqual([1, 5, 3]);
  });

  test("puts games back on the deck when the screen has fewer seats", () => {
    const small = settle(table, known(), 2);
    expect(lies(small)).toEqual([1, 2]);
    expect(small.deck.map(({ id }) => id)).toEqual([3, 4, 5, 6]);
    expect(lies(settle(small, known(), 3))).toEqual([1, 2, 3]);
  });

  test("deals new games, and those that lay there don't come back", () => {
    const next = dealAnew(table, known());
    expect(lies(next)).toEqual([4, 5, 6]);
    expect(next.passed).toEqual([1, 2, 3]);
  });

  test("knows when nothing has to be drawn again", () => {
    expect(isSame(table, settle(table, known(), 3))).toBe(true);
    expect(isSame(table, settle(table, known(1), 3))).toBe(false);
    expect(isSame(EMPTY_TABLE, tableOf([], 0))).toBe(true);
  });
});
