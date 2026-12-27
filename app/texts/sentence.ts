import type { Amount } from "../feel/query.ts";
import { both } from "../../core/language.ts";
/** The small words before a word: "no fear", "hardly any fear", "a lot of fear". Of a ship there is no more or less. */
export const NOT = both("not", "ohne");
export const LEAD: Record<"plain" | "compared" | "onePlain" | "oneCompared", Record<Amount, string>> = both({
  plain: { never: "no", less: "hardly any", more: "", lots: "a lot of" },
  compared: { never: "no", less: "less", more: "more", lots: "a lot more" },
  onePlain: { never: "not", less: "hardly", more: "", lots: "all about" },
  oneCompared: { never: "not", less: "less of", more: "more of", lots: "a lot more of" },
}, {
  plain: { never: "ohne", less: "kaum", more: "", lots: "viel" },
  compared: { never: "ohne", less: "weniger", more: "mehr", lots: "viel mehr" },
  onePlain: { never: "ohne", less: "kaum", more: "", lots: "ganz viel" },
  oneCompared: { never: "ohne", less: "weniger", more: "mehr", lots: "viel mehr" },
});
export const withIt = both("with", "mit");
export const like = both((games: string, but: string) => `Like ${games}${but && `, but ${but}`}`, (games, but) => `Wie ${games}${but && `, aber ${but}`}`);
export const yearsSaid = both(
  (from: number | null, to: number | null) => (from === null ? to !== null && `until ${to}` : to === null ? `since ${from}` : from === to ? `of ${from}` : `from ${from} to ${to}`),
  (from, to) => (from === null ? to !== null && `bis ${to}` : to === null ? `seit ${from}` : from === to ? `aus ${from}` : `von ${from} bis ${to}`),
);
/** What a list is for: "for two online". */
export const playSaid = both((text: string) => text.toLowerCase(), (text) => `${text[0]!.toLowerCase()}${text.slice(1)}`);
export const upcoming = both("upcoming", "bald erscheinend");
export const forPlatform = both((platform: string) => `for ${platform}`, (platform) => `für ${platform}`);
export const yourTaste = both("Your taste", "Dein Geschmack");
export const backToSearch = both("Back to your search", "Zurück zur Suche");