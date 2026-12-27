import { parseAst, type Plugin } from "vite";
import type { Language } from "../../core/language.ts";

interface Node {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}
const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";

/** Every `both(…)` in a file, with its two texts. */
export function bothIn(code: string): { call: Node; texts: [en: Node, de: Node] }[] {
  const found: { call: Node; texts: [en: Node, de: Node] }[] = [];
  const look = (node: Node): void => {
    if (node.type === "CallExpression" && (node.callee as Node).type === "Identifier" && (node.callee as Node).name === "both") {
      const texts = node.arguments as Node[];
      if (texts.length !== 2) throw new Error("both() takes the English text and the German one");
      found.push({ call: node, texts: [texts[0]!, texts[1]!] });
      return;
    }
    for (const value of Object.values(node)) for (const child of Array.isArray(value) ? value : [value]) if (isNode(child)) look(child);
  };
  look(parseAst(code, { lang: "tsx" }) as unknown as Node);
  return found;
}

/** Keeps one language of a file. The lines stay where they are, so that an error names the right one. */
export function cut(code: string, language: Language): string {
  let [out, at] = ["", 0];
  for (const { call, texts } of bothIn(code).toSorted((a, b) => a.call.start - b.call.start)) {
    const text = texts[language === "en" ? 0 : 1];
    const lines = (from: number, to: number) => code.slice(from, to).replace(/[^\n]/g, "");
    out += `${code.slice(at, call.start)}${lines(call.start, text.start)}(${code.slice(text.start, text.end)})${lines(text.end, call.end)}`;
    at = call.end;
  }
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
    return code.includes("both(") && code.includes("language.ts") ? { code: cut(code, language), map: null } : null;
  },
});
