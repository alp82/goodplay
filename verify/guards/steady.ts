import { allFiles } from "../files.ts";
import { atLeast, linesIn, type Rule } from "../guard.ts";

/** A test that waits for a time is too slow on a quick computer, and fails on a busy one. */
const SLEEPS = /waitForTimeout|\bsetTimeout\(|\bsetInterval\(|networkidle|\bsleep\(|timers\/promises/;

export const steady: Rule[] = [
  {
    says: "A browser test waits for something that the page shows, and never for a time",
    mend: "Wait for what somebody would see: `await expect(…).toBeVisible()`, `await shows(page, …)`, or `await still(page)` until nothing moves any more.",
    find: () => {
      atLeast(3, "browser tests", allFiles().filter((file) => /^test\/browser\/.*\.spec\.ts$/.test(file)));
      return linesIn(/^test\/browser\/.*\.ts$/).filter(({ text }) => SLEEPS.test(text)).map(({ at, text }) => `${at} says ${text.trim().slice(0, 80)}`);
    },
  },
];
