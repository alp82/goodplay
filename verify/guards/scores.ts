import { allFiles, read } from "../files.ts";
import { atLeast, linesIn, type Rule } from "../guard.ts";

const WITHOUT_A_SIGN = new Set([
  // The example on "How the score works" is a picture of no game.
  "app/routes/about.tsx",
  // What search engines show has no room for a sign, so it leaves a made-up score out. test/search-engines.test.ts holds that.
  "app/components/game-head.tsx",
]);

/** What test/every-page.test.ts can't see: things that show only after a press. */
export const scores: Rule[] = [
  {
    says: "A score says when it is made up",
    mend: "Show it with <Score>, or put <MadeUp /> beside it.",
    find: () => atLeast(2, "files with a score", allFiles().filter((file) => /^app\/.*\.tsx$/.test(file) && /\bwholeScore\(|score-value/.test(read(file))))
      .filter((file) => !WITHOUT_A_SIGN.has(file) && !read(file).includes("<MadeUp")).map((file) => `${file} shows a score without <Score> or <MadeUp />`),
  },
  {
    says: "`rank` is for sorting and never reaches a page",
    mend: "Show `combined`, or what is there of both sides. A rank fills a missing side with the average, so as a score it would be a lie.",
    find: () => linesIn(/^app\/.*\.tsx?$/).filter(({ file, text }) => !/^app\/(feel|word-planet)\/words\.ts$/.test(file) && /\.rank\b|\bscore_?rank\b|\brank\b(?!\(| = )/i.test(text)).map(({ at }) => `${at} uses the rank`),
  },
  {
    says: "How well a game fits somebody is said in words",
    mend: "Say it with one of the levels in app/taste/words.ts. A number would look like a score, and those belong to critics and players.",
    find: () => linesIn(/^app\/(taste|components\/taste)\/.*\.tsx?$/).filter(({ text }) => /\b(match|fit|place|level|doubt)\b[^;]*(toFixed|Math\.round|percent|%)/.test(text)).map(({ at }) => `${at} turns it into a number`),
  },
  {
    says: "Links to IGDB and Steam are open to search engines",
    mend: "Take `nofollow` out: the terms of both ask for links that count.",
    // A link inside of the site is a `<Link>`, and that one may have it.
    find: () => allFiles().filter((file) => /^app\/.*\.tsx$/.test(file)).flatMap((file) => {
      const text = read(file);
      return [...text.matchAll(/nofollow/g)].map(({ index }) => text.slice(0, index))
        .filter((before) => !/<(Nav)?Link\b(?![\s\S]*<[A-Za-z])/.test(before)).map((before) => `${file}:${before.split("\n").length} has nofollow`);
    }),
  },
];
