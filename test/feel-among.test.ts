import { describe, expect, test } from "vitest";
import { findPeople } from "../core/feel/people.ts";
import { findAmong } from "../core/feel/among.ts";

/** "ps5 1990-1999", with what is left of the sentence. */
const read = (text: string) => {
  const { platform, from, to, rest } = findAmong(text, 2026);
  const years = from === null && to === null ? null : `${from ?? ""}-${to ?? ""}`;
  return [[platform, years].filter(Boolean).join(" "), rest.replace(/\s+/g, " ").replace(/^[ ,]+|[ ,]+$/g, "")];
};

describe("which games a sentence means at all", () => {
  test.each([
    ["shooter from the 90s, fast", "1990-1999", "shooter , , fast"],
    ["a 90s shooter", "1990-1999", "a , shooter"],
    ["late 90s rpg", "1997-1999", "rpg"],
    ["racing from the eighties or nineties", "1980-1999", "racing"],
    ["early 2000s rts", "2000-2003", "rts"],
    ["farming made in 2015", "2015-2015", "farming"],
    ["farming from 2015 on", "2015-", "farming"],
    ["farming since 2015", "2015-", "farming"],
    ["farming before the 90s", "-1989", "farming"],
    ["farming between 2005 and 2010", "2005-2010", "farming"],
    ["farming, nothing older than 2015", "2015-", "farming"],
    ["monkey island but made in the last few years", "2021-", "monkey island but"],
    ["a new game about bees", "2024-", "a , game about bees"],
  ])("by the year in '%s'", (text, years, rest) => {
    expect(read(text)).toEqual([years, rest]);
  });

  test.each([
    "set in the 80s", "in the 80s, with bikes", "music from the 80s", "feels like a game from the 90s", "80s horror", "world war 2 in 1942", "doom 2016", "nothing from the 90s",
    "new game plus", "learn something new", "between 5 and 10 hours", "super mario 64",
  ])("but not in '%s', which says something else", (text) => {
    expect(read(text)).toEqual(["", text]);
  });

  test.each([
    ["curling for the pc", "win", "curling"],
    ["we have a ps5 and a bottle of wine", "ps5", "and a bottle of wine"],
    ["ps2 era snowboarding", "ps2", "snowboarding"],
    ["bass fishing on super nintendo", "snes", "bass fishing"],
    ["halo on my old xbox 360 but with coop", "xbox360", "halo , but with coop"],
    ["gameboy advance rpg", "gba", "rpg"],
    ["puzzles for the switch", "switch", "puzzles"],
    ["switch", "switch", ""],
    ["on the playstation", "ps4--1", ""],
    ["90s racing on the n64", "n64", "90s racing"],
    ["a racing game from the 90s for the n64", "n64 1990-1999", "a racing game"],
  ])("by the platform in '%s'", (text, among, rest) => {
    expect(read(text)).toEqual([among, rest]);
  });

  test.each(["like wii sports", "switch between two worlds", "steam trains", "build a pc", "a pc engine shooter", "androids with feelings", "not on pc", "no ps5 games"])("but not in '%s'", (text) => {
    expect(read(text)).toEqual(["", text]);
  });

  test("and of two platforms neither, because the search knows one", () => {
    expect(read("racing on pc or switch")).toEqual(["", "racing on pc or switch"]);
  });

  test.each([
    ["something cozy for two on one couch", "two-on-one-screen"],
    ["split screen with my son", "two-on-one-screen"],
    ["split screen with my 7 year old son", "two-on-one-screen"],
    ["co-op for 2 on the couch, not too hard", "two-on-one-screen"],
    ["arpg with deep skill trees, couch coop for me and my gf", "two-on-one-screen"],
    ["two players on one sofa, she never plays, I play sometimes", "two-on-one-screen"],
    ["my husband and I on one tv", "two-on-one-screen"],
    ["puzzles for couples on the couch", "two-on-one-screen"],
    ["not online but on the same screen with my little brother", "two-on-one-screen"],
    ["4 player couch party games", "four-on-one-screen"],
    ["split screen with my wife and two kids", "four-on-one-screen"],
    ["local co-op for 3", "four-on-one-screen"],
    ["racing online with my best friend", "two-online"],
    ["no split screen, for two online", "two-online"],
    ["a shooter online with four friends", "5-online"],
    ["me and two friends, over the internet", "four-online"],
    ["a story about four friends, online co-op for two", "two-online"],
    // Places that need two at least by their own word.
    ["couch coop thats actually goated", "two-on-one-screen"],
    ["split screen racing", "two-on-one-screen"],
    ["split screen with my wife and kids", "two-on-one-screen"],
    ["co-op on the couch, nothing scary", "two-on-one-screen"],
    ["a game about four brothers, split screen", "two-on-one-screen"],
    ["cute local co-op", "two-on-one-screen"],
    ["survival with online co-op", "two-online"],
    ["no split screen, but online co-op", "two-online"],
  ])("by whom one plays with and where in '%s'", (text, play) => {
    expect(findAmong(text, 2026)).toMatchObject({ play, rest: text });
  });

  test.each([
    // Only whom, only where, or nobody knows how many.
    "something for two", "escape rooms for two", "with my wife", "co-op", "online but not toxic", "online with friends", "something for my wife on the couch", "friends coming over tonight, on the couch",
    // Where not to play, and two places at once.
    "don't want to play online with my brother", "without always online, for two", "for two, on one couch or online",
    "no split screen", "no split screen, an online shooter", "without local or online co-op", "local and online co-op",
    // Somebody else is on the couch, or in the game.
    "six weeks on the couch while my girlfriend is watching a movie", "a couple of hours on the couch", "a game about two brothers, online", "online for two hours", "alone on the couch",
  ])("and in '%s' nobody says with how many and where", (text) => {
    expect(findAmong(text, 2026).play).toBeNull();
  });
});

test.each(["kids 12 and 5", "kids aged 12 and 5", "kids aged five and twelve", "kids twelve and five"])("%s goes by the youngest", (text) => {
  expect(findPeople(text)).toEqual([{ address: "good_for.ages.age_3_5", words: text }]);
});

test.each([["online for 8", "8-online"], ["couch co-op for six", "6-on-one-screen"]])("%s keeps the requested number", (text, play) => {
  expect(findAmong(text).play).toBe(play);
});
test.each(["upcoming", "unreleased", "not out yet"])("%s asks for a future release", (text) => {
  expect(findAmong(text, 2026)).toMatchObject({ upcoming: true });
});

test("this year ends in December", () => {
  expect(findAmong("released this year", 2026)).toMatchObject({ from: 2026, to: 2026 });
});
