import { bothIn, saysBoth } from "../app/texts/cut.ts";
import { allFiles, read } from "./files.ts";
import { childrenOf, type Node } from "./syntax.ts";

/** The files whose texts stand in both languages. */
export const saying = (): string[] => allFiles().filter((file) => /^(app|core)\/.*\.tsx?$/.test(file) && saysBoth(read(file)));

/** The pieces of text in an expression, in their order: each string, and what stands between the holes of a template or the tags of a sentence. */
export function piecesOf(node: Node): string[] {
  if (node.type === "Literal") return typeof node.value === "string" ? [node.value] : [];
  if (node.type === "JSXText") return [String(node.value).trim()];
  if (node.type === "TemplateLiteral") {
    const between = (node.quasis as { value: { cooked: string } }[]).map(({ value }) => value.cooked);
    return [...between, ...(node.expressions as Node[]).flatMap(piecesOf)];
  }
  // What a table is asked for is no text.
  if (node.type === "Property") return piecesOf(node.value as Node);
  return childrenOf(node).flatMap(piecesOf);
}

/** Every text that both languages have, side by side where each has as many pieces. */
export const textsOfBoth = (): { en: string; de: string }[] => saying().flatMap((file) => bothIn(read(file), file).flatMap(({ texts }) => {
  const [en, de] = texts.map((text) => piecesOf(text as Node)) as [string[], string[]];
  return Array.from({ length: Math.max(en.length, de.length) }, (_, at) => ({ en: en[at] ?? "", de: de[at] ?? "" }));
}));
