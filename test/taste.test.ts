import { describe, expect, test } from "vitest";
import { feelOf } from "../core/feel/memory.ts";
import { askNext } from "../core/taste/ask.ts";
import { levelOf, placeOf, reasonsFor } from "../core/taste/match.ts";
import { TasteSpace } from "../core/taste/space.ts";
import { againstOf, placesOf, strandsOf } from "../core/taste/strands.ts";
import type { Shelf, Taste } from "../core/taste/taste.ts";
import { strandOf, wallFor } from "../core/taste/wall.ts";
import { JUDGED } from "./support/feel.ts";
import { feelOfGames, type Kind, kindOf, makeFeel, makeShelf, OF_A_KIND, rowOf, rowsOf, tasteFor } from "./support/taste.ts";

const feel = await makeFeel();
const shelf = makeShelf(feel);
const taste = (...what: [said: Parameters<typeof tasteFor>[2], corrected?: Parameters<typeof tasteFor>[3]]) => tasteFor(feel, shelf, ...what);
const column = (address: string) => feel.prints.column.get(address)!;
const addresses = (columns: number[]) => columns.map((one) => feel.prints.aspects[one]!.address);
/** All games that nobody said anything about, the best fitting first. */
const ordered = ({ value, known }: Taste) => [...value.keys()].filter((row) => !known.some((one) => one.row === row)).toSorted((a, b) => value[b]! - value[a]!);
const kinds = (rows: number[]) => rows.map(kindOf);
const only = (kind: Kind, count: number) => Array(count).fill(kind);
const hung = (one: Taste, change?: Parameters<typeof wallFor>[2]) => wallFor(one, strandsOf(one), change);

describe("comparing a game with all others", () => {
  test.for([3, 14, 72])("says the same as comparing them one by one, with %i games", async (count) => {
    const some = await makeFeel(count);
    const [atOnce, oneByOne] = [new TasteSpace(some), new TasteSpace(some)];
    for (const row of new Set([0, count - 1])) {
      const all = atOnce.withAll(row);
      expect(all).toHaveLength(count);
      for (const [other, alike] of all.entries()) expect(alike).toBeCloseTo(oneByOne.between(row, other), 5);
      expect(all[row]).toBeCloseTo(1, 5);
    }
  });

  test("says the same of choices, and of what nobody could tell", async () => {
    const some = await feelOfGames(Object.entries(JUDGED).map(([id, { traits, unknown = [] }]) => ({ gameId: Number(id), traits, unknown })));
    const [atOnce, oneByOne] = [new TasteSpace(some), new TasteSpace(some)];
    for (let row = 0; row < some.prints.size; row += 1) {
      for (const [other, alike] of atOnce.withAll(row).entries()) expect(alike).toBeCloseTo(oneByOne.between(row, other), 5);
    }
  });

  test("ends as soon as nobody waits for it any more", async () => {
    const [space, visitor] = [new TasteSpace(feel), new AbortController()];
    const compared = space.compareAhead([...feel.prints.gameIds.keys()], visitor.signal);
    setImmediate(() => visitor.abort());
    await expect(compared).rejects.toThrow("aborted");
  });
});

