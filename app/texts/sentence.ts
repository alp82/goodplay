import type { Amount } from "../feel/query.ts";
import { both } from "../../core/language.ts";
/** What says by itself how it goes with a game, "in Japan" or "erzählt in Chats", and what is a sentence of its own. "Ohne" would need another ending there, or make no sense. */
const PHRASE = /^(?:in|im|an|am|auf|aus|als|mit|bei|für|zum|zur|nach|unter|über|vor|von|vom|durch|zwischen|hinter|ohne|wie|erzählt|voller|unterwegs|gestrandet|schräg|senkrecht|ganz|fast|alles|einer|jeder|jemand|etwas|der Letzte|früher|nah) /;
const isPhrase = (text: string): boolean => PHRASE.test(`${text} `) || (!text.includes(",") && / (?:\p{Ll}+n|auf|ein|nebenbei)$/u.test(text));

/** The small word before something that no game should have. Of a ship there is no more or less. */
export const notSo = both((_text: string) => "not", (text) => (isPhrase(text) ? "nicht" : "ohne"));
/** The small words before a word: "no fear", "hardly any fear", "a lot of fear". The German ones stand before every word as it is. */
export const LEAD: Record<"plain" | "compared" | "onePlain" | "oneCompared", Record<Amount, string>> = both({
  plain: { never: "no", less: "hardly any", more: "", lots: "a lot of" },
  compared: { never: "no", less: "less", more: "more", lots: "a lot more" },
  onePlain: { never: "not", less: "hardly", more: "", lots: "all about" },
  oneCompared: { never: "not", less: "less of", more: "more of", lots: "a lot more of" },
}, {
  plain: { never: "ohne", less: "kaum", more: "", lots: "jede Menge" },
  compared: { never: "ohne", less: "weniger", more: "mehr", lots: "viel mehr" },
  onePlain: { never: "ohne", less: "kaum", more: "", lots: "jede Menge" },
  oneCompared: { never: "ohne", less: "weniger", more: "mehr", lots: "viel mehr" },
});
/** A word behind its small one. Only "ohne" changes something: "trockener Humor", and "ohne trockenen Humor". */
export const behind = both((_lead: string, word: string) => word, (lead, word) => (lead === "ohne" ? word.replace(/^(\p{Ll}+)er (?=\p{Lu})/u, "$1en ") : word));
export const withIt = both("with", "dazu");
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