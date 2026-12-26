import { readItemReviews } from "../core/wikidata/reviews.ts";
import { describe, expect, test } from "vitest";
import { criticsOf } from "../core/critics/critics.ts";
import { isFromCollector } from "../core/critics/index.ts";
import { inShort, readScores } from "../core/critics/scores.ts";
import { plainText } from "../core/wikipedia/markup.ts";
import { readReviews } from "../core/wikipedia/reviews.ts";

describe("a score as a magazine gave it", () => {
  test.each([
    ["8.4/10", [84]],
    ["87%", [87]],
    ["PS4: B+, Switch: 2/5", [86, 40]],
    ["B+,2/5", [86, 40]],
    ["PS4-8/10", [80]],
    ["8–9/10", []],
    ["70 - 90%, PC: 7/10", [70]],
    ["8,5 / 10", [85]],
    ["4 of 5", [80]],
    ["7.4 out of 10", [74]],
    ["510/1000", [51]],
    ["3/10, 6/10, 7/10, 5/10", [30, 60, 70, 50]],
    ["(PSP) 32/40", [80]],
    ["PS2: 7/10, PC: 90%", [70, 90]],
    ["PSP: B+", [86]],
    ["A− (Wii)", [90]],
    // Without a scale it could be anything.
    ["9", []],
    ["91/93/90", []],
    ["1/2", []],
    ["11/10", []],
    ["Recommended", []],
    ["12/10/1994", []],
    ["★★★★", []],
  ])("%s is worth %j", (text, scores) => {
    expect(readScores(text).map(({ value }) => Math.round(value * 10) / 10)).toEqual(scores);
  });

  test("each grade is worth less than the one above it", () => {
    const worth = readScores("A+, A, A-, B+, B, B-, C+, C, C-, D+, D, D-, F").map(({ value }) => value);
    expect(worth).toHaveLength(13);
    expect(worth).toEqual([...new Set(worth)].toSorted((a, b) => b - a));
    expect([worth[0]! <= 100, worth.at(-1)! >= 0]).toEqual([true, true]);
  });
});

test.each([
  ["8.4/10", "8.4/10"],
  ["4 of 5", "4/5"],
  ["8/10, 7/10, 8/10, 7/10", "7–8/10"],
  ["(PS3) 8.3/10, (X360) 7.9/10", "7.9–8.3/10"],
  ["88% (PS), 88% (SMD)", "88%"],
  // Only what was said on the same scale can be put together.
  ["4/5, 82/100", "4/5"],
  ["B-, A (Wii)", "B−"],
])("%s is %s in short", (text, short) => {
  expect(inShort(readScores(text))).toBe(short);
});

describe("Wikipedia's markup", () => {
  test.each([
    ["'''9'''/10<br />{{small|([[PlayStation (console)|PS]])}}", "9/10, (PS)"],
    ["{{Rating|4|5}}", "4/5"],
    ["{{rating|3.5}}", "3.5/5"],
    ["8/10{{efn|One of them gave it {{nowrap|2/10}}.}}", "8/10"],
    ["{{plainlist|\n* iOS: 4/5\n* {{abbr|AND|Android}}: 3/5\n}}", "iOS: 4/5, AND: 3/5"],
    ["''[[:de:Power Play (Zeitschrift)|Power Play]]''", "Power Play"],
    ["''{{ill|Play Time (magazine)|lt=Play Time|de|Play Time}}''", "Play Time"],
    ["7&nbsp;/&nbsp;10", "7 / 10"],
  ])("%j reads %j", (markup, text) => {
    expect(plainText(markup)).toBe(text);
  });
});