describe("what somebody said", () => {
  test("puts games like the loved ones first, and those like the ones that weren't for them last", () => {
    const order = ordered(taste({ loved: rowsOf("farm", 0, 3), no: rowsOf("kart", 0, 3) }));
    expect(kinds(order.slice(0, OF_A_KIND - 3))).toEqual(only("farm", OF_A_KIND - 3));
    expect(kinds(order.slice(-(OF_A_KIND - 3)))).toEqual(only("kart", OF_A_KIND - 3));
  });

  test("keeps two loves apart instead of looking for what lies between them", () => {
    const order = ordered(taste({ loved: [...rowsOf("farm", 0, 4), ...rowsOf("horror", 0, 4)] }));
    const best = kinds(order.slice(0, 16));
    expect(new Set(best)).toEqual(new Set(["farm", "horror"]));
    expect(best.filter((kind) => kind === "farm")).toHaveLength(8);
  });

  test("one farm that wasn't for them doesn't spoil the others", () => {
    const { value } = taste({ loved: rowsOf("farm", 0, 4), no: [rowOf("farm", 4)] });
    for (const row of rowsOf("farm", 5, 7)) expect(value[row]).toBeGreaterThan(0);
  });

  test("counts from loved over wanted and fine down to not for them", () => {
    const [loved, want, fine, no] = (["loved", "want", "fine", "no"] as const).map((verdict) => taste({ [verdict]: [rowOf("farm", 0)] }).value[rowOf("farm", 1)]!);
    expect(loved).toBeGreaterThan(Math.max(want!, fine!));
    expect(Math.min(want!, fine!)).toBeGreaterThan(0);
    expect(no).toBeLessThan(0);
  });

  test("says more about games of the same time", () => {
    const old = makeShelf(feel, ({ years }) => [rowOf("farm", 0), rowOf("farm", 1), rowOf("farm", 5)].forEach((row) => (years[row] = 1995)));
    const fitOf = (by: Shelf) => tasteFor(feel, by, { loved: rowsOf("farm", 0, 2) }).fit.value;
    const other = rowOf("farm", 6);
    expect(fitOf(old)[rowOf("farm", 5)]).toBeCloseTo(fitOf(shelf)[rowOf("farm", 5)]!, 5);
    expect(fitOf(old)[other]).toBeLessThan(0.7 * fitOf(shelf)[other]!);
    expect(fitOf(old)[other]).toBeGreaterThan(0);
  });

  test("lets the score decide only between games that fit the same", () => {
    const [good, bad] = [rowOf("farm", 6), rowOf("farm", 9)];
    const scored = makeShelf(feel, ({ quality }) => {
      [quality[good], quality[bad]] = [1.5, -1.5];
      quality.fill(2, rowOf("kart", 0), rowOf("kart", OF_A_KIND - 1));
    });
    const { value } = tasteFor(feel, scored, { loved: rowsOf("farm", 0, 3) });
    expect(value[good]).toBeGreaterThan(value[bad]!);
    expect(value[bad]).toBeGreaterThan(value[rowOf("kart", 1)]!);
  });

  test("leaves a doubt about everything that is unlike it", () => {
    const { fit } = taste({ loved: rowsOf("farm", 0, 4) });
    expect(fit.doubt(rowOf("farm", 6))).toBeLessThan(0.5);
    expect(fit.doubt(rowOf("kart", 6))).toBeGreaterThan(0.95);
  });

  test("adds up to a game's value, one pull for each word", () => {
    const { fit } = taste({ loved: rowsOf("farm", 0, 3), no: rowsOf("crime", 0, 2) });
    const pulls = fit.pulls(rowOf("farm", 7));
    expect(pulls.reduce((sum, { by }) => sum + by, 0)).toBeCloseTo(fit.value[rowOf("farm", 7)]!, 4);
    expect(kindOf(pulls[0]!.row)).toBe("farm");
  });
});

describe("the kinds of games that somebody loves", () => {
  test("are found, the biggest first, each with words of its own", () => {
    const strands = strandsOf(taste({ loved: [...rowsOf("horror", 0, 3), ...rowsOf("farm", 0, 5)] }));
    expect(strands.map(({ rows }) => [...new Set(kinds(rows))])).toEqual([["farm"], ["horror"]]);
    const words = strands.map(({ traits }) => addresses(traits));
    expect(words[0]!.some((word) => ["make.farming", "feel.coziness", "feel.calm"].includes(word))).toBe(true);
    expect(words[1]).toContain("feel.fear");
    expect(words[0]!.filter((word) => words[1]!.includes(word))).toEqual([]);
  });

  test("leave out a loved game that goes with nothing", () => {
    const strands = strandsOf(taste({ loved: [...rowsOf("farm", 0, 4), rowOf("kart", 0)] }));
    expect(strands).toHaveLength(1);
    expect(strands[0]!.rows).not.toContain(rowOf("kart", 0));
  });

  test("don't say a word any more that was corrected", () => {
    const loved = rowsOf("horror", 0, 4);
    const words = (corrected: Parameters<typeof tasteFor>[3]) => strandsOf(taste({ loved }, corrected)).flatMap(({ traits }) => addresses(traits));
    expect(words({})).toContain("feel.fear");
    expect(words({ "feel.fear": "either" })).not.toContain("feel.fear");
    expect(words({ "feel.fear": "against" })).not.toContain("feel.fear");
    expect(words({ "feel.fear": "for" })).toContain("feel.fear");
  });
});

