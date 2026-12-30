import { expect, test } from "vitest";
import { destinations } from "../app/shops.server.ts";

const game = { slug: "hades--1", igdbUrl: "https://www.igdb.com/games/hades--1", upcoming: false };
const page = { game, facts: { platforms: [{ name: "Nintendo Switch", slug: "switch" }] }, websites: [], stores: [], wikidataLinks: [], sources: [] };
const steam = { name: "Steam", url: "https://store.steampowered.com/app/1145360" };
const xbox = { name: "Microsoft", url: "https://www.xbox.com/en-us/games/store/hades/9P8DL6W0JBB8" };

test("only direct products, without tracking, in shop order and once", () => {
  const websites = [
    { type: "Nintendo", type_id: 24, url: "https://www.nintendo.com/games/detail/hades-switch/" },
    { type: "Steam", type_id: 13, url: steam.url },
    { type: "Xbox", type_id: 22, url: xbox.url },
  ];
  const stores = [xbox, steam, { ...steam, url: steam.url + "/?utm_source=abc" }];
  const { shops, elsewhere } = destinations({ ...page, websites, stores });
  expect(shops.map((shop) => shop.url)).toEqual([websites[0]!.url, steam.url, xbox.url]);
  expect(shops[0]?.platforms).toEqual(["switch"]);
  expect(elsewhere.map((link) => link.url)).toEqual([game.igdbUrl]);
});

test("omit ambiguous products, uncorroborated ids, wrong hosts and unverified Steam websites", () => {
  const websites = [{ type: "Steam", type_id: 13, url: steam.url }];
  const stores = [steam, { ...steam, url: steam.url + "1" }, xbox, { ...steam, url: "https://store.steampowered.com.example/app/1" }];
  const result = destinations({ ...page, websites, stores });
  expect(result.shops).toEqual([]);
  expect(result.message).toMatch(/No known shop/);
  expect(destinations({ ...page, websites }).shops).toEqual([]);
});

test("of several Steam pages, the one that most reviews come from", () => {
  const old = { ...steam, url: "https://store.steampowered.com/app/217980/" };
  const review = { source: "steam" as const, audience: "players" as const, measure: "positive-share" as const, rawValue: 9, scaleMax: 10, votes: 10, counted: 90 };
  const urls = ["https://store.steampowered.com/app/365820/", `${steam.url}/`, old.url];
  expect(destinations({ ...page, stores: [old, steam], sources: [{ ...review, urls }] }).shops.map((shop) => shop.url)).toEqual([steam.url]);
  expect(destinations({ ...page, stores: [old, steam], sources: [{ ...review, urls: urls.slice(0, 1) }] }).shops).toEqual([]);
});

test("a future date never makes a shop link a claim that the game is on sale", () => {
  const result = destinations({ ...page, game: { ...game, upcoming: true }, stores: [steam] });
  expect(result.message).toBe("Not yet released");
});

test("the Nintendo product slug has to name this game, even when the platform fits", () => {
  const websites = [{ type: "Nintendo", type_id: 24, url: "https://www.nintendo.com/us/store/products/hades-deluxe-switch/" }];
  expect(destinations({ ...page, websites }).shops).toEqual([]);
});

test("matching mobile paths alone cannot identify the app", () => {
  const url = "https://play.google.com/store/apps/details?id=com.ustwo.monumentvalley";
  const websites = [{ type: "Google Play", type_id: 12, url }];
  const other = { name: "Android", url: url + "2" };
  expect(destinations({ ...page, websites, stores: [other] }).shops).toEqual([]);
  const stores = [{ name: "Android", url: url + "&referrer=other" }];
  expect(destinations({ ...page, websites, stores }).shops.map((shop) => shop.url)).toEqual([url]);
});

test("the mobile store leads on a matching phone, alphabetical order otherwise", () => {
  const apple = { name: "Apple", url: "https://apps.apple.com/us/app/monument-valley/id728293409" };
  const android = { name: "Android", url: "https://play.google.com/store/apps/details?id=com.ustwo.monumentvalley" };
  const stores = [android, apple];
  const websites = stores.map(({ url, name }, index) => ({ url, type: name, type_id: index === 0 ? 12 : 10 }));
  const facts = { platforms: [{ name: "iOS", slug: "ios" }, { name: "Android", slug: "android" }] };
  const data = { ...page, facts, stores, websites };
  expect(destinations(data, "Android").shops[0]?.name).toBe("Google Play");
  expect(destinations(data, "iPhone").shops[0]?.name).toContain("App Store");
  expect(destinations(data).shops[0]?.name).toContain("App Store");
});
