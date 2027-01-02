import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type axe from "axe-core";
import { LANGUAGES, pathIn } from "../../core/language.ts";
import { FORGOTTEN, PAGES, type Visit } from "../pages.ts";
import { planetIsThere } from "./support/planets.ts";
import { anyMailbox, expect, fail, heading, nameOfPage, open, type Page, signIn, still, tagOf, test } from "./support/test.ts";

/** Loved, disliked and wanted games of the made-up catalog. */
const SOMEBODY = { loved: [1, 10, 12, 19], no: [16], want: [9] };
/** So far apart, in CSS pixels, are two things that a thumb can tell from each other: about 6 millimeters. */
const THUMB = 40;
/** And so big is each of them at least itself, because nobody aims at less. */
const TARGET = 24;
/** What Tab may pass by, because the keys 1 to 7 do the same on every cover. test/browser/journeys/taste.spec.ts presses them. */
const KEYS_DO_IT = ".corners";
/** The short lists of words stay together in two columns on a phone. */
const TIGHT = ".own-areas";
/** When something is too wide, nearly everything around it sticks out as well. */
const MOST_NAMED = 3;
/** Nobody has so many things on one page that can be pressed. */
const MOST_STOPS = 300;

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
/** It takes the back of a playing card, and the initials on a cover that is missing, for words that somebody can say. */
const NOT_THIS = "label-content-name-mismatch";

declare const window: Window & { axe: typeof axe };

/** What axe finds, each with where it is and what it says about it. */
async function broken(page: Page): Promise<string[]> {
  await page.evaluate(AXE);
  return page.evaluate(async ([values, not]) => {
    const { violations } = await window.axe.run(document, { runOnly: { type: "tag", values }, rules: { [not]: { enabled: false } }, resultTypes: ["violations"] });
    return violations.flatMap(({ help, nodes }) => nodes.map(({ target, any, all, none }) => {
      const [why] = [...any, ...all, ...none];
      const others = why?.relatedNodes?.map((other) => other.target.join(" ")) ?? [];
      return `${help}: ${target.join(" ")}. ${why?.message ?? ""}${others.length > 0 ? ` It is about ${others.join(", ")}` : ""}`;
    }));
  }, [RULES, NOT_THIS] as const);
}

async function sideways(page: Page, ...widths: number[]): Promise<string[]> {
  const faults: string[] = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: page.viewportSize()!.height });
    // What a script puts in its place, such as the eye on the planet, follows only when the next picture is drawn.
    await still(page);
    const out = await page.evaluate(() => window.eyes.sideways());
    faults.push(...out.slice(0, MOST_NAMED).map((fault) => `At ${width} pixels ${fault}`), ...(out.length > MOST_NAMED ? [`and ${out.length - MOST_NAMED} more there`] : []));
  }
  return faults;
}

/** Walks through the page with Tab, from its beginning until it comes back there. */
async function byKeyboard(page: Page): Promise<string[]> {
  const faults: string[] = [];
  await page.evaluate(() => window.eyes.beforeFocus());
  let down = 0;
  for (let step = 0; step < MOST_STOPS; step++) {
    await page.keyboard.press("Tab");
    // The browser says only with the next pictures what has come into sight or left it, and the round arrow of a game's page waits for that.
    down = await page.evaluate(async (before) => {
      const next = () => new Promise(requestAnimationFrame);
      if (scrollY !== before) await next().then(next).then(next);
      return scrollY;
    }, down);
    const at = await page.evaluate(() => window.eyes.focused());
    if (at === null || at.isAgain) return [...faults, ...(await page.evaluate((passed) => window.eyes.missed(passed), KEYS_DO_IT))];
    faults.push(...at.faults);
  }
  return [...faults, `Tab doesn't come to an end after ${MOST_STOPS} steps`];
}

