import { both, LANGUAGE } from "../../core/language.ts";

/** What stands before a word that somebody types, and what is meant by it. */
const AGAINST = both(/^(no|not|never|without|less|fewer|little)\s+/i, /^(ohne|keine?[nmrs]?|nicht|nie|weniger|wenig|kaum|bloß nicht)\s+/i);
const A_LITTLE = both(/less|fewer|little/, /wenig|kaum/);
const FILLERS = both(/^(?:more|a lot of|lots of|with|something|very|an?|the)\s+/i, /^(?:mehr|viele?|jede menge|etwas|was|sehr|mit|eine?[nmrs]?|der|die|das|den|dem)\s+/i);
/** "Like Zelda" names a game. */
export const LIKE = both(/^(?:something |games? )?like /i, /^(?:etwas |was |spiele? )?wie /i);
/** What stands before the word that somebody would type first: "drones" in "with drones". */
const BEFORE = both(
  /^(?:in|on|at|as|with|by|among|under|for|inside|to|a|an|the)\s+(?:an?|the)?\s*/,
  /^(?:(?:in|im|an|am|auf|als|mit|bei|für|zum|zur|nach|aus|unter|über|vor|durch|zwischen|ohne|erzählt (?:in|durch|über))\s+)?(?:(?:eine[nmrs]?|ein|der|die|das|den|dem|deine[mnrs]?|eigene[mnrs]?)\s+)?/,
);

export interface Typed {
  text: string;
  /** Whoever types "no war" wants none of it. */
  against: "less" | "never" | null;
}

export function readTyped(typed: string): Typed {
  const against = AGAINST.exec(typed.trim())?.[1]?.toLowerCase();
  return { text: typed.trim().replace(AGAINST, "").replace(FILLERS, "").toLowerCase(), against: !against ? null : A_LITTLE.test(against) ? "less" : "never" };
}

/** A name without the small words before it. */
export const bareName = (name: string): string => name.toLowerCase().replace(BEFORE, "");

/** On a phone hardly anybody looks for ß, and some have no key for ä either. */
const simply = (text: string): string => (LANGUAGE === "de" ? text.replaceAll("ß", "ss").replace(/[ä]/g, "ae").replace(/[ö]/g, "oe").replace(/[ü]/g, "ue") : text);

/** How well a word fits to the typed letters, from 0 for not at all to 4 for the word itself. Both are in small letters. */
export function quality(asked: string, name: string, also: string): number {
  if (asked.length === 0) return 0;
  const [text, word] = [simply(asked), simply(name)];
  if (word === text || also.split(" ").includes(asked)) return 4;
  if (simply(bareName(name)).startsWith(text)) return 3;
  if (` ${word}`.includes(` ${text}`)) return 2.5;
  return ` ${also}`.includes(` ${asked}`) ? 2 : 0;
}
