import { parseAst } from "vite";
import { allFiles, read } from "../files.ts";
import { atLeast, linesIn, type Rule } from "../guard.ts";
import { textsIn } from "../interface-texts.ts";
import { textsOfBoth } from "../languages.ts";
import { childrenOf, lineOf, type Node } from "../syntax.ts";

/** The same in every language. */
const NAMES = /\b(GoodPlay|GoodWatch|alperortac|IGDB\.com|Wikipedia|Wikidata|Steam)\b/g;
/** Only whoever runs the site sees this one: the catalog is empty. */
const NOT_FOR_VISITORS = new Set(["app/components/feel/first-games.tsx"]);
/** Logs and what programs read. Both are English everywhere. */
const FOR_PROGRAMS = new Set(["app/serve.ts", "app/account/accounts.server.ts", "app/account/tools.server.ts"]);
/** The offer is German on purpose, on the English page. */
const IN_THE_OTHER = new Set(["app/languages.server.ts"]);
const SENTENCE = /^\p{Lu}[\p{L}’']*( [\p{L}\d’',…]+){2,}[.!?…]$/u;

/** Sentences in a file without components, outside of `both()` and of errors that nobody sees on a page. */
function sentencesIn(file: string): { line: number; text: string }[] {
  const source = read(file);
  const found: { line: number; text: string }[] = [];
  const look = (node: Node): void => {
    const name = (node.callee as Node | undefined)?.name;
    if (name === "both" || (node.type === "NewExpression" && String(name).endsWith("Error"))) return;
    const text = node.type === "Literal" ? String(node.value) : node.type === "TemplateLiteral" ? (node.quasis as { value: { cooked: string } }[]).map(({ value }) => value.cooked).join("…") : "";
    if (SENTENCE.test(text)) found.push({ line: lineOf(source, node.start), text });
    childrenOf(node).forEach(look);
  };
  look(parseAst(source, { lang: "ts" }) as unknown as Node);
  return found;
}

const mend = 'Write it into app/texts/ as both("In English", "Auf Deutsch"), as docs/recipes/language.md says.';

export const languages: Rule[] = [
  {
    says: "Every text of a page stands in English and in German",
    mend,
    find: () => {
      const components = atLeast(100, "components", allFiles().filter((file) => /^app\/.*\.tsx$/.test(file)));
      const others = atLeast(100, "files beside the components", allFiles().filter((file) => /^app\/.*(?<!\.d)\.ts$/.test(file)));
      return [
        ...components.filter((file) => !NOT_FOR_VISITORS.has(file)).flatMap((file) => textsIn(file)).filter(({ text }) => /\p{L}{2}/u.test(text.replace(NAMES, ""))),
        ...others.filter((file) => !FOR_PROGRAMS.has(file) && !IN_THE_OTHER.has(file)).flatMap((file) => sentencesIn(file).map((one) => ({ file, ...one }))),
      ].map(({ file, line, text }) => `${file}:${line} says it in one language: ${text}`);
    },
  },
  {
    says: "Numbers, dates and the order of names follow the language of the page",
    mend: "Use `inDigits`, or hand on `LANGUAGE` of core/language.ts.",
    find: () => atLeast(5, "places that ask for a language", linesIn(/^(app|core)\/(?!upkeep\/|doubt\.ts).*\.tsx?$/).filter(({ text }) => /toLocale\w*String\(|new Intl\.(?!Locale\()|localeCompare\(/.test(text)))
      // Names of parts are numbers for the most part, and stand in the same order everywhere.
      .filter(({ text }) => /(toLocale\w*String|new Intl\.\w+|localeCompare)\([^)]*"(en|de)\b/.test(text) && !text.includes("both(") && !text.includes("numeric: true")).map(({ at, text }) => `${at} names one language: ${text.trim()}`),
  },
  {
    says: "No style and no script goes by the words of a page",
    mend: "Give it a class. The words are others in German.",
    find: () => linesIn(/^app\/.*\.(css|tsx?)$/).filter(({ text }) => /\[(aria-label|title|placeholder|alt)[*^$~|]?=/.test(text)).map(({ at, text }) => `${at} ${text.trim()}`),
  },
  {
    says: "German texts have German quotation marks",
    mend: "„So“, and ‚so‘ inside of them.",
    find: () => atLeast(300, "texts in both languages", textsOfBoth()).filter(({ de }) => /["”]|“[^“„]*$/.test(de.replace(/„[^“]*“/g, ""))).map(({ de }) => de),
  },
];
