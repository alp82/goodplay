import type { Level } from "../../core/taste/match.ts";
import type { Verdict } from "../../core/taste/verdicts.ts";
import type { Portrait, Why } from "./answers.server.ts";

/** What somebody can say about a game, in the order of the keys 1 to 4. */
export const SAYS: Record<Verdict, { text: string; icon: "heart" | "check" | "close" | "bookmark" }> = {
  loved: { text: "Loved it", icon: "heart" },
  fine: { text: "It was fine", icon: "check" },
  no: { text: "Not for me", icon: "close" },
  want: { text: "Want to play", icon: "bookmark" },
};

export const LEVEL_WORDS: Record<Level, string> = {
  made: "Made for you",
  yours: "Your kind of game",
  worth: "Worth a look",
  open: "Could go either way",
  hardly: "Probably not for you",
  unknown: "Hard to say",
};

const and = new Intl.ListFormat("en", { type: "conjunction" });
const capital = (text: string) => text && text[0]!.toUpperCase() + text.slice(1);

/** "Runs, triumph, like Celeste and Hades. But grind." Below a small cover there is only room for "Runs, like Celeste". */
export function whyText({ like, shared, but }: Why, short = false): string {
  const games = and.format(like.slice(0, short ? 1 : 2).map(({ name }) => name));
  const all = [...shared.slice(0, short ? 1 : undefined), ...(games ? [`like ${games}`] : [])].join(", ");
  const first = capital(all);
  return short ? first : [first, but[0] && `But ${but[0].word}`].filter(Boolean).join(". ");
}

/** "fear and secrets, but also coziness and one day at a time": what it has understood so far, in one breath. */
export function togetherText({ kinds }: Portrait): string | null {
  const said = kinds.flatMap(({ words }) => {
    const some = words.filter(({ out }) => !out).slice(0, kinds.length > 1 ? 2 : 3);
    return some.length > 0 ? [and.format(some.map(({ text }) => text))] : [];
  });
  return said.length > 0 ? said.slice(0, 2).join(", but also ") : null;
}

/** "One more game you loved": how many are missing before anything can be said. */
export const moreLovedText = (missing: number) => (missing === 1 ? "One more game you loved" : `${missing === 2 ? "Two more" : "Three"} games you loved`);

/** A word as the name of a taste: "Coziness", and "One more go" for “one more go”. */
export const tasteName = (word: string) => capital(word.replace(/^“(.+)”$/, "$1"));

/** "grind", "horses and grind, as in Elden Ring", or "grind and horses, as in Elden Ring": words with a game come last. */
export function butText(but: Why["but"]): string {
  const plain = but.filter(({ like }) => !like).map(({ word }) => word);
  const games = [...new Set(but.flatMap(({ like }) => like ?? []))];
  if (games.length > 1) return but.map(({ word, like }) => (like ? `${word}, as in ${like}` : word)).join("; and ");
  const shared = but.filter(({ like }) => like).map(({ word }) => word);
  return `${and.format([...plain, ...shared])}${games.length > 0 ? `, as in ${games[0]}` : ""}`;
}
