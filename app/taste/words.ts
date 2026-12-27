import type { Level } from "../../core/taste/match.ts";
import type { OwnWord } from "../../core/taste/verdicts.ts";
import type { Why } from "./answers.server.ts";
import { both, LANGUAGE } from "../../core/language.ts";

/** What somebody can say about a game: what they think of it, and where they are with it. The short one is for the row of five. */
export const SAYS = {
  loved: { text: both("Loved it", "Liebe ich"), icon: "heart" },
  fine: { text: both("It was fine", "War okay"), short: both("Fine", "Okay"), icon: "check" },
  no: { text: both("Not for me", "Nichts für mich"), icon: "close" },
  want: { text: both("Want to play", "Will ich spielen"), short: both("Want", "Will ich"), icon: "bookmark" },
  playing: { text: both("Playing", "Spiele ich"), icon: "play" },
  finished: { text: both("Finished", "Durchgespielt"), short: both("Finished", "Durch"), icon: "flag" },
  stopped: { text: both("Stopped", "Weggelegt"), icon: "pause" },
  played: { text: both("Played", "Gespielt"), icon: "controller" },
} as const satisfies Record<OwnWord, { text: string; short?: string; icon: string }>;
export const shortOf = (word: OwnWord): string => {
  const says: { text: string; short?: string } = SAYS[word];
  return says.short ?? says.text;
};

/** The games that somebody loved, wherever they lie together. */
export const YOU_LOVED = both("You loved", "Deine Lieblinge");

export const LEVEL_WORDS: Record<Level, string> = {
  made: both("Made for you", "Wie für dich gemacht"),
  yours: both("Your kind of game", "Genau dein Ding"),
  worth: both("Worth a look", "Einen Blick wert"),
  open: both("Could go either way", "Vielleicht was für dich"),
  hardly: both("Probably not for you", "Eher nichts für dich"),
  unknown: both("Hard to say", "Schwer zu sagen"),
};

const and = new Intl.ListFormat(LANGUAGE, { type: "conjunction" });
const capital = (text: string) => text && text[0]!.toUpperCase() + text.slice(1);

/** "Runs, triumph, like Celeste and Hades. But grind." Below a small cover there is only room for "Runs, like Celeste". */
export function whyText({ like, shared, but }: Why, short = false): string {
  const games = and.format(like.slice(0, short ? 1 : 2).map(({ name }) => name));
  const all = [...shared.slice(0, short ? 1 : undefined), ...(games ? [`${both("like", "wie")} ${games}`] : [])].join(", ");
  const first = capital(all);
  return short ? first : [first, but[0] && `${both("But", "Aber")} ${but[0].word}`].filter(Boolean).join(". ");
}

/** "One more game you loved": how many are missing before anything can be said. */
export const moreLovedText = (missing: number) => (missing === 1 ? both("One more game you loved", "Noch ein Spiel, das du liebst") : both(`${missing === 2 ? "Two more" : "Three"} games you loved`, `${missing === 2 ? "Noch zwei" : "Drei"} Spiele, die du liebst`));

/** A word as the name of a taste: "Coziness", and "One more go" for “one more go”. */
export const tasteName = (word: string) => capital(word.replace(/^[“„](.+)[”“]$/, "$1"));

/** "grind", "horses and grind, as in Elden Ring", or "grind and horses, as in Elden Ring": words with a game come last. */
export function butText(but: Why["but"]): string {
  const plain = but.filter(({ like }) => !like).map(({ word }) => word);
  const games = [...new Set(but.flatMap(({ like }) => like ?? []))];
  if (games.length > 1) return but.map(({ word, like }) => (like ? `${word}, ${both("as in", "wie in")} ${like}` : word)).join(both("; and ", "; und "));
  const shared = but.filter(({ like }) => like).map(({ word }) => word);
  return `${and.format([...plain, ...shared])}${games.length > 0 ? `, ${both("as in", "wie in")} ${games[0]}` : ""}`;
}