/** The public lists come only when somebody gets near them. Tab is so fast here that it would be past them before they are there. */
async function bringLists(page: Page): Promise<void> {
  const about = page.locator("main:has([data-say-page]) .game-about");
  if ((await about.count()) === 0) return;
  await about.scrollIntoViewIfNeeded();
  await page.locator(".public-books a").first().waitFor();
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await still(page);
}

/** Whoever lands in the wrong language finds the way over at the top: one link for each, to the same page with the same choices. */
async function languages(page: Page): Promise<string[]> {
  const leads = await page.locator(".site-header .languages:has(summary:visible) a").evaluateAll((all) => all.map((link) => (link as HTMLAnchorElement).href));
  const { origin, pathname, searchParams } = new URL(page.url());
  const same = (address: string) => `${new URL(address).pathname}?${new URL(address).searchParams}`;
  const wanted = LANGUAGES.map((language) => `${pathIn(language, pathname)}?${searchParams}`);
  return String(leads.map(same)) === String(wanted) ? [] : [`The languages at the top of ${origin}${pathname} lead to ${leads.join(" and ") || "nothing"}, and not to ${wanted.join(" and ")}`];
}

/** Opens it and looks whether it is the right page. */
async function visit(page: Page, { address, shows: words, status = 200, signedIn, after, planet }: Visit): Promise<string[]> {
  if (signedIn) {
    await open(page, "/sign-in");
    await signIn(page, anyMailbox());
  }
  const answer = page.waitForResponse((response) => response.request().isNavigationRequest() && response.status() < 300 === status < 300);
  await open(page, address);
  // Its name, because the title of a list is a field and has no text.
  await expect(heading(page)).toHaveAccessibleName(words);
  if (planet) await planetIsThere(page);
  const given = (await answer).status();
  if (after) {
    await after.does(page);
    await still(page);
  }
  return [...(given === status ? [] : [`${address} answers with ${given} and not with ${status}`]), ...(await languages(page))];
}

function look(visited: Visit, name: string): void {
  test.describe([visited.address, visited.planet && "with a planet", visited.knows && "for somebody who has said something", visited.after?.what].filter(Boolean).join(", "), { tag: tagOf(name) }, () => {
    if (visited.knows) test.use({ said: SOMEBODY });
    // In half as many pixels a computer without a graphics card draws a planet much faster. Everything here is measured in those of the page.
    if (visited.planet) test.use({ planet: true, deviceScaleFactor: 0.5 });

    test("on a computer", async ({ page, trouble }) => {
      if (visited.status) trouble.expect(new RegExp(`${visited.address} answers with ${visited.status}|status of ${visited.status}`));
      const faults = await visit(page, visited);
      await bringLists(page);
      faults.push(...(await broken(page)), ...(await byKeyboard(page)), ...(await sideways(page, 2560, 1280)));
      fail(faults);
    });

    test.describe(() => {
      test.use({ phone: true, contextOptions: { reducedMotion: "reduce" } });

      test("on a phone, with less motion", async ({ page, trouble }) => {
        if (visited.status) trouble.expect(new RegExp(`${visited.address} answers with ${visited.status}|status of ${visited.status}`));
        const faults = await visit(page, visited);
        faults.push(...(await broken(page)));
        faults.push(...(await page.evaluate(([sizes, not]) => window.eyes.small(sizes, not), [{ least: THUMB, own: TARGET }, { passedBy: KEYS_DO_IT, tight: TIGHT }] as const)));
        faults.push(...(await page.evaluate(() => window.eyes.moved())).map((what) => `${what} moves, although less motion was asked for`));
        faults.push(...(await sideways(page, 320, 768, 390)));
        fail(faults);
      });
    });
  });
}

for (const [file, visits] of Object.entries(PAGES)) for (const one of visits) look(one, nameOfPage(file));
for (const [file, says] of FORGOTTEN) test(`app/${file}`, { tag: tagOf(nameOfPage(file)) }, () => fail([says]));
