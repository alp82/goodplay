import { aspectsAt, findAmong, findAspects, sentenceOf, understand, type Understood } from "../../core/feel/index.ts";
import { LANGUAGE } from "../../core/language.ts";
import { sql } from "../database.server";
import { AREA, areaOf } from "../feel/areas.ts";
import { gamesNamed } from "../feel/named.server.ts";
import { namedLike, traitName } from "../feel/names.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import { LIKE, readTyped } from "../feel/typed.ts";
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
  const among = findAmong(text);
  const own = namedLike(readTyped(text).text, SUGGESTED);
  const isOwn = own.some(({ isExact }) => isExact);
  const [{ games }, called, others, whole] = await Promise.all([
    gamesNamed(sql, text.replace(LIKE, "")),
    aspectsAt(sql, own.map(({ address }) => address)),
    // The list knows only English words, and takes others for misspelled ones.
    isOwn ? [] : findAspects(sql, text, { count: SUGGESTED }),
    own.length === 0 && (/[\s,]/.test(text) || among.platform || among.upcoming) ? understand(sql, text) : null,
  ]);
  const aspects = [...called, ...others.filter(({ address }) => !own.some((one) => one.address === address))].slice(0, SUGGESTED);
  return {
    text,
    games,
    aspects: aspects.map(({ address, label, within, matched, turn }) => ({ address, label: LANGUAGE === "de" ? traitName(address, label) : label, within: withinOf(address, within), matched, turn })),
    sentence: whole && inOneSentence(whole, await readPlatforms()),
  };
}

/** Only for more than one thing. A single one stands among the others, but which games to look among is said nowhere else, and neither is what the words around it mean. */
function inOneSentence(whole: Understood, platforms: { slug: string; name: string }[]) {
  const { like, more, less, never, among, left } = whole;
  const said = sentenceOf(whole);
  const all = Object.values(among).every((filter) => filter === null);
  const platform = platforms.find(({ slug }) => slug === among.platform);
  const things = like.length + more.length + less.length + never.length;
  if ((all && things < (left.length > 0 ? 1 : 2)) || (among.platform !== null && !platform)) return null;
  return {
    ...said,
    wishes: said.wishes.map(({ label, ...wish }) => ({ ...wish, label: traitName(wish.key, label) })),
    platform: platform?.name ?? null,
    /** The words that nothing fits. The rest of the sentence counts all the same. */
    left: left.flatMap((words) => words.split(" ")),
  };
}
