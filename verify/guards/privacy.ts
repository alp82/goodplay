import { allFiles, read } from "../files.ts";
import { atLeast, linesIn, type Rule } from "../guard.ts";

const ROUTE = "app/routes/taste.ts";
const TESTS = "test/taste-pages.test.ts";
/** What a piece of code calls the things that somebody has said. */
const SAID = /\b(form|verdicts?|loved|hungFor|taste|tastes|opinions?|states|wanted|played)\b/;
/** The only places that may read what somebody has said: their browser, and the answers to it. */
const READERS = new Set([ROUTE, "app/taste/storage.ts", "core/taste/verdicts.ts"]);

/** Everything that also runs in the browser. */
const SCREENS = allFiles().filter((file) => /^app\/.*\.tsx?$/.test(file));

/** Requests that say nothing about anybody, so they may have an address and be kept. */
const OPEN_QUESTIONS = new Set(["app/lists/browse.tsx", "app/components/feel/use-answer.ts", "app/planet/bring.ts", "app/components/line/ask.ts"]);

interface Definition {
  file: string;
  name: string;
  text: string;
}
/** What the pages' files define at the top level. */
const definitions = (): Definition[] => SCREENS.flatMap((file) =>
  read(file).split(/\n(?=(?:export |const |async |function ))/).flatMap((text) => {
    const name = /^(?:export )?(?:default )?(?:async )?(?:const|function) (\w+)/.exec(text)?.[1];
    return name ? [{ file, name, text }] : [];
  }),
);

/** The names of the answers in `const ANSWERS = { … }`. */
function answers(): string[] {
  const body = /const ANSWERS = \{\n([\s\S]*?)\n\};/.exec(read(ROUTE))?.[1] ?? "";
  return atLeast(4, `answers in ${ROUTE}`, [...body.matchAll(/^ {2}(\w+):/gm)].map((match) => match[1]!));
}

/** A call with everything between its brackets. */
function callsOf(name: RegExp, files = SCREENS): { at: string; call: string }[] {
  return files.flatMap((file) => {
    const text = read(file);
    return [...text.matchAll(name)].map((match) => {
      let [end, open] = [match.index + match[0].length, 1];
      while (open > 0 && end < text.length) {
        if (text[end] === "(") open += 1;
        else if (text[end] === ")") open -= 1;
        end += 1;
      }
      return { at: `${file}:${text.slice(0, match.index).split("\n").length}`, call: text.slice(match.index, end) };
    });
  });
}

export const privacy: Rule[] = [
  {
    says: "Every answer about somebody's own games is covered by the tests about their privacy",
    mend: `Add its name to WHATS in ${TESTS}. The tests there then see that nothing of it is stored, logged or kept.`,
    find: () => {
      const tested = new Set((/const WHATS = \[([^\]]*)\]/.exec(read(TESTS))?.[1] ?? "").match(/\w+/g));
      return answers().filter((name) => !tested.has(name)).map((name) => `${ROUTE} answers "${name}", and ${TESTS} doesn't know it`);
    },
  },
  {
    says: "The browser sends what somebody said as a POST, and nobody keeps the answer",
    mend: 'Ask through app/taste/ask.ts, with `method: "POST"`, the form in `body` and `cache: "no-store"`. A file that asks for nothing about anybody goes on the list OPEN_QUESTIONS in verify/guards/privacy.ts.',
    find: () => atLeast(1, "requests of the browser", callsOf(/\bfetch\(/g))
      .filter(({ at }) => !OPEN_QUESTIONS.has(at.split(":")[0]!)).filter(({ call }) => !call.includes('method: "POST"') || !call.includes('cache: "no-store"')).map(({ at }) => `${at} asks without a POST or without no-store`),
  },
  {
    says: "The server's answers about somebody are no-store, on success and on failure",
    mend: 'Send `headers: { "cache-control": "no-store" }` with every answer of a route that has an action, through a function that adds it, or as the `headers` of the route.',
    find: () => {
      const adding = definitions().filter(({ text }) => text.includes("no-store"));
      const adds = (call: string) => call.includes("no-store") || adding.some(({ name }) => new RegExp(`\\b${name}\\(`).test(call));
      const actions = definitions().filter(({ file, name }) => name === "action" && file.startsWith("app/routes/")).map(({ file }) => file);
      return atLeast(1, "routes with an action", actions).filter((file) => !adding.some((one) => one.file === file && one.name === "headers"))
        .flatMap((file) => callsOf(/\bResponse\.json\(|\bdata\(/g, [file])).filter(({ call }) => !adds(call)).map(({ at }) => `${at} answers without no-store`);
    },
  },
  {
    says: "A body is read piece by piece, and dropped at a limit",
    mend: "Use `readJson(request, most)` of app/read-json.server.ts. The others take in whatever a stranger sends, and the header with its length can be missing.",
    find: () => {
      atLeast(1, "routes that read a body", linesIn(/^app\/routes\/.*\.tsx?$/).filter(({ text }) => /\breadJson\(/.test(text)));
      return linesIn(/^app\/.*\.tsx?$/).filter(({ text }) => /\brequest\.(json|text|arrayBuffer|blob)\(/.test(text)).map(({ at }) => `${at} reads a body whole`);
    },
  },
  {
    says: "What somebody said never stands in an address",
    mend: "Send it in the body with app/taste/ask.ts. Addresses end up in logs and in the history.",
    find: () => atLeast(20, "addresses", callsOf(/\b(?:URLSearchParams|navigate|load|submit|encodeURIComponent|pushState|replaceState|withSide|mixPath|catalogPath|gamePath|fetch)\(/g))
      // A form that is sent as a POST is in no address.
      .filter(({ call }) => !/^submit\([\s\S]*method: "post"/i.test(call)).filter(({ call }) => SAID.test(call.replace(/body: [^,}]+|"[^"]*"|`\$\{ROOT\}\/taste\/\$\{what\}`|FormData\(form\)/g, ""))).map(({ at, call }) => `${at} puts it into one: ${call.replace(/\s+/g, " ").slice(0, 100)}`),
  },
  {
    says: "Only the answers and the browser's own store read what somebody said",
    mend: `Put the new answer into ANSWERS in ${ROUTE}, which has the checks for size, method and errors.`,
    find: () => atLeast(2, "readers", linesIn(/^(app|core)\/.*\.tsx?$/).filter(({ text }) => /\bread(?:Form|States)\(/.test(text))).filter(({ file }) => !READERS.has(file)).map(({ at }) => `${at} reads the form itself`),
  },
  {
    says: "A log line about an error says no more than its name",
    mend: "Use `logFailure` of core/log.ts, which logs `error.name`. The error itself, its message and its stack can hold the games that somebody asked for.",
    find: () => linesIn(/^(app|core)\/.*\.tsx?$/).filter(({ text }) => /(console\.\w+|\blogLine)\(/.test(text) && /\b(error|reason|cause|request|body|form)\b(?!\.name| instanceof)/.test(text.replace(/"[^"]*"|console\.error/g, "").replace(/`([^`]*)`/g, (_, inside: string) => (inside.match(/\$\{[^}]*\}/g) ?? []).join(" "))))
      .map(({ at }) => `${at} logs more than the name of an error`),
  },
];