describe("a word that somebody took out", () => {
  test("stays with the games that it came from", () => {
    const one = taste({ loved: [...rowsOf("farm", 0, 5), ...rowsOf("horror", 0, 3)], no: rowsOf("kart", 0, 3) }, { "feel.fear": "either", "move.racing": "either", "make.farming": "either" });
    const places = placesOf(one, strandsOf(one), [...one.leanings.keys()]);
    expect(places.kinds.map(addresses)).toEqual([["make.farming"], ["feel.fear"]]);
    expect(addresses(places.against)).toEqual(["move.racing"]);
  });
});

describe("what puts somebody off", () => {
  const off = (one: Taste) => addresses(againstOf(one));

  test("is what the games that weren't for them have and the loved ones don't", () => {
    const found = off(taste({ loved: rowsOf("farm", 0, 4), no: rowsOf("kart", 0, 3) }));
    expect(found.length).toBeGreaterThan(0);
    expect(["move.racing", "feel.adrenaline", "together.against", "humor.amount"]).toEqual(expect.arrayContaining(found));
  });

  test("needs more than one game, and nothing that they also love", () => {
    expect(off(taste({ loved: rowsOf("farm", 0, 4), no: [rowOf("kart", 0)] }))).toEqual([]);
    expect(off(taste({ loved: [...rowsOf("farm", 0, 4), ...rowsOf("kart", 3, 4)], no: rowsOf("kart", 0, 3) }))).toEqual([]);
  });

  test("isn't said again once it was corrected", () => {
    const said = { loved: rowsOf("farm", 0, 4), no: rowsOf("kart", 0, 3) };
    const [first] = off(taste(said));
    expect(off(taste(said, { [first!]: "either" }))).not.toContain(first);
  });
});

describe("a corrected trait", () => {
  const loved = [...rowsOf("farm", 0, 3), ...rowsOf("horror", 0, 3)];
  const horror = rowOf("horror", 6);

  test("sinks the games that have it when it puts somebody off", () => {
    const [before, after] = [taste({ loved }), taste({ loved }, { "feel.fear": "against" })];
    expect(placeOf(after, horror)).toBeLessThan(placeOf(before, horror));
    expect(kinds(ordered(after).slice(0, 9))).toEqual(only("farm", 9));
  });

  test("lifts the games that have it when they go for it, also those unlike the loved ones", () => {
    const kart = rowOf("kart", 6);
    expect(taste({ loved }, { "move.racing": "for" }).value[kart]).toBeGreaterThan(taste({ loved }).value[kart]!);
  });

  test("makes no difference any more when they don't mind it", () => {
    const plain = taste({ loved: rowsOf("horror", 0, 3) }).fit.pulls(horror)[0]!.by;
    const without = taste({ loved: rowsOf("horror", 0, 3) }, { "feel.fear": "either" }).fit.pulls(horror)[0]!.by;
    expect(without).toBeLessThan(plain);
    expect(without).toBeGreaterThan(0);
  });
});

