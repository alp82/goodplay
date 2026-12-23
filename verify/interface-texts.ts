import { parseAst } from "vite";
import { allFiles, read } from "./files.ts";

/** Something that stands on a page, or is read out: a paragraph, a heading, a button, a label. */
export interface InterfaceText {
  file: string;
  line: number;
  text: string;
}

interface Node {
  type: string;
  start: number;
  [key: string]: unknown;
}

/** Elements that are part of the sentence around them. */
const INLINE = new Set(["a", "b", "strong", "em", "small", "span", "time", "Link", "Name", "br"]);
const SPOKEN = new Set(["aria-label", "title", "placeholder", "alt", "hint", "label"]);
/** What the program fills in: a number, a name. */
const FILLED_IN = "…";

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";
const childrenOf = (node: Node): Node[] => Object.values(node).flatMap((value) => (Array.isArray(value) ? value.filter(isNode) : isNode(value) ? [value] : []));

/** Every text of a component, a sentence with a link in it as one. */
export function textsIn(file: string, source = read(file)): InterfaceText[] {
  const found: InterfaceText[] = [];
  const add = (node: Node, text: string) => {
    const clean = text.replace(/\s+/g, " ").trim();
    if (/\p{L}{2}/u.test(clean)) found.push({ file, line: source.slice(0, node.start).split("\n").length, text: clean });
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
    for (const child of childrenOf(node)) look(child);
  };

  look(parseAst(source, { lang: "tsx" }) as unknown as Node);
  return [...new Map(found.map((one) => [`${one.line} ${one.text}`, one])).values()];
}

/** Sentences that lie beside the components, in files of words. */
export function wordsIn(file: string, source = read(file)): InterfaceText[] {
  return source.split("\n").flatMap((line, index) =>
    /^\s*(\/?\*|\/\/)/.test(line) ? [] : [...line.matchAll(/"([^"]+)"|`([^`]+)`/g)].map((match) => ({ file, line: index + 1, text: (match[1] ?? match[2]!).replace(/\$\{[^}]*\}/g, FILLED_IN) })).filter(({ text }) => /\p{L}{2}.* /u.test(text)),
  );
}

export const allTexts = (): InterfaceText[] => [
  ...allFiles().filter((file) => /^app\/.*\.tsx$/.test(file)).flatMap((file) => textsIn(file)),
  ...["app/taste/words.ts", "app/wall/caption.ts", "app/wall/cover-size.ts", "core/scoring/words.ts"].flatMap((file) => wordsIn(file)),
];
