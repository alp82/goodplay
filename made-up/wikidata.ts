import { madeUpAppId } from "./catalog.ts";

/** An item as Wikidata keeps it, with ids far above any real one. */
export interface MadeUpItem {
  item: string;
  version: number;
  labels: Record<string, string>;
  aliases?: Record<string, string[]>;
  /** The values of each property. The ones that lead to other items or to websites are written out. */
  claims: Record<string, (string | { value: string; number?: string; deprecated?: true })[]>;
  /** Scores that others gave, by the reviewer's item, and where somebody found them. */
  reviews?: { by: string; score: string; url?: string; statedIn?: string; deprecated?: true }[];
  /** The item of each award, and when it was given. */
  awards?: { award: string; date: string }[];
  /** Addresses of Wikipedia articles. */
  articles?: string[];
}

export const madeUpItemId = (number: number): string => `Q${9_000_000_000 + number}`;

/** Kinds that Wikidata puts below "video game", and one it doesn't. */
export const GAME_KINDS = ["Q7889", "Q209163", "Q16070115"];
const [GAME, EXPANSION] = GAME_KINDS as [string, string];
const SERIES = "Q7058673";

const igdb = (slug: string, number: number) => ({ value: slug, number: String(number) });

/** Every item is invented, and so is everything it says. The ids are those of the made-up catalog. */
export function madeUpItems(): MadeUpItem[] {
  return [
    {
      item: madeUpItemId(1), version: 100,
      labels: { en: "Ashfall Keep", de: "Aschenfeste", ja: "アッシュフォール・キープ", ko: "애시폴 킵", fr: "Ashfall Keep" },
      aliases: { en: ["The Long Winter Siege"] },
      claims: {
        P31: [GAME], P577: ["2018-10-04T00:00:00Z"], P5794: [igdb("ashfall-keep", 1)], P1733: [madeUpAppId(1)],
        P6337: ["Made-up:Ashfall_Keep"], P6262: ["gamicus:Ashfall_Keep", "made-up:Ashfall_Keep"], P4477: ["made-up-ashfall-keep"],
        // What must never get in: ids at OpenCritic and Metacritic.
        P2864: ["FORBIDDEN-1"], P1712: ["game/pc/FORBIDDEN-2"], P12054: ["FORBIDDEN-3"], P12078: ["FORBIDDEN-4"],
      },
      awards: [
        { award: "Q104117223", date: "2018-12-06T00:00:00Z" }, { award: "Q78762377", date: "2018-12-06T00:00:00Z" },
        { award: "Q16969671", date: "2019-04-04T00:00:00Z" },
        // What must never get in: a joke, and what another game of that name won long before.
        { award: "Q141957981", date: "2018-01-01T00:00:00Z" }, { award: "Q132559257", date: "2009-03-10T00:00:00Z" },
      ],
      articles: ["https://de.wikipedia.org/wiki/Made-up_Aschenfeste", "https://en.wikipedia.org/wiki/Made-up_Ashfall_Keep"],
    },
    {
      item: madeUpItemId(2), version: 100, labels: { en: "Ashfall Keep II: The Thaw", es: "Fortaleza de Ceniza II" },
      claims: {
        P31: [GAME], P577: ["2023-02-21T00:00:00Z"], P5794: [igdb("ashfall-keep-ii-the-thaw", 2)],
        P856: ["https://www.metacritic.com/game/FORBIDDEN-5"], P9075: ["Made-up:Ashfall_Keep_II"],
      },
      articles: ["https://ja.wikipedia.org/wiki/Made-up_Ashfall_Keep_II", "https://arz.wikipedia.org/wiki/Made-up"],
    },
    {
      // Without IGDB's number, as some statements are.
      item: madeUpItemId(4), version: 100, labels: { mul: "Ashfall Keep: The Hollow Crown", de: "Aschenfeste: Die hohle Krone" },
      claims: { P31: [EXPANSION], P5794: ["ashfall-keep-the-hollow-crown"] },
    },
    {
      // Only Steam's id leads to the game.
      item: madeUpItemId(10), version: 100, labels: { en: "Skerry Light", nl: "Het licht van Skerry" },
      claims: { P31: [GAME], P1733: [madeUpAppId(10)], P7294: ["https://made-up.itch.io/skerry-light"] },
    },
    {
      item: madeUpItemId(12), version: 100, labels: { en: "Tidelock", fr: "Tidelock (série)" },
      claims: { P31: [SERIES], P5794: [igdb("tidelock", 12)] },
    },
    {
      // Covers the game and its edition.
      item: madeUpItemId(16), version: 100, labels: { en: "Kart Kobolds", pl: "Koboldy na gokartach" },
      claims: { P31: [GAME], P5794: [igdb("kart-kobolds-deluxe", 17), igdb("kart-kobolds", 16), { ...igdb("kart-kobolds-2", 18), deprecated: true }] },
    },
    {
      item: madeUpItemId(27), version: 100, labels: { en: "Zeppelin Weather", de: "Luftschiffwetter" },
      claims: { P31: [GAME], P577: ["1999-03-01T00:00:00Z", "1998-11-20T00:00:00Z"] },
    },
    {
      item: madeUpItemId(99), version: 100, labels: { en: "A Game That Only This List Has" },
      claims: { P31: [GAME], P577: ["2001-01-01T00:00:00Z"] },
    },
  ];
}
