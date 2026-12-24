import { normalizeName } from "../catalog/names.ts";
import { saysNothing } from "../feel/index.ts";

/** One of IGDB's genres or themes, by its slug. */
export interface Genre {
  kind: "genre" | "theme";
  slug: string;
}

/** How people say them. What a fingerprint tells better, such as "action" or "drama", isn't here. */
const SAID: [kind: Genre["kind"], slug: string, words: string][] = [
  ["theme", "horror", "horror, scary, survival horror"], ["theme", "science-fiction", "science fiction, sci fi, scifi"], ["theme", "fantasy", "fantasy"], ["theme", "stealth", "stealth"],
  ["theme", "historical", "historical, history"], ["theme", "open-world", "open world"], ["theme", "sandbox", "sandbox"], ["theme", "survival", "survival"], ["theme", "educational", "educational"],
  ["genre", "puzzle", "puzzle, puzzles, puzzler, puzzlers"], ["genre", "strategy", "strategy, strategic"], ["genre", "role-playing-rpg", "rpg, rpgs, role playing, roleplaying"], ["genre", "shooter", "shooter, shooters"],
  ["genre", "platform", "platformer, platformers, jump and run"], ["genre", "sport", "sport, sports"], ["genre", "visual-novel", "visual novel, visual novels"], ["genre", "racing", "racing, racer"],
  ["genre", "point-and-click", "point and click"], ["genre", "fighting", "fighting, fighting game"], ["genre", "turn-based-strategy-tbs", "turn based strategy"], ["genre", "real-time-strategy-rts", "real time strategy, rts"],
  ["genre", "music", "music, rhythm"], ["genre", "pinball", "pinball"], ["genre", "moba", "moba"], ["genre", "quiz-trivia", "quiz, trivia"], ["genre", "adventure", "adventure, adventures"],
];
const genres = new Map(SAID.flatMap(([kind, slug, words]) => words.split(", ").map((said) => [said, { kind, slug }] as const)));
/** The words themselves, for whoever is still typing one. */
export const GENRE_WORDS: string[] = [...genres.keys()];
const LONGEST = Math.max(...[...genres.keys()].map((said) => said.split(" ").length));

/** The genres that a text consists of. None when it says anything else, because then they are only a part of the wish. */
export function genresIn(text: string): Genre[] {
  const words = normalizeName(text).split(" ").filter(Boolean);
  const found: Genre[] = [];
  for (let at = 0; at < words.length; ) {
    const [said] = Array.from({ length: LONGEST }, (_, index) => LONGEST - index).flatMap((count) => {
      const genre = genres.get(words.slice(at, at + count).join(" "));
      return genre ? [{ genre, count }] : [];
    });
    if (said) found.push(said.genre);
    else if (!saysNothing(words[at]!)) return [];
    at += said?.count ?? 1;
  }
  return found;
}
