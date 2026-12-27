import { aspectsAt, findAmong, findAspects, inEnglish, sentenceOf, understand, type Understood } from "../../core/feel/index.ts";
import { LANGUAGE } from "../../core/language.ts";
import { sql } from "../database.server";
import { AREA, areaOf } from "../feel/areas.ts";
import { germanReader } from "../feel/german.server.ts";
import { gamesNamed } from "../feel/named.server.ts";
import { namedLike, traitName } from "../feel/names.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import { LIKE, readTyped } from "../feel/typed.ts";
import { inOwnTitles } from "../titles.server.ts";
import type { Route } from "./+types/feel-suggest";

const SUGGESTED = 5;

/** Where a trait belongs: what the list calls its group, or in German the name of its area. */
function withinOf(address: string, within: string): string | null {
  if (LANGUAGE !== "de") return within;
  const area = areaOf(address);
  return area && AREA[area].name;
}

/** What the words that somebody types could mean: games, aspects, and a whole sentence. */
export async function loader({ url }: Route.LoaderArgs) {
  const text = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (text.length < 2) return { text, games: [], aspects: [], sentence: null };
  const reader = await germanReader();
  const english = reader && (await inEnglish(sql, text, reader));
  const among = findAmong(english ?? text);
  const own = namedLike(readTyped(text).text, SUGGESTED);
  const isOwn = own.some(({ isExact }) => isExact);
  const [{ games }, called, others, whole] = await Promise.all([
    gamesNamed(sql, text.replace(LIKE, "")),
    aspectsAt(sql, own.map(({ address }) => address)),
    // The list knows only English words, and takes others for misspelled ones.
    isOwn || english !== null ? [] : findAspects(sql, text, { count: SUGGESTED }),
    english !== null ? understand(sql, english, { isTranslated: true }) : own.length === 0 && (/[\s,]/.test(text) || among.platform || among.upcoming) ? understand(sql, text) : null,
  ]);
  // One German word that isn't the name of a trait. What is said against something keeps its direction only in a sentence.
  const isOne = english !== null && whole !== null && whole.more.length === 1 && [whole.like, whole.less, whole.never, whole.left].every((list) => list.length === 0);
  const inGerman = isOne ? whole.more : [];
  const aspects = [...called, ...[...others, ...inGerman].filter(({ address }) => !own.some((one) => one.address === address))].slice(0, SUGGESTED);
  return {
    text,
    games,
    // What a German word was read as is in English, and nobody typed that.
    aspects: aspects.map(({ address, label, within, matched, turn }) => ({ address, label: LANGUAGE === "de" ? traitName(address, label) : label, within: withinOf(address, within), matched: english === null ? matched : null, turn })),
    sentence: whole && own.length === 0 ? inOneSentence({ ...whole, like: await inOwnTitles(whole.like) }, await readPlatforms(), english !== null && !isOne ? 1 : 2) : null,
  };
}

/** Only for more than one thing. A single one stands among the others, but which games to look among is said nowhere else, and neither is what the words around it mean. */
function inOneSentence(whole: Understood, platforms: { slug: string; name: string }[], least: 1 | 2) {
  const { like, more, less, never, among, left } = whole;
  const said = sentenceOf(whole);
  const all = Object.values(among).every((filter) => filter === null);
  const platform = platforms.find(({ slug }) => slug === among.platform);
  const things = like.length + more.length + less.length + never.length;
  if ((all && things < (left.length > 0 ? 1 : least)) || (among.platform !== null && !platform)) return null;
  return {
    ...said,
    wishes: said.wishes.map(({ label, ...wish }) => ({ ...wish, label: traitName(wish.key, label) })),
    platform: platform?.name ?? null,
    /** The words that nothing fits. The rest of the sentence counts all the same. */
    left: left.flatMap((words) => words.split(" ")),
  };
}
