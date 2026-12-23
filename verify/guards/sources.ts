import { detailsQuery, listQueries } from "../../core/wikidata/items.ts";
import { REVIEWS_QUERY } from "../../core/wikidata/reviews.ts";
import { atLeast, linesIn, type Rule } from "../guard.ts";

/** Their terms forbid it, so nothing of theirs may be named in code that runs. Tests and made-up data have it to see it kept out. */
const FORBIDDEN = /metacritic|opencritic|metascore|top.?critic/i;

/** What we ask Wikidata about an item. Never a review score, and never an id at OpenCritic or Metacritic. */
const PROPERTIES: Record<string, string> = {
  P31: "what it is", P279: "a kind of", P577: "published on", P1476: "title", P5794: "IGDB's id", P9043: "IGDB's number", P1733: "Steam's id",
  P856: "official website", P6337: "PCGamingWiki", P9075: "StrategyWiki", P6262: "Fandom article", P6867: "Fandom wiki", P7294: "itch.io", P4477: "Humble Store",
};

/** Items of those who only collect scores: OpenCritic, Metacritic, GameRankings, CriticDB and Kritikanstvo. */
const COLLECTORS = ["Q21039459", "Q150248", "Q40160", "Q131917281", "Q117190337"];

/** Where a program of ours sends requests. A new place is a new source, or somebody's data that leaves. */
const REQUESTS_FROM = new Set([
  "core/igdb/client.ts", "core/steam/client.ts", "core/wikidata/client.ts", "core/wikipedia/client.ts",
  "core/pictures/client.ts",
  "app/taste/ask.ts", "app/components/feel/use-answer.ts",
  // It is asked, and asks nobody.
  "app/serve.ts",
  // Asks Steam whether it has written what somebody came back with, and nothing about games.
  "core/accounts/steam.ts",
  // Both ask our own server, about the account that somebody is signed in to.
  "app/account/sync.ts", "app/account/leave.ts",
  // Asks a site that it has started itself.
  "cli/load.ts",
]);

/** Every site that the code names: sources, credits and the links on a game's page. */
const SITES = new Set([
  "api.igdb.com", "id.twitch.tv", "www.igdb.com", "images.igdb.com", "api-docs.igdb.com",
  "api.steampowered.com", "store.steampowered.com",
  "query.wikidata.org", "www.wikidata.org", "en.wikipedia.org",
  "www.pcgamingwiki.com", "strategywiki.org", "www.humblebundle.com",
  "github.com", "www.w3.org",
  // The name of the format for search engines.
  "www.sitemaps.org",
  // Signing in with Steam, and the names of its fields.
  "steamcommunity.com", "specs.openid.net",
  // Where a form may lead, for signing in with them.
  "accounts.google.com", "discord.com",
  // Where somebody finds the mail that we have sent them.
  "mail.google.com", "outlook.live.com", "mail.yahoo.com", "www.icloud.com", "mail.proton.me", "www.gmx.net", "web.de",
]);

export const sources: Rule[] = [
  {
    says: "Nothing from OpenCritic or Metacritic is asked for, stored or shown",
    mend: "Take it out, also when another source passes it on: their terms forbid it (docs/research/game-data-sources.md).",
    find: () => atLeast(1000, "lines of code", linesIn(/^(core|app|cli)\/.*\.(ts|tsx|js|mjs|sql|css)$/)).filter(({ text }) => FORBIDDEN.test(text)).map(({ at, text }) => `${at} names it: ${text.trim().slice(0, 100)}`),
  },
  {
    says: "Wikidata is asked only for properties that we know",
    mend: "Look the property up at www.wikidata.org/wiki/Property:P…. A review score or an id of OpenCritic or Metacritic must never be asked for. Anything else goes on the list in verify/guards/sources.ts.",
    find: () => {
      const asked = atLeast(10, "properties", [...new Set([...listQueries(["Q7889", "Q1"]), detailsQuery(["Q1"])].join(" ").match(/\bP\d+\b/g))]);
      return asked.filter((property) => !PROPERTIES[property]).map((property) => `core/wikidata/items.ts asks for ${property}, which nobody has looked up`);
    },
  },
  {
    says: "Wikidata is asked for a score only by the magazine that gave it",
    mend: "Name the magazines in MAGAZINE_ITEMS. Nobody who collects scores is one, and what somebody found at a collector stays out (FILTER NOT EXISTS).",
    find: () => {
      const magazines = atLeast(5, "magazines", /VALUES \?by \{([^}]*)\}\s*\?statement pq:P447 \?by/.exec(REVIEWS_QUERY)?.[1]?.match(/\bQ\d+/g) ?? []);
      const refused = /FILTER NOT EXISTS \{ VALUES \?collector \{([^}]*)\} \?statement prov:wasDerivedFrom\/pr:P248 \?collector \}/.exec(REVIEWS_QUERY)?.[1] ?? "";
      return COLLECTORS.flatMap((item) => [
        ...(magazines.includes(item) ? [`core/critics/magazines.ts names ${item}, which only collects scores`] : []),
        ...(refused.includes(`wd:${item}`) ? [] : [`core/wikidata/reviews.ts lets a score through that was found at ${item}`]),
      ]);
    },
  },
  {
    says: "Requests leave from the clients only",
    mend: "Go through the client that keeps the source's limits. A new source needs its terms read first (docs/research/game-data-sources.md), a client of its own, and its name on the list in verify/guards/sources.ts.",
    find: () => atLeast(4, "requests", linesIn(/^(core|app|cli)\/.*\.(ts|tsx)$/).filter(({ text }) => /\bfetch\(|XMLHttpRequest|sendBeacon|new (WebSocket|EventSource)\b|from "node:https?"/.test(text)))
      .filter(({ file }) => !REQUESTS_FROM.has(file)).map(({ at }) => `${at} sends a request of its own`),
  },
  {
    says: "Only our server asks IGDB for pictures, and never a browser",
    mend: "Use pictureAddress() from core/pictures/address.ts. Otherwise IGDB learns who looks at what, and app/policy.ts lets no browser load it.",
    find: () => atLeast(1, "address of IGDB's pictures", linesIn(/^(core|app|cli)\/.*\.(ts|tsx|css)$/).filter(({ text }) => text.includes("images.igdb.com")))
      .filter(({ file }) => file !== "core/pictures/client.ts").map(({ at }) => `${at} names it`),
  },
  {
    says: "The code names only sites that we know",
    mend: "A new source needs its terms read first (docs/research/game-data-sources.md). Then the site goes on the list in verify/guards/sources.ts.",
    find: () => atLeast(10, "addresses", linesIn(/^(core|app|cli)\/.*\.(ts|tsx|css|js)$/).flatMap((line) => [...line.text.matchAll(/https?:\/\/([\w-]+(?:\.[\w-]+)+)/g)].map((match) => ({ at: line.at, site: match[1]! }))))
      .filter(({ site }) => !SITES.has(site) && !/^127\.0\.0\.1$|\.(invalid|test|example)$/.test(site)).map(({ at, site }) => `${at} names ${site}`),
  },
];
