import { findAmong, type FoundAspect, findAspects, understand, type Understood } from "../../core/feel/index.ts";
import { sql } from "../database.server";
import { gamesNamed } from "../feel/named.server.ts";
import { readPlatforms } from "../feel/platforms.server.ts";
import type { Amount } from "../feel/query.ts";
import type { Route } from "./+types/feel-suggest";

/** What the words that somebody types could mean: games, aspects, and a whole sentence. */
export async function loader({ url }: Route.LoaderArgs) {
  const text = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (text.length < 2) return { text, games: [], aspects: [], sentence: null };
  const [{ games }, aspects, whole] = await Promise.all([
    gamesNamed(sql, text.replace(/^(?:something |games? )?like /i, "")),
    findAspects(sql, text, { count: 5 }),
    /[\s,]/.test(text) || findAmong(text).platform ? understand(sql, text) : null,
  ]);
  return {
    text,
    games,
    aspects: aspects.map(({ address, label, within, matched, turn }) => ({ address, label, within, matched, turn })),
    sentence: whole && inOneSentence(whole, await readPlatforms()),
  };
}

/** Only for more than one thing. A single one stands among the others, but which games to look among is said nowhere else, and neither is what the words around it mean. */
function inOneSentence({ like, more, less, never, among, left }: Understood, platforms: { slug: string; name: string }[]) {
  const all = among.platform === null && among.from === null && among.to === null;
  const platform = platforms.find(({ slug }) => slug === among.platform);
  const things = like.length + more.length + less.length + never.length;
  if ((all && things < (left.length > 0 ? 1 : 2)) || (among.platform !== null && !platform)) return null;
  const wish = (amount: Amount) => ({ address, label }: FoundAspect) => ({ key: address, label: label.toLowerCase(), amount });
  return {
    like: like.map(({ id, name }) => ({ id, name })),
    wishes: [
      ...more.map((aspect) => wish(aspect.degree === "lots" ? "lots" : "more")(aspect)),
      ...less.map(wish("less")),
      ...never.map(wish("never")),
    ],
    among,
    platform: platform?.name ?? null,
    /** The words that nothing fits. The rest of the sentence counts all the same. */
    left: left.flatMap((words) => words.split(" ")),
  };
}
