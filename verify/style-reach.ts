import { read } from "./files.ts";
import { importsOf } from "./imports.ts";

// Which rules of a stylesheet can reach which page, as far as names tell. The guard in guards/styles.ts asks it.

/** What a file names. A word that is put together, as in `score-${look}`, stands there as "score-*". */
interface Names {
  /** Stand in a `className`. */
  classes: Set<string>;
  /** Stand in any text at all, so a class that isn't there is drawn by nobody. */
  words: Set<string>;
  attributes: Set<string>;
}

export interface Page extends Names {
  file: string;
  /** The styles that come with it. */
  styles: Set<string>;
}

export interface Selector {
  /** Such as "app/account.css:228". */
  at: string;
  text: string;
}

const TEXT = /"([^"\n]*)"|'([^'\n]*)'|`([^`]*)`/g;
const COMMENTS = /\/\*[\s\S]*?\*\/|(?<=^|\s)\/\/.*/g;
/** Lines stay where they are. */
const withoutComments = (text: string) => text.replace(COMMENTS, (comment) => comment.replace(/[^\n]/g, " "));

/** From an opening bracket to the one that closes it. */
function inside(text: string, from: number): string {
  const [open, close] = [text[from], { "{": "}", "(": ")" }[text[from]!]];
  let depth = 0;
  for (let at = from; at < text.length; at += 1) {
    if (text[at] === open) depth += 1;
    else if (text[at] === close && (depth -= 1) === 0) return text.slice(from + 1, at);
  }
  return text.slice(from + 1);
}

