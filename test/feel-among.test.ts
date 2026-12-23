import { describe, expect, test } from "vitest";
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
});