describe("the wall", () => {
  test("has none of the games that somebody talked about, and no remake of them", () => {
    const [known, remake] = [rowOf("farm", 0), rowOf("farm", 5)];
    const remade = makeShelf(feel, ({ editions }) => editions[remake]!.push(editions[known]![0]!));
    const said = { loved: rowsOf("farm", 0, 3), want: [rowOf("farm", 3)], no: [rowOf("kart", 0)] };
    const rows = wallFor(tasteFor(feel, remade, said), []).map(({ row }) => row);
    expect(rows).toHaveLength(feel.prints.size - 6);
    for (const row of [...Object.values(said).flat(), remake]) expect(rows).not.toContain(row);
  });

  test("gives a small love its share beside a big one", () => {
    const first = hung(taste({ loved: [...rowsOf("horror", 0, 8), ...rowsOf("farm", 0, 2)] })).slice(0, 6);
    expect(kinds(first.map(({ row }) => row))).toEqual(expect.arrayContaining(["horror", "farm"]));
  });

  test("tells the kind of each game, and can be kept to one of them", () => {
    const both = taste({ loved: [...rowsOf("farm", 0, 5), ...rowsOf("horror", 0, 3)] });
    const strands = strandsOf(both);
    for (const { row, strand } of wallFor(both, strands).slice(0, 5)) expect(kindOf(row)).toBe(["farm", "horror"][strand!]);
    const horror = wallFor(both, [strands[1]!], (row) => strandOf(both, strands, row) === 1).map(({ row }) => row);
    expect(kinds(horror)).toContain("horror");
    expect(kinds(horror)).not.toContain("farm");
  });

  test("hangs no more than two games of one series", () => {
    const series = makeShelf(feel, (all) => rowsOf("farm", 3, 9).forEach((row) => all.series[row]!.push("s7")));
    const one = tasteFor(feel, series, { loved: rowsOf("farm", 0, 3) });
    expect(kinds(hung(one).map(({ row }) => row)).filter((kind) => kind === "farm")).toHaveLength(2);
  });

  test("keeps to what is allowed", () => {
    const allowed = new Set([rowOf("farm", 7), rowOf("kart", 7)]);
    expect(hung(taste({ loved: rowsOf("farm", 0, 3) }), (row) => allowed.has(row)).map(({ row }) => row)).toEqual([...allowed]);
  });

  test("has a long shot early on: a good game unlike all that they named, with something of what they love", async () => {
    // A quiet case on a farm: a detective game to look at, with some of the calm that they love.
    const shot = rowOf("crime", 11);
    const shotsWith = async (traits: Record<string, number>, quality: number) => {
      const gameId = feel.prints.gameIds[shot]!;
      const other = await feelOf(await feel.prints.with([gameId], [[{ gameId, unknown: [], traits }]]));
      const one = tasteFor(other, makeShelf(feel, (all) => (all.quality[shot] = quality)), { loved: rowsOf("farm", 0, 6) });
      return hung(one).flatMap(({ row, longShot }, place) => (longShot ? [{ row, place }] : []));
    };
    const quiet = { "think.deduction": 9, "story.importance": 9, "feel.curiosity": 8, "feel.coziness": 7, "feel.calm": 7 };
    expect(await shotsWith(quiet, 2)).toEqual([{ row: shot, place: 6 }]);
    // Not when it is an average game, and not when it is a farm already.
    expect(await shotsWith(quiet, 0)).toEqual([]);
    expect(await shotsWith({ ...quiet, "make.farming": 9 }, 2)).toEqual([]);
  });
});

