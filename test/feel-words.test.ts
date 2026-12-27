import { describe, expect, test } from "vitest";
import {
  allowed, type Amount, amongText, EMPTY_MIX, forMe, isEmptyMix, leadOf, type Mix, mixPath, opposite, readMix, scaleOf, sentence, turned, withAmong, withGame, withoutGame, withoutWish, withWish, wishText,
} from "../app/feel/query.ts";
import { FIRST_IDEAS, WORDS } from "../app/feel/words.ts";

const read = (search: string) => readMix(new URLSearchParams(search));
const wish = (key: string, amount: Amount = "more") => ({ key, amount });
const mix = (wishes: Mix["wishes"], like: number[] = []): Mix => ({ ...EMPTY_MIX, like, wishes });

describe("the address of a search", () => {
  test("holds all of it, in the order of the sentence", () => {
    const address = "/feel?like=72&like=9&lots=feel.tension&never=fight.guns&more=world.places.ship&less=people.talking&play=two-on-one-screen&platform=mac&from=2005&to=2015";
    expect(mixPath(read(address.split("?")[1]!))).toBe(address);
  });

  test("keeps the side, and leaves out what is usual", () => {
    const calm = mix([wish("feel.calm")]);
    expect(mixPath(calm)).toBe("/feel?more=feel.calm");
    expect(mixPath(calm, { side: "players" })).toBe("/feel?more=feel.calm&side=players");
    expect(mixPath(EMPTY_MIX)).toBe("/");
  });

  test("without a word is the start page, for the same platform and years", () => {
    expect(mixPath(read("platform=mac&from=2005"), { side: "critics" })).toBe("/?platform=mac&from=2005&side=critics");
  });

  test("leaves out what makes no sense, and what is asked for twice", () => {
    expect(read("more=calm&more=Feel.Calm&like=-3&like=half-life&from=12&more=&much=feel.calm")).toEqual(EMPTY_MIX);
    expect(read("more=feel.calm&never=feel.calm").wishes).toEqual([wish("feel.calm")]);
  });

  test("takes the amounts that the search knows and the sentence has no size for", () => {
    expect(read("bit=feel.calm&slightly=feel.fear&hardly=feel.stress").wishes).toEqual([wish("feel.calm"), wish("feel.fear", "less"), wish("feel.stress", "less")]);
  });

  test("can end with 'and for me', which goes with other words only and says nothing about who that is", () => {
    const calm = mix([wish("feel.calm")]);
    expect(mixPath(forMe(calm, true), { side: "players" })).toBe("/feel?more=feel.calm&me=1&side=players");
    expect(read("more=feel.calm&me=1")).toEqual({ ...calm, me: true });
    expect(forMe(forMe(calm, true), false)).toEqual(calm);
    expect(read("me=1")).toEqual(EMPTY_MIX);
    expect(mixPath(withoutWish(read("more=feel.calm&me=1"), "feel.calm"))).toBe("/");
  });

  test("says that nothing is asked for when only the platform and with whom are chosen", () => {
    expect(isEmptyMix(read("play=alone&platform=mac&from=2005"))).toBe(true);
    expect(isEmptyMix(read("never=feel.fear"))).toBe(false);
  });
});

describe("which games can hang", () => {
  test("a typed sentence changes only what it says, and years go together", () => {
    const mac = read("more=feel.calm&play=two-online&platform=mac&from=1990&to=1999");
    expect(withAmong(mac, { play: null, platform: "ps5", from: null, to: null })).toEqual({ ...mac, among: { play: "two-online", age: null, platform: "ps5", from: 1990, to: 1999 } });
    expect(withAmong(mac, { play: "four-on-one-screen", platform: null, from: 2015, to: null })).toEqual({ ...mac, among: { play: "four-on-one-screen", age: null, platform: "mac", from: 2015, to: null } });
    const child = read("more=feel.calm&age=6");
    expect(withAmong(child, { play: null, platform: "ps5", from: null, to: null })).toEqual({ ...child, among: { play: null, age: 6, platform: "ps5", from: null, to: null } });
  });

  test("is said in words", () => {
    expect(amongText({ play: "two-on-one-screen", platform: "ps5", from: 1990, to: 1999 }, "PlayStation 5")).toBe("for two on one screen, from 1990 to 1999, for PlayStation 5");
    expect(amongText({ play: null, age: 6, platform: null, from: null, to: null }, null)).toBe("for 6-year-olds");
    const years = ([[2015, null], [null, 1989], [2015, 2015], [null, null]] as const).map(([from, to]) => amongText({ play: null, platform: null, from, to }, null));
    expect(years).toEqual(["since 2015", "until 1989", "of 2015", ""]);
  });
});

