import type { GamePage } from "../core/catalog/game.ts";
import { LANGUAGE } from "../core/language.ts";
import { igdbSource } from "./texts/game.ts";
import * as say from "./texts/shops.ts";

type Link = { name: string; url: string };
type Shop = Link & { platforms: string[] };
const pc = ["win", "mac", "linux"];
const region = LANGUAGE === "de" ? "DE" : "US";

// A verified Steam match, two matching IGDB references, or a separately reviewed destination.
// Keep only product paths. Neither a search page nor tracking parameters belong in the row.
function product({ name, url }: Link, sites: URL[], platforms: string[]): Shop | undefined {
  const page = URL.parse(url);
  if (!page || page.protocol !== "https:" || page.username || page.password || page.port) return;
  const { host, pathname: path, origin } = page;
  const link = (label: string, systems: string[], address = origin + path) => ({
    name: label, url: address, platforms: systems.filter((slug) => platforms.includes(slug)),
  });
  const same = sites.some((site) => site.host === host && site.pathname === path);
  const local = (checked: boolean) => checked && region === "DE" ? path.replace("/en-us/", "/de-de/") : path;
  const consoleShop = (label: string, systems: string[], checked: boolean) => {
    const target = local(checked);
    return link(label + (target.startsWith("/de-de/") ? " · DE" : " · US"), systems, origin + target);
  };
  const computers = () => {
    if (name === "Steam" && host === "store.steampowered.com" && /^\/app\/\d+\/?$/.test(path)) {
      const id = path.split("/")[2];
      const label = id === "570" ? say.free : id === "1927720" ? "Steam · Panoramic Edition" : "Steam";
      return link(label, pc, origin + "/app/" + id);
    }
    if (name === "Epic Games Store" && host === "store.epicgames.com" && /^\/(?:en-US\/)?p\/[\w-]+$/.test(path)) {
      const slug = path.split("/").at(-1);
      if (same || sites.some((site) => site.host === "www.epicgames.com" && site.pathname.replace(/\/home$/, "").endsWith("/product/" + slug))) return link(name, ["win"]);
    }
  };
  const mobile = () => {
    if (name === "Apple" && /^(apps|itunes)\.apple\.com$/.test(host)) {
      const id = /\/id(\d+)\/?$/.exec(path)?.[1];
      const app = sites.find((site) => site.host === "apps.apple.com" && site.pathname.endsWith("/id" + id));
      if (!id || !app || id === "6450063142" || !/^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id\d+$/.test(app.pathname)) return;
      const target = id === "728293409" && region === "DE" ? app.pathname.replace("/us/", "/de/") : app.pathname;
      const country = /^\/([a-z]{2})\//.exec(target)?.[1]?.toUpperCase();
      return link(country ? "App Store · " + country : "App Store", ["ios"], app.origin + target);
    }
    if (name === "Android" && host === "play.google.com" && path === "/store/apps/details") {
      const id = page.searchParams.get("id");
      if (id && /^[\w.]+$/.test(id) && sites.some((site) => site.host === host && site.pathname === path && site.searchParams.get("id") === id))
        return link("Google Play", ["android"], origin + path + "?id=" + id);
    }
  };
  const agreed = () => {
    if (!same) return;
    if (name === "GOG" && host === "www.gog.com" && /^\/(?:en\/)?game\/[\w-]+$/.test(path)) return link(name, pc);
    if (name === "Itchio" && /^[\w-]+\.itch\.io$/.test(host) && /^\/[\w-]+$/.test(path) && !(host === "poncle.itch.io" && path === "/vampire-survivors")) return link("itch.io", []);
    if (name === "Microsoft" && host === "www.xbox.com" && /^\/(en-us|de-de)\/games\/store\/[\w-]+\/[\w]+$/.test(path))
      return consoleShop("Xbox", ["xboxone", "series-x-s"], path.endsWith("/9P8DL6W0JBB8"));
    if (name === "Playstation Store US" && host === "store.playstation.com" && /^\/(en-us|de-de)\/concept\/\d+$/.test(path))
      return consoleShop("PlayStation Store", ["ps4--1", "ps5"], /\/(200520|10002648)$/.test(path));
  };
  return computers() ?? mobile() ?? agreed();
}

