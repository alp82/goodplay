import { atLeast, linesIn, type Rule } from "../guard.ts";
import { isReached, mayBeMeant, pagesOf, selectorsOf } from "../style-reach.ts";

const nameOf = (file: string) => file.replace(/^app\/routes\/|\.tsx$/g, "");

export const styles: Rule[] = [
  {
    says: "One block of styles gives a variable only one value",
    mend: "Give the second one another name. Whatever uses the first gets the value of the second without a word, and a line around twenty things is gone.",
    find: () => {
      const faults: string[] = [];
      let blocks: Set<string>[] = [];
      let now = "";
      for (const { file, at, text } of atLeast(100, "lines of styles", linesIn(/^app\/.*\.css$/))) {
        if (file !== now) [now, blocks] = [file, []];
        for (const [part, name] of text.matchAll(/[{}]|(--[\w-]+)\s*:/g)) {
          if (part === "{") blocks.push(new Set());
          else if (part === "}") blocks.pop();
          else if (name && blocks.at(-1)?.has(name)) faults.push(`${at} gives ${name} a second value`);
          else if (name) blocks.at(-1)?.add(name);
        }
      }
      return faults;
    },
  },
  {
    says: "The styles of a page reach nothing on a page that goes without them",
    mend: "The browser keeps the styles of a page that somebody has left, so they change the next one. Give one of the two classes a name of its own, or begin the selector with a class that only its own page has. What both should look like belongs into app.css, or into styles that the shared part imports itself.",
    find: () => {
      const { pages, everywhere } = pagesOf();
      const own = new Set(atLeast(10, "pages", pages).flatMap((page) => [...page.styles]).filter((file) => !everywhere.has(file)));
      return atLeast(500, "selectors", [...own].flatMap((file) => selectorsOf(file).map((selector) => ({ file, ...selector })))).flatMap(({ file, at, text }) => {
        const others = pages.filter((page) => !page.styles.has(file) && isReached(page, text)).map((page) => nameOf(page.file));
        return others.length > 0 ? [`${at} "${text}" changes ${others.join(", ")} for whoever comes from ${pages.filter((page) => page.styles.has(file)).map((page) => nameOf(page.file)).join(", ")}`] : [];
      });
    },
  },
  {
    says: "Every selector means something that a page with these styles can draw",
    mend: "No text in the code of those pages has such a class. It was renamed or is gone: give the selector the new name, or take it out.",
    find: () => {
      const { pages } = pagesOf();
      const all = new Set(atLeast(10, "pages", pages).flatMap((page) => [...page.styles]));
      return atLeast(1000, "selectors", [...all].flatMap((file) => selectorsOf(file).map((selector) => ({ file, ...selector }))))
        .flatMap(({ file, at, text }) => (pages.some((page) => page.styles.has(file) && mayBeMeant(page, text)) ? [] : [`${at} "${text}"`]));
    },
  },
];