describe("how well a game fits", () => {
  const fan = taste({ loved: rowsOf("farm", 0, 6), no: rowsOf("kart", 0, 3) });

  test("isn't said before three games are loved", () => {
    expect(levelOf(taste({ loved: rowsOf("farm", 0, 2), fine: rowsOf("farm", 3, 4) }), rowOf("farm", 8))).toBeNull();
    expect(levelOf(taste({ loved: rowsOf("farm", 0, 3) }), rowOf("farm", 8))).not.toBeNull();
  });

  test("goes from made for them to probably not", () => {
    const order = ordered(fan);
    expect(levelOf(fan, order[0]!)).toBe("made");
    expect(kindOf(order.at(-1)!)).toBe("kart");
    expect(levelOf(fan, order.at(-1)!)).toBe("hardly");
  });

  test("nobody is told after a few games that something is made for them", () => {
    const few = taste({ loved: rowsOf("farm", 0, 3) });
    expect(levelOf(few, ordered(few)[0]!)).toBe("yours");
  });

  test("is hard to say for a game unlike all that they talked about", () => {
    const { fit } = fan;
    const strange = ordered(fan).find((row) => fit.doubt(row) > 0.97 && placeOf(fan, row) < 0.8)!;
    expect(levelOf(fan, strange)).toBe("unknown");
  });

  test("comes with the loved games that speak for it and what it shares with them", () => {
    const { like, shared, but } = reasonsFor(fan, againstOf(fan), rowOf("farm", 8));
    expect(like.length).toBeGreaterThan(0);
    expect(new Set(kinds(like))).toEqual(new Set(["farm"]));
    expect(shared.length).toBeGreaterThan(0);
    for (const one of shared) expect(feel.prints.value(rowOf("farm", 8), one)).toBeGreaterThanOrEqual(5);
    expect(but).toEqual([]);
  });

  test("comes with what may not please, and the game that says so", () => {
    const { but } = reasonsFor(fan, againstOf(fan), rowOf("kart", 8));
    expect(but.length).toBeGreaterThan(0);
    expect(kindOf(but[0]!.like!)).toBe("kart");
    expect(feel.prints.value(rowOf("kart", 8), but[0]!.column)).toBeGreaterThanOrEqual(6);
  });

  test("warns of what they said themselves that puts them off, whatever the game is like", () => {
    const { but } = reasonsFor(taste({ loved: rowsOf("horror", 0, 4) }, { "feel.fear": "against" }), [], rowOf("horror", 8));
    expect(but[0]).toEqual({ column: column("feel.fear"), like: null });
  });

  test("never names a trait that the page has no word for", () => {
    const unnamed = reasonsFor(fan, [], rowOf("farm", 8)).shared;
    expect(reasonsFor(fan, [], rowOf("farm", 8), unnamed).shared.filter((one) => unnamed.includes(one))).toEqual([]);
  });
});

describe("which games to ask about", () => {
  const ask = (one: Taste, more: Partial<Parameters<typeof askNext>[1]> = {}) => askNext(one, { table: [], passed: [], count: 6, ...more });

  test("begins with games that stand for many others, so no kind comes twice", () => {
    expect(new Set(kinds(ask(taste({}))))).toEqual(new Set(["farm", "horror", "siege", "puzzle", "kart", "crime"]));
  });

  test("is the same for everybody who hasn't said anything", () => {
    expect(ask(taste({}))).toEqual(ask(taste({})));
  });

  test("leaves out what was said, what lies on the table and what was passed over", () => {
    const [loved, table, passed] = [rowsOf("farm", 0, 2), rowsOf("horror", 0, 2), rowsOf("kart", 0, 2)];
    const next = ask(taste({ loved }), { table, passed, count: 60 });
    expect(next).toHaveLength(60);
    expect(new Set(next).size).toBe(60);
    expect(next.filter((row) => [...loved, ...table, ...passed].includes(row))).toEqual([]);
  });

  test("offers one game of a series at a time", () => {
    const series = makeShelf(feel, (all) => rowsOf("farm", 0, OF_A_KIND).forEach((row) => all.series[row]!.push("s7")));
    const next = ask(tasteFor(feel, series, {}), { count: 72 });
    expect(kinds(next).filter((kind) => kind === "farm")).toHaveLength(1);
  });

  test("follows what they love every other time", () => {
    const next = kinds(ask(taste({ loved: rowsOf("farm", 0, 2) }), { count: 4 }));
    expect(next).toContain("farm");
    expect(new Set(next).size).toBeGreaterThan(2);
  });

  test("ends when there is nothing left", () => {
    expect(ask(taste({}), { count: 500 })).toHaveLength(feel.prints.size);
  });
});
