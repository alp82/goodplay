import { normalizeName } from "../../core/catalog/names.ts";
import { LANGUAGE } from "../../core/language.ts";
import { ROUND_OF_WORDS, wordAt } from "../word-planet/words.ts";
import { RARE_NAMES } from "./rare-names.server.ts";
import { bareName, quality } from "./typed.ts";
import { WORDS } from "./words.ts";

/** What a trait is called on a German page that the sentence has no word for, or its English label where the list has a trait that nobody has named. */
const germanName = (address: string, label: string): string => WORDS.get(address)?.text ?? wordAt(address)?.text ?? RARE_NAMES.get(address) ?? label;

/** The same in the language of this page. `label` is what the list calls it. */
export const traitName = (address: string, label: string): string => (LANGUAGE === "de" ? germanName(address, label) : (WORDS.get(address)?.text ?? label.toLowerCase()));

/** All names of traits that somebody can type in German: what they are called and where they lie. */
export const NAMES: { address: string; name: string }[] = LANGUAGE !== "de" ? [] : [
  ...[...WORDS.values()].map(({ key, text }) => ({ address: key, name: text })),
  // The sentence has a shorter name for some.
  ...ROUND_OF_WORDS.filter(({ address, text }) => WORDS.get(address)?.text !== text).map(({ address, text }) => ({ address, name: text })),
  ...[...RARE_NAMES].map(([address, name]) => ({ address, name })),
];

/** The traits whose German name is or begins with what somebody has typed so far, the best match first. The text is in small letters. */
export function namedLike(text: string, count: number): { address: string; isExact: boolean }[] {
  const found = NAMES.map(({ address, name }) => ({ address, fits: quality(text, name.toLowerCase(), "") })).filter(({ fits }) => fits > 0).toSorted((a, b) => b.fits - a.fits);
  return [...new Map(found.toReversed().map((one) => [one.address, one])).values()].toReversed().slice(0, count).map(({ address, fits }) => ({ address, isExact: fits === 4 }));
}

const folded = (text: string): string => normalizeName(text.replaceAll("ß", "ss"));
/** Whoever has no ä on their keys types "ae". */
const spelledOut = (text: string): string => folded(text.toLowerCase().replaceAll("ä", "ae").replaceAll("ö", "oe").replaceAll("ü", "ue"));

/** By all ways to type a name. Of two traits with the same one, the first in the list has it: the broader one. */
const TYPED = new Map([bareName, String].flatMap((shortened) => NAMES.flatMap(({ address, name }) => [folded, spelledOut].map((spelled) => [spelled(shortened(name)), address] as const))).toReversed());

/** The trait that is called so in German, with or without the small words before it. None on an English page, where the list knows its own words. */
export const traitCalled = (text: string): string | null => TYPED.get(folded(text)) ?? null;

/** What a German search can be completed to. */
export const namesToComplete = (): string[] => [...new Set(NAMES.flatMap(({ name }) => [name.toLowerCase(), bareName(name)]))]
  .filter((text) => /^[\p{L}\d\s-]+$/u.test(text) && text.split(" ").length <= 3);
