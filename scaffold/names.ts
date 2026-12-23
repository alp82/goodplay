import { ScaffoldError } from "./plan.ts";

/** One name in all the ways that files, code and tables spell it. */
export interface Names {
  /** coming-soon */
  kebab: string;
  /** coming_soon */
  snake: string;
  /** comingSoon */
  camel: string;
  /** ComingSoon */
  pascal: string;
  /** What people read: "Coming soon", or what was given. */
  title: string;
}

export function namesOf(name: string, title?: string): Names {
  // Tables are spelled with underscores, so people type them.
  const kebab = name.replaceAll("_", "-");
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(kebab)) throw new ScaffoldError(`"${name}" is no name. Use small letters with hyphens, such as coming-soon.`);
  const words = kebab.split("-");
  const pascal = words.map(capital).join("");
  return {
    kebab,
    snake: words.join("_"),
    camel: pascal[0]!.toLowerCase() + pascal.slice(1),
    pascal,
    title: title?.trim() || capital(words.join(" ")),
  };
}

function capital(word: string): string {
  return word[0]!.toUpperCase() + word.slice(1);
}

/** A name with a hyphen is a key only in quotes. */
export const keyOf = (kebab: string): string => (kebab.includes("-") ? JSON.stringify(kebab) : kebab);