describe("turning a word", () => {
  test("goes one size at a time and stops at both ends", () => {
    expect([-1, 1, 5, -5].map((steps) => turned(wish("feel.calm"), steps))).toEqual(["less", "lots", "lots", "never"]);
  });

  test("of a ship there is no more or less", () => {
    expect(scaleOf("world.places.ship")).toEqual(["never", "more"]);
    expect(turned(wish("world.places.ship"), 1)).toBe("more");
    expect(read("lots=world.places.ship&less=world.places.farm").wishes).toEqual([wish("world.places.ship"), wish("world.places.farm", "never")]);
  });

  test("a turned word keeps its place, and a new one comes last", () => {
    const two = mix([wish("feel.calm"), wish("feel.wonder")]);
    expect(withWish(two, wish("feel.calm", "lots")).wishes.map(({ key }) => key)).toEqual(["feel.calm", "feel.wonder"]);
    expect(withWish(two, wish("feel.fear")).wishes.map(({ key }) => key)).toEqual(["feel.calm", "feel.wonder", "feel.fear"]);
    expect(withoutWish(two, "feel.calm").wishes).toEqual([wish("feel.wonder")]);
  });

  test("three games are enough to start from, and the last ones count", () => {
    expect([1, 2, 3, 4].reduce(withGame, EMPTY_MIX).like).toEqual([2, 3, 4]);
    expect(withoutGame(mix([], [1, 2]), 1).like).toEqual([2]);
  });

  test("a word for the opposite turns the wish around", () => {
    expect((["more", "lots", "less", "never"] as const).map(opposite)).toEqual(["less", "less", "more", "more"]);
  });
});

describe("the sentence", () => {
  test("says the search in plain words", () => {
    expect(sentence(mix([wish("feel.tension"), wish("feel.loneliness", "lots"), wish("fight.guns", "never")]), [], {})).toBe("Tension, a lot of loneliness, and no guns");
    expect(sentence(mix([wish("humor.amount"), wish("people.talking", "less")], [72]), ["Portal 2"], {})).toBe("Like Portal 2, but more humor and less talk");
    expect(sentence(mix([], [72]), ["Portal 2"], {})).toBe("Like Portal 2");
    expect(sentence(EMPTY_MIX, [], {})).toBe("");
  });

  test("a place stands as it is", () => {
    expect(wishText(wish("world.places.ship"), true, {})).toBe("on a ship");
    expect(wishText(wish("world.places.ship", "never"), true, {})).toBe("not on a ship");
  });

  test("a word that is one thing has more of it, not more it", () => {
    const living = (amount: Amount, compared: boolean) => wishText(wish("freedom.living_world", amount), compared, {});
    expect([living("more", true), living("lots", false), living("never", false)]).toEqual(["more of a living world", "all about a living world", "not a living world"]);
  });

  test("there is hardly any of what can be counted, and of what cannot", () => {
    const hardly = (key: string) => wishText(wish(key, allowed(key, "less")), false, {});
    expect(["any.ships", "feel.calm", "freedom.living_world", "world.places.ship"].map(hardly)).toEqual(["hardly any ships", "hardly any calm", "hardly a living world", "not on a ship"]);
  });

  test("a word that stands for itself says how much of it", () => {
    expect([leadOf(wish("feel.calm"), false), leadOf(wish("feel.calm"), true), leadOf(wish("world.places.ship"), false)]).toEqual(["with", "more", ""]);
  });

  test("an aspect without a word of its own goes by the label from the list", () => {
    expect(wishText(wish("weather.storm", "lots"), false, { "weather.storm": "storm" })).toBe("a lot of storm");
  });
});

describe("the words", () => {
  const words = [...WORDS.values()];

  test("fit into the sentence, which puts the commas itself", () => {
    expect(words.filter(({ text }) => text.includes(",") || text !== text.trim())).toEqual([]);
    expect(words.filter(({ text, byDegree }) => byDegree && /^(?:in|on|at|with|as) /.test(text))).toEqual([]);
  });

  test("mean one thing within a group, and can stand in an address", () => {
    const said = words.map(({ group, text }) => `${group}: ${text}`);
    expect(said.filter((one, index) => said.indexOf(one) !== index)).toEqual([]);
    for (const { key } of words) expect(read(`more=${key}`).wishes).toHaveLength(1);
  });

  test("there are first ideas for three rows", () => {
    expect(FIRST_IDEAS).toHaveLength(12);
    expect(FIRST_IDEAS.filter((key) => !WORDS.has(key))).toEqual([]);
  });
});

test("upcoming survives a sentence, a link and a change of platform", () => {
  const future = withAmong(EMPTY_MIX, { ...EMPTY_MIX.among, upcoming: true });
  const chosen = withAmong(future, { ...EMPTY_MIX.among, platform: "mac" });
  expect(mixPath(chosen)).toBe("/?platform=mac&upcoming=1");
  const { among } = read("platform=mac&upcoming=1");
  expect(among.upcoming).toBe(true);
  expect(amongText(among, "Mac")).toBe("upcoming, for Mac");
});
