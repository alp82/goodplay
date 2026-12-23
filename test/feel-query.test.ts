import { expect, test } from "vitest";
import { isEmptyFeelQuery, MOST_START_GAMES, readFeelQuery, writeFeelQuery } from "../core/feel/query.ts";

const read = (text: string) => readFeelQuery(new URLSearchParams(text));

test("a search survives the way through a link", () => {
  const link = "like=12&like=7&more=weather.storm&more=weather.seasons.winter&less=house.doors&never=creatures.bees&platform=mac&from=1990&page=2";
  expect(writeFeelQuery(read(link)).toString()).toBe(link);
  expect(read(link)).toMatchObject({ like: [12, 7], more: ["weather.storm", "weather.seasons.winter"], less: ["house.doors"], never: ["creatures.bees"], platform: "mac", page: 2 });
});

test("several values can stand in one", () => {
  expect(read("like=12,7&more=weather.storm,house.doors")).toMatchObject({ like: [12, 7], more: ["weather.storm", "house.doors"] });
});

test("what makes no sense is left out", () => {
  expect(read("like=0&like=-3&like=half-life&more=storm&more=Weather.Storm&more=a.b.c.d&never=")).toMatchObject({ like: [], more: [], less: [], never: [] });
  expect(read(`like=${Array.from({ length: 30 }, (_, index) => index + 1).join(",")}`).like).toHaveLength(MOST_START_GAMES);
});

test("of two wishes about one thing the stricter one counts", () => {
  expect(read("more=house.doors&less=house.doors&never=house.doors")).toMatchObject({ more: [], less: [], never: ["house.doors"] });
  expect(read("more=house.doors&less=house.doors")).toMatchObject({ more: [], less: ["house.doors"] });
});

test("how far to go with a wish is in its name", () => {
  const link = "like=12&bit=house.lamps&more=house.doors&lots=weather.storm&slightly=weather.warmth&less=creatures.birds&hardly=creatures.bees&never=house.cellar";
  expect(read(link)).toMatchObject({
    more: ["house.lamps", "house.doors", "weather.storm"], less: ["weather.warmth", "creatures.birds", "creatures.bees"], never: ["house.cellar"],
    degrees: { "house.lamps": "little", "weather.storm": "lots", "weather.warmth": "little", "creatures.bees": "lots" },
  });
  expect(writeFeelQuery(read(link)).toString()).toBe(link);
  expect(read("more=house.doors&lots=house.doors&slightly=house.lamps&hardly=house.lamps").degrees).toEqual({ "house.doors": "lots", "house.lamps": "lots" });
});

test("a search without degrees is written as before", () => {
  const { degrees: _, ...query } = read("more=house.doors&less=house.lamps");
  expect(writeFeelQuery(query).toString()).toBe("more=house.doors&less=house.lamps");
});

test("filters alone ask for no feeling", () => {
  expect(isEmptyFeelQuery(read("platform=mac&score=80"))).toBe(true);
  expect(isEmptyFeelQuery(read("never=house.doors"))).toBe(false);
});
