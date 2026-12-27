import { parseAst } from "vite";
import { bothIn } from "../app/texts/cut.ts";
import type { Language } from "../core/language.ts";
import { allFiles, read } from "./files.ts";
import { saying } from "./languages.ts";
import { childrenOf, lineOf, type Node } from "./syntax.ts";

/** Something that stands on a page, or is read out: a paragraph, a heading, a button, a label. */
export interface InterfaceText {
  file: string;
  line: number;
  text: string;
  language?: Language;
}

/** Elements that are part of the sentence around them. */
const INLINE = new Set(["a", "b", "strong", "em", "small", "span", "time", "Link", "Name", "br"]);
const SPOKEN = new Set(["aria-label", "title", "placeholder", "alt", "hint", "label"]);
/** What the program fills in: a number, a name. */
const FILLED_IN = "…";

const isBoth = (node: Node) => node.type === "CallExpression" && (node.callee as Node).name === "both";
const isWords = (node: Node) => node.type === "TemplateLiteral" || (node.type === "Literal" && typeof node.value === "string");

/** Every text of a component, a sentence with a link in it as one. */
export function textsIn(file: string, source = read(file), root?: Node): InterfaceText[] {
  const found: InterfaceText[] = [];
  const add = (node: Node, text: string) => {
    const clean = text.replace(/\s+/g, " ").trim();
    if (/\p{L}{2}/u.test(clean)) found.push({ file, line: lineOf(source, node.start), text: clean });
  };

  /** What a piece of JSX or an expression puts into the sentence. Of two ways it takes the longer one, and looks at the other by itself. */
  const say = (node: Node): string => {
    switch (node.type) {
      case "JSXText":
        return String(node.value).replace(/\s*\n\s*/g, " ");
      case "Literal":
        return typeof node.value === "string" ? node.value : typeof node.value === "number" ? String(node.value) : "";
      case "TemplateLiteral":
        return (node.quasis as { value: { cooked: string } }[]).map(({ value }) => value.cooked).join(FILLED_IN);
      case "JSXExpressionContainer":
      case "ParenthesizedExpression":
        return say(node.expression as Node);
      case "JSXEmptyExpression":
        return "";
      case "ConditionalExpression": {
        const ways = [node.consequent, node.alternate].map((way) => say(way as Node)).toSorted((a, b) => b.length - a.length);
        add(node, ways[1]!);
        look(node.test as Node);
        return ways[0]!;
      }
      case "LogicalExpression":
        look(node.left as Node);
        return say(node.right as Node);
      case "JSXFragment":
        return (node.children as Node[]).map(say).join("");
      case "JSXElement": {
        const name = String(((node.openingElement as Node).name as Node).name ?? "");
        look(node.openingElement as Node);
        if (INLINE.has(name)) return (node.children as Node[]).map(say).join("");
        look(node);
        return " ";
      }
      default:
        look(node);
        return FILLED_IN;
    }
  };

  const look = (node: Node): void => {
    if (node.type === "JSXElement" && ((node.openingElement as Node).name as Node).name === "style") return;
    if (node.type === "JSXElement" || node.type === "JSXFragment") {
      add(node, (node.children as Node[]).map(say).join(""));
      if (node.openingElement) look(node.openingElement as Node);
      return;
    }
    if (node.type === "JSXAttribute") {
      const value = node.value as Node | null;
      if (value && SPOKEN.has(String((node.name as Node).name))) add(node, say(value));
      else if (value) look(value);
      return;
    }
    // Both of its texts are looked at by themselves.
    if (isBoth(node)) return;
    if (root && isWords(node)) return add(node, say(node));
    for (const child of childrenOf(node)) look(child);
  };

  look(root ?? (parseAst(source, { lang: file.endsWith("x") ? "tsx" : "ts" }) as unknown as Node));
  return [...new Map(found.map((one) => [`${one.line} ${one.text}`, one])).values()];
}

/** The texts of a file in both languages, each by itself. */
export const bothTextsIn = (file: string, source = read(file)): InterfaceText[] =>
  bothIn(source, file).filter(({ call }) => !isDescription(source, call as Node)).flatMap(({ texts }) => texts.flatMap((text, at) => textsIn(file, source, text as Node).map((one) => ({ ...one, language: at === 0 ? "en" as const : "de" as const }))));

/** What a page is described with to a search engine stands on no page. */
const descriptions = new Set(allFiles().filter((file) => /^app\/.*\.tsx$/.test(file)).flatMap((file) => [...read(file).matchAll(/\bdescription=\{([^\n]*)/g)].flatMap(([, value]) => [...(value ?? "").matchAll(/\bsay\.(\w+)/g)].flatMap(([, name]) => name ?? []))));
const isDescription = (source: string, call: Node) => descriptions.has(/(?:^|\n)export const (\w+)[^\n]*$/.exec(source.slice(0, call.start))?.[1] ?? "");

/** What stands on the pages, in both languages, and what has no second one. */
export const allTexts = (): InterfaceText[] => [
  ...allFiles().filter((file) => /^app\/.*\.tsx$/.test(file)).flatMap((file) => textsIn(file)),
  ...saying().filter((file) => file.startsWith("app/") || file.startsWith("core/scoring/")).flatMap((file) => bothTextsIn(file)),
];
