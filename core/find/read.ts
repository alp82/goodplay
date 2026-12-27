import { normalizeName } from "../catalog/names.ts";
import type { Within } from "../catalog/filter.ts";
import { knownBy } from "../catalog/search.ts";
import type { Database } from "../db/client.ts";
import { aspectsAt, findAmongFew, type Understood, understand } from "../feel/index.ts";
import { type Genre, genresIn } from "./genres.ts";

/** What a text means beside being a part of names. */
export interface Reading {
  /** Company, a platform and years. Null when it says nothing about them. */
  within: Within | null;
  /** What games have to be, or null when no word means anything. */
  wishes: Pick<Understood, "like" | "more" | "less" | "never"> | null;
  /** Something should be like the games it names. */
  isAlike: boolean;
  /** IGDB's genres and themes, when they say all of it. They hold for games without a fingerprint too, and where nobody has judged any. */
  genres: Genre[];
  /** The words that have to stand in a name. */
  words: string;
}

/** Finds the trait that is called just like a text in the language of the page, by its address. */
export type Called = (text: string) => string | null;
const NOBODY: Understood = { like: [], called: [], more: [], less: [], never: [], among: { play: null, platform: null, from: null, to: null }, left: [] };

const NOTHING: Reading = { within: null, wishes: null, isAlike: false, genres: [], words: "" };

/** Several words in the name of a game that so many people know are that name: "Mario Kart Wii" says nothing about a console. */
const KNOWN = 50;
/** A single word that means something is a name only when so many know a game called just so: "Journey" and "Control", but not "Horror" or "Golf". */
const FAMOUS = 300;
/** A single other word for something is a name when so many know a game with it: "witcher" also says that somebody hunts monsters, and hardly anybody means that. */
const FAR_MORE_FAMOUS = 4000;
/** People say this of many games, and one of them is called so. */
const ALSO_A_KIND = "cyberpunk";
/** Who names the place where they play has said how many they are. */
const PLAY_WORDS = /^(?:online|co ?op|couch|sofa|split ?screen|local|multiplayer|on one screen)$/;
const COMPANY = /^(?:together\.|good_for\.couch)/;

/** A name in German says nothing to `understand`, which reads English. */
async function meaningOf(sql: Database, text: string, traitCalled: Called = () => null): Promise<Understood> {
  const address = traitCalled(text);
  const [named] = address === null ? [] : await aspectsAt(sql, [address]);
  return named ? { ...NOBODY, more: [{ ...named, degree: null }] } : understand(sql, text);
}

/** Reads a search. Whatever it finds in the words, they can be a name as well. */
export async function readText(sql: Database, text: string, year?: number, traitCalled?: Called): Promise<Reading> {
  const whole = normalizeName(text);
  if (whole === "") return NOTHING;
  const { rest, ...among } = findAmongFew(text, year);
  const understood = await meaningOf(sql, rest, traitCalled);
  const { like, called, more, less, never, left } = understood;
  const within: Within = { ...among, play: among.play ?? understood.among.play };
  const isSaid = Object.values(within).some((said) => said !== null);
  const isAlike = like.length > called.length;
  const wished = { more: more.filter(notSaidBy(within)), less, never };
  const wishes = wished.more.length + less.length + never.length;
  const genres = isAlike || less.length + never.length > 0 ? [] : genresIn(rest);
  if (!isSaid && !isAlike && wishes + genres.length === 0) return NOTHING;
  const isGenre = wishes === 0 && genres.length > 0;
  const names = isGenre ? [] : [...called, ...left.filter((word) => !within.play || !PLAY_WORDS.test(normalizeName(word)))];
  // One thing with a name of its own, such as "open world" or "Super Nintendo", is that thing.
  const things = (isGenre ? genres.length : wishes) + names.length + (isSaid ? 1 : 0);
  if (await isName(sql, whole, things)) return NOTHING;
  if (things === 1 && (await isKnownWord(sql, more[0]))) return NOTHING;
  return {
    within: isSaid ? within : null, isAlike,
    wishes: isAlike || wishes > 0 ? { like: isAlike ? like : [], ...wished } : null,
    genres,
    words: isAlike ? "" : normalizeName(names.join(" ")),
  };
}

/** Whether a text that could mean several things is the name of a game that people know. */
async function isName(sql: Database, whole: string, things: number): Promise<boolean> {
  const known = await knownBy(sql, whole);
  return (known.whole ?? 0) >= FAMOUS || (things > 1 && whole.includes(" ") && (known.inside ?? 0) >= KNOWN);
}

/** Whether another word for something is far better known from the name of a game. */
const isKnownWord = async (sql: Database, only: Understood["more"][number] | undefined): Promise<boolean> =>
  Boolean(only?.matched) && only?.matched !== ALSO_A_KIND && ((await knownBy(sql, only?.matched ?? "")).inside ?? 0) >= FAR_MORE_FAMOUS;

const notSaidBy = ({ play }: Within) => ({ address }: { address: string }): boolean => play === null || !COMPANY.test(address);

/** So many words at most name a platform, years or company: "on the Super Nintendo Entertainment System". */
const MOST_SAID = 6;
const KINDS = { play: ["play"], platform: ["platform"], years: ["from", "to", "upcoming"] } as const;
/** What stands before them and means nothing without them. */
const BEFORE = /(?:^|\s)(?:on|for|from|in|with|the|an?|my|our)$/i;

/** A text without the words for company, a platform or years. */
export function withoutSaid(text: string, within: Within): { play?: string; platform?: string; years?: string } {
  const words = text.split(/\s+/).filter(Boolean);
  const cuts = Array.from({ length: Math.min(MOST_SAID, words.length) }, (_, less) => less + 1).flatMap((count) => Array.from({ length: words.length - count + 1 }, (_, from) => ({ from, count, says: findAmongFew(words.slice(from, from + count).join(" ")) })));
  return Object.fromEntries(Object.entries(KINDS).flatMap(([kind, names]) => {
    if (names.every((name) => within[name] == null)) return [];
    const own: readonly string[] = names;
    const saying = cuts.filter(({ says }) => Object.entries(says).every(([name, said]) => name === "rest" || (own.includes(name) ? said === within[name as keyof Within] : said === null)));
    // All of its words, when they say nothing else, and otherwise as few as can say it.
    const cut = saying.findLast(({ says }) => says.rest === "") ?? saying[0];
    if (!cut) return [];
    const before = words.slice(0, cut.from).join(" ").replace(BEFORE, "").replace(BEFORE, "");
    return [[kind, [before, ...words.slice(cut.from + cut.count)].filter(Boolean).join(" ")]];
  }));
}
