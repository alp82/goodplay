import { said } from "../catalog/said.ts";
import { both, LANGUAGE } from "../language.ts";

/** A site a game's page may link to, with where Wikidata keeps the game's id there. */
interface LinkKind {
  /** Stored in `wikidata_links.kind`. */
  kind: string;
  /** Shown on the page. */
  name: string;
  property: string;
  url: (value: string) => string;
  /** The site's addresses. A game that has a link there already doesn't need another. */
  site?: RegExp;
}

const FANDOM = /(^|\.)(fandom|wikia)\.com$/;

/**
 * Sites where a player can get the game or read about it, in the order they are
 * shown. A kind with several properties takes the first that has a value.
 *
 * Wikidata knows more stores. They were left out because IGDB has nearly all of
 * those links, or because most of what is left leads to games no longer sold.
 * docs/research/game-data-sources.md has the numbers.
 */
export const LINK_KINDS: LinkKind[] = [
  { kind: "official", name: "Official Website", property: "P856", url: (value) => value },
  { kind: "pcgamingwiki", name: "PCGamingWiki", property: "P6337", url: (id) => `https://www.pcgamingwiki.com/wiki/${id}`, site: /(^|\.)pcgamingwiki\.com$/ },
  { kind: "strategywiki", name: "StrategyWiki", property: "P9075", url: (id) => `https://strategywiki.org/wiki/${id}`, site: /(^|\.)strategywiki\.org$/ },
  { kind: "fandom", name: "Fandom", property: "P6262", url: fandomUrl, site: FANDOM },
  { kind: "fandom", name: "Fandom", property: "P6867", url: (id) => `https://${id}.fandom.com/`, site: FANDOM },
  { kind: "itch", name: "itch.io", property: "P7294", url: (value) => value, site: /(^|\.)itch\.io$/ },
  { kind: "humble", name: "Humble Store", property: "P4477", url: (id) => `https://www.humblebundle.com/store/${id}`, site: /(^|\.)humblebundle\.com$/ },
];

/**
 * The Wikipedias worth sending someone to, best first. Others are small, or
 * written by programs: the one in Ladin has an article on every tenth game.
 */
export const WIKIPEDIAS = ["en", "de", "fr", "ja", "es", "it", "ru", "zh", "pt", "pl", "ko", "nl", "uk", "sv"];

/** Their terms forbid their scores, ids and links in another game site, also when someone else passes them on. */
const NEVER = /(?:open|meta)critic\./i;

/** Links end up in href attributes, so only web addresses are kept. */
export function isAllowedUrl(url: string): boolean {
  return /^https?:\/\/[^\s"<>]+$/i.test(url) && URL.canParse(url) && !NEVER.test(url);
}

/** The best Wikipedia article of those given. */
export function pickWikipedia(urls: string[]): { language: string; url: string } | null {
  for (const language of WIKIPEDIAS) {
    const url = urls.find((candidate) => candidate.startsWith(`https://${language}.wikipedia.org/wiki/`));
    if (url) return { language, url };
  }
  return null;
}

/**
 * Wikis on Fandom about dubbing, logos or everything on a console. Such a page
 * says little about the game, and hides the game's own wiki when there is one.
 */
const GENERAL_WIKIS = new Set([
  "gamicus", "nintendo", "doblaje", "dubbnings", "norske-dubber", "video-games", "video-game-databank", "apple", "logos",
  "realarcadeapedia", "arcade", "newgrounds", "intellivision", "disney", "gamecube", "bootleggames", "tropedia", "atari", "sega",
  "capcom", "snk",
]);

/** "darksouls:Bonfire" is a page of darksouls.fandom.com, and "de.darksouls:Leuchtfeuer" one in German. Empty for a general wiki. */
function fandomUrl(id: string): string {
  const [, language, wiki, page] = /^(?:([a-z-]{2,7})\.)?([^.:]+):(.+)$/.exec(id) ?? [];
  return wiki && !GENERAL_WIKIS.has(wiki) ? `https://${wiki}.fandom.com/${language ? `${language}/` : ""}wiki/${page}` : "";
}

export interface NamedLink {
  name: string;
  url: string;
}

/** What Wikidata adds to the links a game has: sites that aren't among them yet. */
export function linksToAdd(
  found: { kind: string; url: string }[],
  known: { websites: { type: string; url: string }[]; stores: { url: string }[] },
): NamedLink[] {
  const hosts = [...known.websites, ...known.stores].flatMap(({ url }) => (URL.canParse(url) ? [new URL(url).hostname] : []));
  const hasOfficial = known.websites.some(({ type }) => type === "Official Website");
  const links: NamedLink[] = [];
  const wikipedia = found.find((link) => link.kind.startsWith("wikipedia-"));
  if (wikipedia && !hosts.some((host) => /(^|\.)wikipedia\.org$/.test(host))) {
    const language = wikipedia.kind.slice("wikipedia-".length);
    links.push({
      name: language === "en" ? "Wikipedia" : both(`Wikipedia in ${LANGUAGE_NAMES.of(language)}`, `Wikipedia auf ${LANGUAGE_NAMES.of(language)}`),
      url: wikipedia.url,
    });
  }
  const kinds = new Map(LINK_KINDS.map((entry) => [entry.kind, entry]));
  for (const { kind, name, site } of kinds.values()) {
    const link = found.find((candidate) => candidate.kind === kind);
    if (!link || (kind === "official" ? hasOfficial : hosts.some((host) => site!.test(host)))) continue;
    links.push({ name: said("link", name), url: link.url });
  }
  return links;
}

const LANGUAGE_NAMES = new Intl.DisplayNames(LANGUAGE, { type: "language" });