function namesOf(file: string): Names {
  const text = withoutComments(read(file)).replace(/^(?:import\s(?:[^;"]*\sfrom\s)?|export\s[^;"]*\sfrom\s)"[^"\n]*";?$/gm, "");
  const names: Names = { classes: new Set(), words: new Set(), attributes: new Set() };
  const collect = (part: string, into: Set<string>) => {
    for (const match of part.matchAll(TEXT)) {
      for (const word of (match[1] ?? match[2] ?? match[3] ?? "").split(/\s+/)) {
        const [begin = "", rest] = word.split("${");
        if (rest === undefined) into.add(word);
        else if (begin) into.add(`${begin}*`);
        // What is chosen between: `a ${isOpen ? "b" : "c"}`.
        if (match[3]?.includes("${")) for (const [, inner = ""] of match[3].matchAll(/["']([^"']*)["']/g)) into.add(inner);
      }
    }
  };
  collect(text, names.words);
  for (const { index } of text.matchAll(/\bclass(?:Name|List)\b/g)) {
    const rest = text.slice(index, index + 2000);
    const block = /^className=\{/.test(rest) ? inside(rest, rest.indexOf("{")) : /^className="[^"]*"/.exec(rest)?.[0] ?? rest.split("\n", 1).join();
    collect(block, names.classes);
  }
  for (const [name] of text.matchAll(/\b(?:data|aria)-[a-z-]+/g)) names.attributes.add(name);
  // `element.dataset.isOpen` is data-is-open.
  for (const [, name = ""] of text.matchAll(/\bdataset\.(\w+)/g)) names.attributes.add(`data-${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`);
  return names;
}

/** All files that the browser gets with this one. What only the server has isn't among them, and styles bring others with `@import`. */
function comesWith(file: string): Set<string> {
  const all = new Set([file]);
  for (const one of all) {
    for (const next of importsOf().get(one) ?? []) if (!next.isType && next.file.startsWith("app/") && !next.file.includes(".server.")) all.add(next.file);
    if (one.endsWith(".css")) for (const [, name = ""] of read(one).matchAll(/@import "\.\/([^"]+)"/g)) all.add(one.replace(/[^/]+$/, name));
  }
  return all;
}

/** Every page with a look of its own, with what `root.tsx` brings to all of them. */
export function pagesOf(): { pages: Page[]; everywhere: Set<string> } {
  const root = comesWith("app/root.tsx");
  const known = new Map<string, Names>();
  const pages = [...importsOf().keys()].filter((file) => /^app\/routes\/[^/]+\.tsx$/.test(file)).map((file) => {
    const files = [...new Set([...root, ...comesWith(file)])];
    const page: Page = { file, styles: new Set(files.filter((one) => one.endsWith(".css"))), classes: new Set(), words: new Set(), attributes: new Set() };
    for (const one of files.filter((name) => /\.tsx?$/.test(name))) {
      const names = known.get(one) ?? namesOf(one);
      known.set(one, names);
      for (const kind of ["classes", "words", "attributes"] as const) for (const name of names[kind]) page[kind].add(name);
    }
    return page;
  });
  return { pages, everywhere: new Set([...root].filter((one) => one.endsWith(".css"))) };
}

/** Cuts at commas that stand in no bracket. */
function cut(text: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const letter of text) {
    if ("([".includes(letter)) depth += 1;
    if (")]".includes(letter)) depth -= 1;
    if (letter === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += letter;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}

/** Every selector of a stylesheet, with what it stands in. Steps of an animation and what stands in `@` are none. */
export function selectorsOf(file: string): Selector[] {
  const text = withoutComments(read(file));
  const found: Selector[] = [];
  let begins = 0;
  const open: { isSteps: boolean; around: string }[] = [];
  for (const { 0: sign, index } of text.matchAll(/[{};]/g)) {
    if (sign === "{") {
      const head = text.slice(begins, index);
      const words = head.trim();
      const line = text.slice(0, begins + head.indexOf(words)).split("\n").length;
      const outer = open.at(-1) ?? { isSteps: false, around: "" };
      const isSelector = !words.startsWith("@") && !outer.isSteps;
      if (isSelector) for (const one of cut(words)) found.push({ at: `${file}:${line}`, text: `${outer.around}${one}`.replace(/\s+/g, " ") });
      open.push({ isSteps: outer.isSteps || words.startsWith("@keyframes"), around: isSelector ? `${outer.around}:is(${words}) ` : outer.around });
    } else if (sign === "}") open.pop();
    begins = index + 1;
  }
  return found;
}

/** Whether all that a selector asks for passes. Of `:is(a, b)` one is enough, and what `:not(…)` leaves out asks for nothing. */
export function asksOnlyFor(selector: string, passes: (kind: "class" | "attribute", name: string) => boolean): boolean {
  let rest = selector;
  for (let bracket = /:(is|where|has|not|[\w-]+)\(/.exec(rest); bracket; bracket = /:(is|where|has|not|[\w-]+)\(/.exec(rest)) {
    const within = inside(rest, bracket.index + bracket[0].length - 1);
    if (["is", "where", "has"].includes(bracket[1]!) && !cut(within).some((one) => asksOnlyFor(one, passes))) return false;
    rest = rest.slice(0, bracket.index) + rest.slice(bracket.index + bracket[0].length + within.length + 1);
  }
  const attributes = [...rest.matchAll(/\[((?:data|aria)-[\w-]+)/g)].map(([, name = ""]) => name);
  const classes = [...rest.replace(/\[[^\]]*\]/g, "").matchAll(/\.([\w-]+)/g)].map(([, name = ""]) => name);
  return attributes.every((name) => passes("attribute", name)) && classes.every((name) => passes("class", name));
}

/** Also what is put together: "score-*" stands for "score-ring". */
const has = (names: Set<string>, name: string) => names.has(name) || [...name.matchAll(/[-_]/g)].some(({ index }) => names.has(`${name.slice(0, index + 1)}*`));
/** Whether something on this page can look like that. */
export const isReached = (page: Page, selector: string) => asksOnlyFor(selector, (kind, name) => (kind === "class" ? has(page.classes, name) : page.attributes.has(name)));
/** Whether something on this page may be meant, however its class is put together. */
export const mayBeMeant = (page: Page, selector: string) => asksOnlyFor(selector, (kind, name) => kind === "attribute" || has(page.words, name));