describe("a table of reviews", () => {
  test("links to the review, wherever its footnote stands", () => {
    const article = `Text.<ref name="A b">{{cite web|title=One|url=https://example.com/one}}</ref>
      {{Video game reviews
      | IGN = 8/10<ref name="A b" />
      | Edge = 7/10{{r|A b}}
      | EuroG = 6/10<ref>[https://example.com/three A review]</ref>
      | GSpot = 5/10<ref>{{cite magazine|title=On paper|issue=7}}</ref>
      | GI = 4/10<ref>[https://example.com/four A review | Its site]</ref>
      | GB = 3/10<ref>{{cite web|title=Broken|url=https://[example}}</ref>
      }}`;
    expect(readReviews(article).map(({ reviewer, url }) => [reviewer, url])).toEqual([
      ["IGN", "https://example.com/one"], ["Edge", "https://example.com/one"], ["Eurogamer", "https://example.com/three"], ["GameSpot", null],
      ["Game Informer", "https://example.com/four"], ["Giant Bomb", null],
    ]);
  });

  test("only the first review table is about the game", () => {
    expect(readReviews("{{Video game reviews|IGN=8/10}} {{Video game reviews|title=The add-on|IGN=2/10}}")).toEqual([
      { reviewer: "IGN", score: "8/10", url: null },
    ]);
  });

  test("leaves out fields that aren't a review", () => {
    expect(readReviews("{{Video game reviews|title=9/10|GI=true|GT=|Nobody=9/10|rev1=|rev1Score=9/10|TA={{Rating|0|5}}}}")).toEqual([
      { reviewer: "TouchArcade", score: "0/5", url: null },
    ]);
  });

  test("copes with markup that never ends", () => {
    expect(readReviews("{{Video game reviews|IGN=8/10<ref>{{cite web")).toHaveLength(1);
    expect(readReviews(`{{Video game reviews|IGN=${"<ref".repeat(5000)}`)).toEqual([]);
  });

  test("has no more reviews than a real one could have", () => {
    const fields = Array.from({ length: 40_000 }, (_, index) => `|IGN_${index}=8/10`).join("");
    expect(readReviews(`{{Video game reviews${fields}}}`)).toHaveLength(500);
  });

  test.each(["MetaCritic", "Game Rankings", "[[OpenCritic]]", "MobyGames", "CriticDB"])("%s only collects reviews", (name) => {
    expect(isFromCollector(name)).toBe(true);
    expect(readReviews(`{{Video game reviews|rev1=${name}|rev1Score=90%|IGN=8/10}}`)).toHaveLength(1);
  });

  test("a magazine isn't taken for a collector", () => {
    for (const name of ["GameCritics", "Critical Hit", "GamesRadar+", "Mobile Gamer"]) expect(isFromCollector(name)).toBe(false);
  });
});

test("a magazine is one critic, however many people, versions or sources speak for it", () => {
  const review = (reviewer: string, score: string, url: string | null = null) => ({ reviewer, score, url });
  expect(criticsOf([
    [review("GameZone", "8/10"), review("Game Zone", "6/10"), review("Edge", "Essential")],
    [review("GameZone", "10/10", "https://example.com/"), review("Edge", "9/10")],
  ])).toEqual([
    { name: "GameZone", score: "6–8/10", value: 70, url: "https://example.com/" },
    { name: "Edge", score: "9/10", value: 90, url: null },
  ]);
});

test.each(["Open&nbsp;Critic", "Meta&#160;critic", "Met&#97;critic", "Meta-critic", 'Example<ref name="m"/>', "Example{{r|m}}"])("drops a collector behind %s", (name) => {
  expect(readReviews(`<ref name="m">{{cite web|title=Open&nbsp;Critic}}</ref>{{Video game reviews|rev1=${name}|rev1Score=87%}}`)).toEqual([]);
});

test("rejects a Wikidata statement with even one collector reference", () => {
  const uri = (value: string) => ({ type: "uri", value });
  const row = {
    item: uri("http://www.wikidata.org/entity/Q123"), by: uri("http://www.wikidata.org/entity/Q207708"),
    statement: uri("statement/1"), score: { type: "literal", value: "8/10" }, url: uri("https://example.org/"),
  };
  const rows = [row, { ...row, url: uri("https://www.metacritic.com/") }];
  expect(readItemReviews(rows)).toEqual([]);
  expect(readItemReviews([...rows, { ...row, statement: uri("statement/2") }])).toHaveLength(1);
});

test("an empty first table does not give the game its expansion's reviews", () => {
  expect(readReviews("{{Video game reviews|MC=80%}} DLC {{Video game reviews|IGN=8/10}}")).toEqual([]);
});