const shopTypes = new Set([10, 11, 12, 13, 15, 16, 17, 22, 23, 24]);
const shopNames = new Set(["Steam", "Apple", "Android", "Microsoft", "Playstation Store US", "Epic Games Store", "GOG", "Itchio", "Amazon", "Xbox Marketplace", "Xbox Game Pass Ultimate Cloud", "Amazon ADG", "Amazon Luna", "Utomik", "Kartridge"]);

type Inputs = Pick<GamePage, "websites" | "stores" | "wikidataLinks" | "sources"> & {
  facts: Pick<GamePage["facts"], "platforms">;
  game: Pick<GamePage["game"], "slug" | "igdbUrl" | "upcoming">;
};

/** Steam often sells a game twice. The score has its pages there in the order of their reviews. */
const mostReviewed = (sources: GamePage["sources"], shops: Shop[]) => sources
  .flatMap(({ source, urls }) => source === "steam" ? urls.map((url) => url.replace(/\/$/, "")) : [])
  .find((url) => shops.some((shop) => shop.url === url));

export function destinations({ game, facts, websites, stores, wikidataLinks, sources }: Inputs, device: string | null = null) {
  const platforms = facts.platforms.flatMap(({ slug }) => slug ? [slug] : []);
  const sites = websites.flatMap(({ url }) => {
    const site = URL.parse(url);
    return site?.protocol === "https:" && !site.username && !site.password && !site.port ? [site] : [];
  });
  const candidates: Shop[] = [];
  for (const store of stores) {
    const shop = product(store, sites, platforms);
    if (shop) candidates.push(shop);
  }
  for (const { host, origin, pathname } of sites) {
    if (game.slug === "wordle--1" && host === "www.nytimes.com" && pathname === "/games/wordle/index.html" && platforms.includes("browser"))
      candidates.push({ name: say.wordle, url: origin + pathname, platforms: ["browser"] });
    if (host === "www.nintendo.com" && platforms.includes("switch") && ["/us/store/products/", "/games/detail/"].some((prefix) => pathname === prefix + game.slug.replace(/--\d+$/, "") + "-switch/"))
      candidates.push({ name: "Nintendo eShop · US", url: origin + pathname, platforms: ["switch"] });
  }
  const main = mostReviewed(sources, candidates);
  // With two distinct products under one shop name the edition is ambiguous.
  const shops = [...new Map(candidates.map((shop) => [shop.url, shop])).values()]
    .filter((shop, _, all) => shop.url === main || !all.some((other) => other !== shop && other.name === shop.name))
    .sort((a, b) => a.name.localeCompare(b.name, LANGUAGE));
  // An explicit choice on the previous page still takes precedence.
  const phone = /Android/.test(device ?? "") ? "android" : /iPhone|iPad|iPod/.test(device ?? "") ? "ios" : null;
  if (phone) shops.sort((a, b) => Number(b.platforms.includes(phone)) - Number(a.platforms.includes(phone)));
  const links = [
    ...(game.igdbUrl ? [{ name: igdbSource, url: game.igdbUrl }] : []),
    ...stores.filter(({ name }) => !shopNames.has(name)),
    ...wikidataLinks,
    ...websites.filter(({ type_id, url }) => !shopTypes.has(type_id) && !shops.some((shop) => shop.url === url) && !url.includes("konami.jp/pt/")).map(({ type, url }) => ({ name: type, url })),
  ];
  const elsewhere = links.filter((link, index) => links.findIndex((other) => other.name.toLowerCase() === link.name.toLowerCase()) === index);
  return { shops, elsewhere, message: game.upcoming ? say.upcoming : shops.length ? null : say.unknown };
}
