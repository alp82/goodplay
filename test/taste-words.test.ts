import { describe, expect, test } from "vitest";
import type { GameCard } from "../core/catalog/search.ts";
import type { SmallGame, Why } from "../app/taste/answers.server.ts";
import { dealAnew, dealBest, EMPTY_TABLE, isSame, settle, type Table, tableOf } from "../app/taste/table.ts";
import { butText, moreLovedText, tasteName, whyText } from "../app/taste/words.ts";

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

  test("deals nothing that lies elsewhere on the page", () => {
    expect(lies(settle(table, known(2), 3, known(4)))).toEqual([1, 5, 3]);
    expect(lies(dealAnew(table, known(), known(5)))).toEqual([4, 6, null]);
  });

  test("knows when nothing has to be drawn again", () => {
    expect(isSame(table, settle(table, known(), 3))).toBe(true);
    expect(isSame(table, settle(table, known(1), 3))).toBe(false);
    expect(isSame(EMPTY_TABLE, tableOf([], 0))).toBe(true);
  });
});

describe("the row of games for somebody", () => {
  const cards = (...ids: number[]) => ids.map((id) => ({ id }) as GameCard);
  const lies = ({ places }: Table) => places.map((card) => card?.id ?? null);
  const none = new Set<number>();
  const now = { known: none, seats: 3, elsewhere: none, held: none };
  const row = dealBest(EMPTY_TABLE, cards(1, 2, 3, 4, 5, 6, 7), now);

  test("begins with the best ones", () => {
    expect(lies(row)).toEqual([1, 2, 3]);
  });

  test("lets those that still fit keep their places, and the best new ones take the others", () => {
    expect(lies(dealBest(row, cards(8, 3, 9, 1, 10), now))).toEqual([1, 8, 3]);
  });

  test("changes nothing under a hand", () => {
    expect(lies(dealBest(row, cards(8, 9, 10, 11, 12), { ...now, held: new Set([2]) }))).toEqual([8, 2, 9]);
  });

  test("has the next one at once when a game was answered, also a few times before the new ones are known", () => {
    const quick = [1, 4, 2].reduce((before, _, at, all) => settle(before, new Set(all.slice(0, at + 1)), 3), row);
    expect(lies(quick)).toEqual([5, 6, 3]);
    expect(lies(dealBest(quick, cards(1, 2, 4, 8, 6, 9), { ...now, known: new Set([1, 4, 2]) }))).toEqual([8, 6, 9]);
  });

  test("keeps the game that came back when an answer was taken back, whatever fits best by now", () => {
    const back = settle(settle(row, new Set([2]), 3), none, 3);
    expect(lies(back)).toEqual([1, 2, 3]);
    expect(lies(dealBest(back, cards(8, 9, 10, 11, 12), now))).toEqual([8, 2, 9]);
    // With the next answer it is a game like the others again.
    expect(lies(dealBest(settle(back, new Set([1]), 3), cards(8, 9, 10, 11, 12), { ...now, known: new Set([1]) }))).toEqual([8, 9, 10]);
  });

  test("shows no game that lies on the table", () => {
    expect(lies(dealBest(EMPTY_TABLE, cards(1, 2, 3, 4), { ...now, elsewhere: new Set([1, 3]) }))).toEqual([2, 4, null]);
  });
});
