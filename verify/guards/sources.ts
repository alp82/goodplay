import { detailsQuery, listQueries } from "../../core/wikidata/items.ts";
import { entryOf, sourceIds } from "../../core/sources.ts";
import { REVIEWS_QUERY } from "../../core/wikidata/reviews.ts";
import { allFiles, read } from "../files.ts";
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
  "app/routes/connect.tsx", // Sends the answer to an app request to GoodPlay.
  ...sourceIds.map((id) => `core/${id}/client.ts`),
  "core/pictures/client.ts",
  "core/youtube/client.ts",
  "app/taste/ask.ts", "app/taste/ask-steam.ts", "app/components/feel/use-answer.ts", "app/planet/bring.ts", "app/components/line/ask.ts",
  // They are asked, and ask nobody.
  "app/serve.ts", "app/account/visitor.ts",
  // Asks Steam whether it has written what somebody came back with, and nothing about games.
  "core/accounts/steam.ts",
  // Both ask our own server, about the account that somebody is signed in to.
  "app/account/sync.ts", "app/account/leave.ts",
  "app/lists/ask.ts", // Custom lists and reports go to our own server only.
  "app/lists/browse.tsx", // Anonymous public list previews, on this site.
  // Both ask a site that they have started themselves.
  "cli/load.ts", "cli/container.ts",
  // Sends error envelopes to our own GlitchTip instance (off until ERRORS_LIVE is enabled).
  "core/errors.ts", "app/browser-errors.ts",
]);

/** What reads the texts of a source or an address. What somebody types is cut into words that we know first, in core/feel/. */
const READS_OTHERS = /^(core\/(?!accounts|audit|feel|fingerprint|judged|taste|upkeep)|app\/(account|routes)\/).*\.tsx?$/;

/** Every site that the code names: sources, credits and the links on a game's page. */
const SITES = new Set([
  "www.youtube-nocookie.com", "www.youtube.com", "policies.google.com", "www.googleapis.com",
  ...sourceIds.map((id) => new URL(entryOf(id).url).hostname),
  // Where the sources are asked.
  "api.igdb.com", "id.twitch.tv", "images.igdb.com", "api-docs.igdb.com", "api.steampowered.com", "query.wikidata.org",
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
  // Where the end of every page leads: who made this, and our other site. Nothing comes from there.
  "x.com", "goodwatch.app",
  // Our own address, and our own servers that count visits and collect errors.
  "goodplay.gg", "a.alperortac.com", "errors.alperortac.com",
]);

/** Where somebody has to write about a source by hand, and what has to stand there. */
const WRITTEN: { file: string; from: string; to: string; what: (source: { title: string; url: string }) => string }[] = [
  { file: "docs/research/game-data-sources.md", from: "## Sources in use", to: "\n## ", what: ({ title }) => `### ${title}\n` },
  { file: "app/routes/about.tsx", from: "const LINKS = {", to: "};", what: ({ url }) => `<a href="${url}">` },
  { file: "README.md", from: "## Data and credits", to: "\n## ", what: ({ title }) => title },
];

export const sources: Rule[] = [
  {
    says: "Every source is credited, and its terms were read",
    mend: 'What its terms allow stands under "Sources in use" in docs/research/game-data-sources.md, as a heading with its title. "Our sources" in app/routes/about.tsx names it with a link, and so does "Data and credits" in README.md. The foot of every page takes it from core/sources.ts by itself.',
    find: () => WRITTEN.flatMap(({ file, from, to, what }) => {
      const [, after = ""] = read(file).split(from);
      const [part = ""] = after.split(to);
      if (!part) throw new Error(`${file} has no "${from}" any more. The guard looks in the wrong place.`);
      return atLeast(4, "sources", sourceIds.map(entryOf)).filter((source) => !part.includes(what(source))).map((source) => `${file} doesn't have ${what(source).trim()}`);
    }),
  },
  {
    says: "A source that a query names is one of ours",
    mend: "Write its id as in core/sources.ts. A query with a name that isn't there finds nothing, and nobody notices.",
    find: () => atLeast(8, "queries", linesIn(/^(core|app|cli|made-up)\/.*\.tsx?$/).flatMap(({ at, text }) => [...text.matchAll(/\bsource (?:=|<>) '([^']+)'/g)].map((match) => ({ at, id: match[1]! }))))
      .filter(({ id }) => !(sourceIds as string[]).includes(id)).map(({ at, id }) => `${at} names ${id}`),
  },
  {
    says: "Only core/matching says which id is which game",
    mend: "Take the ids from core/matching/counts.ts, such as sureIds, and leave decisions to core/matching/matches.ts. core/igdb only brings what IGDB says, without a decision.",
    find: () => atLeast(5, "queries", linesIn(/^(core|app|cli|made-up)\/.*\.tsx?$/).filter(({ text }) => /\b(from|join|into|update) external_ids\b/.test(text)))
      .filter(({ file }) => !/^core\/(matching|igdb)\//.test(file)).map(({ at }) => `${at} asks the table itself`),
  },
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
    says: "A word from outside is looked up in a Map",
    mend: "Make the table a Map, `new Map(Object.entries({ … }))`, and ask it with `.get(word)`. An object also has words that nobody wrote into it, such as `constructor`.",
    find: () => {
      const files = atLeast(80, "files that read what others write", allFiles().filter((file) => READS_OTHERS.test(file))).map((file) => ({ file, text: read(file) }));
      const tablesIn = (text: string, start: string) => [...text.matchAll(new RegExp(String.raw`^${start}const (\w+): (?:Readonly<)?Record<string,`, "gm"))].map(([, name = ""]) => name);
      const shared = files.flatMap(({ text }) => tablesIn(text, "export "));
      return files.flatMap(({ file, text }) => {
        const tables = [...tablesIn(text, "(?:export )?"), ...shared.filter((name) => new RegExp(String.raw`^import [^;]*\b${name}\b`, "m").test(text))];
        const isAsked = new RegExp(String.raw`(?<![.\w])(?:${["(?!)", ...tables].join("|")})\[(?!["'\]])|\.get\([^)]*\) as keyof typeof`);
        return linesIn(new RegExp(`^${file.replaceAll(".", String.raw`\.`)}$`)).filter((line) => isAsked.test(line.text)).map(({ at, text: line }) => `${at} asks an object: ${line.trim().slice(0, 100)}`);
      });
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
