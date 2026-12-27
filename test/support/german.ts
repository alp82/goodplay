import { WORDS } from "../../app/feel/words.ts";
import { LOOK } from "../../app/word-planet/groups.ts";
import { LANDS, ROUND_OF_WORDS } from "../../app/word-planet/words.ts";

/** What by feel is about has no German yet: its words, its groups, and the letters on its planet. */
const FEELS = new Set([...[...WORDS.values()].map(({ text }) => text), ...ROUND_OF_WORDS.map(({ text }) => text), ...LANDS.map(({ name }) => name), ...Object.values(LOOK).map(({ name }) => name)].map((text) => text.toLowerCase()));
/** People who play say these in German too, and the rest are names. */
const SAME = new Set([
  "Deutsch", "English", "GoodPlay", "Steam", "Wikipedia", "Wikidata", "IGDB.com", "GoodWatch", "alperortac", "Fandom", "PCGamingWiki", "StrategyWiki", "Humble Store", "GamesRadar+", "IGN", "Google", "Discord",
  "Computer", "Genre", "Genres", "Name", "Publisher", "Remaster", "Add-ons", "Story", "Action", "Fantasy", "Horror", "Adventure", "Indie", "Arcade", "Shooter", "Simulation", "Sandbox", "Survival", "Thriller", "Drama", "Comedy", "Mystery", "Point-and-click", "Visual Novel", "Anna Example", "Some Street 1", "12345 Some Town", "Germany", "anna@goodplay.example",
].map((text) => text.toLowerCase()));

/**
 * Whether a text may be the same on the English and on the German page: a name
 * from the catalog, one of the words above, or a list of them. "Horror (4)" has
 * a number behind the name, and "TI" are the first letters of a missing cover.
 */
export const mayBeSame = (names: ReadonlySet<string>) => (text: string): boolean => {
  const bare = text.replace(/ - GoodPlay$/, "").replace(/ \(\d+\)$/, "").replace(/^, /, "");
  const known = (one: string) => names.has(one) || FEELS.has(one.toLowerCase()) || SAME.has(one.toLowerCase());
  return known(bare) || /^\p{Lu}{1,3}$/u.test(bare) || /^https?:\/\//.test(bare) || bare.split(/, /).every((one) => known(one) || /^\d{4}$/.test(one));
};

/** An address of the English site on the German one. */
export const inGerman = (path: string): string => `/de${path.replace(/^\/(?=$|\?)/, "")}`;
