import { parseAst, type Plugin } from "vite";
import type { Language } from "../../core/language.ts";

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";

const childrenOf = (node: Node): Node[] => Object.values(node).flatMap((value) => (Array.isArray(value) ? value : [value]).filter(isNode));
const parse = (code: string, file: string): Node => parseAst(code, { lang: file.endsWith("x") ? "tsx" : "ts" }) as unknown as Node;

/** Whether a file has texts in both languages. Something else can be called "both" as well. */
export const saysBoth = (code: string): boolean => code.includes("both(") && code.includes("language.ts");

/** The same for lists with a name in both languages: "hope / Hoffnung". */
export const saysNames = (code: string): boolean => code.includes("named(") && code.includes("language.ts");

/** The German name behind an English one, up to the next entry. */
const GERMAN_NAME = / \/ [^|;`"]*?(?= \||[;`"])/g;

/** Every `both(…)` in a file, with its two texts. */
export function bothIn(code: string, file = "a.tsx"): { call: Node; texts: [en: Node, de: Node] }[] {
  const found: { call: Node; texts: [en: Node, de: Node] }[] = [];
  let isInside = false;
  const look = (node: Node): void => {
    if (node.type === "CallExpression" && (node.callee as Node).type === "Identifier" && (node.callee as Node).name === "both") {
      const texts = node.arguments as Node[];
      if (texts.length !== 2) throw new Error(`both() takes the English text and the German one, in ${file}`);
      if (isInside) throw new Error(`A both() stands inside of another one, in ${file}. Only the outer one is cut, so take the inner one out`);
      found.push({ call: node, texts: [texts[0]!, texts[1]!] });
      isInside = true;
      texts.forEach(look);
      isInside = false;
      return;
    }
    childrenOf(node).forEach(look);
  };
  look(parse(code, file));
  return found;
}

/** Keeps one language of a file. The lines stay where they are, so that an error names the right one. */
export function cut(code: string, language: Language, file?: string): string {
  let [out, at] = ["", 0];
  for (const { call, texts } of bothIn(code, file).toSorted((a, b) => a.call.start - b.call.start)) {
    const text = texts[language === "en" ? 0 : 1];
    const lines = (from: number, to: number) => code.slice(from, to).replace(/[^\n]/g, "");
    // The lines stay inside of the brackets. Outside of them a "return" before the call, or an "as" behind it, would stand alone.
    out += `${code.slice(at, call.start)}(${lines(call.start, text.start)}${code.slice(text.start, text.end)}${lines(text.end, call.end)})`;
    at = call.end;
  }
  return out + code.slice(at);
}

/** The lists of `named(…)` with only their English names. */
export function withoutGermanNames(code: string, file = "a.ts"): string {
  let [out, at] = ["", 0];
  const look = (node: Node): void => {
    if (node.type === "CallExpression" && (node.callee as Node).type === "Identifier" && (node.callee as Node).name === "named") {
      out += code.slice(at, node.start) + code.slice(node.start, node.end).replace(GERMAN_NAME, "");
      at = node.end;
      return;
    }
    childrenOf(node).forEach(look);
  };
  look(parse(code, file));
  return out + code.slice(at);
}

/** Makes a build of one language: its texts only, and the language itself as something fixed. Without this the browser would get all texts twice. */
export const oneLanguage = (language: Language): Plugin => ({
  name: "one-language",
  enforce: "pre",
  transform(code, id) {
    const file = id.split("?")[0]!;
    if (!/\.tsx?$/.test(file) || file.includes("/node_modules/")) return null;
    if (file.endsWith("/core/language.ts")) return { code: code.replace("process.env.GOODPLAY_LANGUAGE", JSON.stringify(language)), map: null };
    const own = saysBoth(code) ? cut(code, language, file) : code;
    const said = language === "en" && saysNames(own) ? withoutGermanNames(own, file) : own;
    return said === code ? null : { code: said, map: null };
  },
});
