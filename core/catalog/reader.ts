import type { Queryable } from "../db/client.ts";
import { LANGUAGE } from "../language.ts";
import { allSaid } from "./said.ts";

/** Which languages and age ratings a game has. Nobody's own language is known in here. */
export interface Offered {
  languages: Language[];
  ratings: Rating[];
}

export interface Language {
  /** "German", "Portuguese (Brazil)" */
  name: string;
  locale: string;
  voices: boolean;
  /** Written words: menus, subtitles or both. */
  texts: boolean;
}

export interface Rating {
  /** "USK", "PEGI" */
  board: string;
  /** What stands on the box: "16", "M" */
  sign: string;
  /** From which age, 0 for everybody, and null where the board names none. */
  from: number | null;
}

/** What of that concerns one reader. */
export interface ForReader {
  /** Their own, or the one that is known, or that theirs is missing. Null when no language of the game is known. */
  language: { name: string; voices: boolean; texts: boolean } | { missing: string } | null;
  rating: Rating | null;
}

/** The letters that boards use in place of an age, with the age that each board explains them with. */
const AGE_OF = new Map(Object.entries({
  "ESRB EC": 0, "ESRB E": 0, "ESRB E10+": 10, "ESRB T": 13, "ESRB M": 17, "ESRB AO": 18,
  "CERO A": 0, "CERO B": 12, "CERO C": 15, "CERO D": 17, "CERO Z": 18,
  "GRAC ALL": 0, "CLASS_IND L": 0, "ACB G": 0, "ACB M": 15,
}));
/** Not rated yet, or not allowed to be sold in Australia. Neither says for whom a game is. */
const NO_RATING = ["RP", "TESTING", "RC"];

/** Who rates games where. Everywhere else it's PEGI, or nobody whom IGDB knows. */
const BOARD_OF = new Map(Object.entries({
  US: "ESRB", CA: "ESRB", MX: "ESRB", DE: "USK", JP: "CERO", KR: "GRAC", BR: "CLASS_IND", AU: "ACB", NZ: "ACB",
}));
/** Whose rating stands in where the reader's own board hasn't rated the game: those with the most games first. */
const NEXT_BEST = ["PEGI", "ESRB", "USK", "ACB", "CLASS_IND", "GRAC", "CERO"];

export async function readOffered(sql: Queryable, entries: number[]): Promise<Offered> {
  const [languages, ratings] = await Promise.all([
    sql<Language[]>`
      select t.name, t.details->>'locale' as locale, bool_or(said.spoken) as voices, bool_or(not said.spoken) as texts
      from games g cross join lateral (
        select true as spoken, unnest(g.voice_language_ids) as id
        union all
        select false, unnest(g.subtitle_language_ids || g.interface_language_ids)
      ) said join terms t on t.kind = 'language' and t.id = said.id
      where g.id = any(${entries}::int[]) and t.details->>'locale' is not null
      group by t.id, t.name, t.details->>'locale' order by t.name`,
    sql<{ board: string; sign: string }[]>`
      -- The game's own rating comes before that of a port, and the strictest first where a board has two.
      select board.name as board, rating.name as sign
      from unnest(${entries}::int[]) with ordinality entry(id, place) join games g on g.id = entry.id, unnest(g.age_rating_ids) said
      join terms rating on rating.kind = 'age-rating' and rating.id = said
      join terms board on board.kind = 'age-board' and board.id = (rating.details->>'organization')::int
      order by entry.place, rating.id desc`,
  ]);
  return { languages: allSaid("language", languages), ratings: ratings.filter(({ sign }) => !NO_RATING.includes(sign)).map(({ board, sign }) => ({ board, sign, from: ageOf(board, sign) })) };
}

/** "MA 15+" is 15, and an American "M" is 17. Null for a sign that names no age. */
export function ageOf(board: string, sign: string): number | null {
  if (NO_RATING.includes(sign)) return null;
  const age = AGE_OF.get(`${board} ${sign}`) ?? /\d+/.exec(sign)?.[0];
  return age === undefined ? null : Number(age);
}

/** `accepts` is the header in which a browser says which languages its owner reads. */
export function forReader({ languages, ratings }: Offered, accepts: string | null): ForReader {
  const locales = readLocales(accepts);
  const board = BOARD_OF.get(regionOf(locales)) ?? "PEGI";
  return {
    language: languages.length === 0 ? null : findLanguage(languages, locales[0]!),
    rating: [board, ...NEXT_BEST].flatMap((name) => ratings.find((rating) => rating.board === name) ?? [])[0] ?? null,
  };
}

/**
 * With fewer languages a list is unfinished rather than a game without the
 * others. Of the well-known games with a German age rating 4 in 100 lack German
 * on a list this long, and 97 in 100 on a shorter one.
 */
const WHOLE_LIST = 3;

function findLanguage(languages: Language[], reader: Intl.Locale): NonNullable<ForReader["language"]> {
  const own = reader.maximize();
  const same = languages.filter(({ locale }) => {
    const other = new Intl.Locale(locale).maximize();
    return family(other) === family(own) && other.script === own.script;
  });
  const [first] = same;
  if (!first) {
    const known = languages.find(({ locale }) => locale.startsWith("en")) ?? languages[0];
    if (known && languages.length < WHOLE_LIST) return known;
    return { missing: new Intl.DisplayNames(LANGUAGE, { type: "language" }).of(reader.language) ?? reader.language };
  }
  const nearest = same.find(({ locale }) => new Intl.Locale(locale).region === own.region);
  return {
    // Whose Portuguese it is matters only to those who speak the other one.
    name: nearest ? nearest.name.replace(/ \(.*/, "") : first.name,
    voices: same.some(({ voices }) => voices),
    texts: same.some(({ texts }) => texts),
  };
}

/** IGDB has one Norwegian, and browsers name three. */
const family = ({ language }: Intl.Locale) => (["no", "nn"].includes(language) ? "nb" : language);

/** "de-DE,de;q=0.9,en;q=0.8", the most wanted first. Whoever says nothing reads the language of this page. */
function readLocales(accepts: string | null): Intl.Locale[] {
  const wanted = (accepts ?? "").slice(0, 200).split(",").flatMap((part) => {
    const [tag, ...rest] = part.trim().split(";");
    const share = Number(/q=([\d.]+)/.exec(rest.join(";"))?.[1] ?? 1);
    try {
      return tag && share > 0 ? [{ locale: new Intl.Locale(tag), share }] : [];
    } catch {
      return [];
    }
  });
  const locales = wanted.toSorted((a, b) => b.share - a.share).map(({ locale }) => locale);
  return locales.length > 0 ? locales : [new Intl.Locale("en-US")];
}

/** The first region that is named, and otherwise where most people speak the first language. */
const regionOf = (locales: Intl.Locale[]) => locales.find(({ region }) => region)?.region ?? locales[0]!.maximize().region ?? "";
