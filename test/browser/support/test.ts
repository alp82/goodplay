import { type BrowserContext, expect, type Page, test as base } from "@playwright/test";
import { PAGES } from "../../pages.ts";
import { openEyes } from "./eyes.ts";
import { pictureFor, PICTURES } from "./pictures.ts";

export { expect } from "@playwright/test";
export type { Page } from "@playwright/test";

interface Options {
  /** A phone in the hand instead of a window on a computer. */
  phone: boolean;
  /** Games that this visitor has said something about, by their number. */
  said: Partial<Record<"loved" | "fine" | "no" | "want", number[]>>;
}

export interface Trouble {
  /** What went wrong so far, in words. */
  readonly found: string[];
  /** This test makes something go wrong on purpose. What fits is left out. */
  expect(...patterns: RegExp[]): void;
}

interface Tools {
  trouble: Trouble;
  /** Somebody else with a browser of their own, who has never been here. */
  stranger: Page;
}

/** Large enough for a computer that people have, and as much of a phone as the bars of its browser leave. */
const [WINDOW, PHONE] = [{ width: 1366, height: 700 }, { width: 390, height: 664 }];

/** A browser stops a question itself when nobody needs the answer any more: the page goes on, or asks something newer. */
const GIVEN_UP = /ERR_ABORTED|NS_BINDING_ABORTED|cancelled|canceled|Load request cancelled/i;

function watch(context: BrowserContext, site: string): Trouble {
  const said: string[] = [];
  const expected: RegExp[] = [];
  const short = (address: string) => address.replace(site, "");
  context.on("weberror", (error) => said.push(`A script breaks: ${error.error().message}`));
  context.on("console", (message) => {
    if (["error", "warning"].includes(message.type())) said.push(`The console says: ${message.text().slice(0, 300)} (${short(message.location().url)})`);
  });
  context.on("requestfailed", (request) => {
    const why = request.failure()?.errorText ?? "";
    if (!GIVEN_UP.test(why)) said.push(`${short(request.url())} doesn't arrive: ${why}`);
  });
  context.on("response", (response) => {
    if (response.status() >= 400) said.push(`${short(response.url())} answers with ${response.status()}`);
  });
  context.on("request", (request) => {
    const address = request.url();
    if (!address.startsWith(site) && !address.startsWith(PICTURES) && /^https?:/.test(address)) said.push(`The page asks somebody else: ${address}`);
  });
  return {
    get found() {
      return said.filter((one) => !expected.some((pattern) => pattern.test(one)));
    },
    expect: (...patterns) => void expected.push(...patterns),
  };
}

export const test = base.extend<Options & Tools>({
  phone: [false, { option: true }],
  said: [{}, { option: true }],
  // Playwright reads from this pattern what a fixture needs, and this one needs nothing.
  // oxlint-disable-next-line no-empty-pattern
  baseURL: async ({}, use) => use(process.env.GOODPLAY_SITE!),
  viewport: async ({ phone }, use) => use(phone ? PHONE : WINDOW),
  hasTouch: async ({ phone }, use) => use(phone),
  // Firefox has no phone to offer. There it is a narrow window with a finger.
  isMobile: async ({ phone, browserName }, use) => use(phone && browserName !== "firefox"),
  context: async ({ context, said }, use) => {
    await prepare(context);
    const games = Object.entries(said).flatMap(([verdict, ids]) => ids.map((id) => ({ id, verdict, at: 1 })));
    if (games.length > 0) {
      // Only once, so that what a test says later stays after a reload.
      await context.addInitScript((form) => {
        // The empty page that a tab begins with has no storage.
        if (location.protocol.startsWith("http") && localStorage.getItem("goodplay.taste") === null) localStorage.setItem("goodplay.taste", form);
      }, JSON.stringify({ goodplay: "taste", version: 1, games, traits: {} }));
    }
    await use(context);
  },
  // Every test fails when something goes wrong behind what it looks at.
  trouble: [
    async ({ context, baseURL }, use) => {
      const trouble = watch(context, baseURL!);
      await use(trouble);
      fail(trouble.found);
    },
    { auto: true },
  ],
  stranger: async ({ browser, baseURL, trouble: _ }, use) => {
    const context = await browser.newContext({ baseURL: baseURL! });
    const trouble = watch(context, baseURL!);
    await prepare(context);
    await use(await context.newPage());
    await context.close();
    fail(trouble.found);
  },
});

/** Draws the covers, because none of these games is real, and looks at what the page does from its first script on. */
async function prepare(context: BrowserContext): Promise<void> {
  await context.route(`${PICTURES}**`, (route) => route.fulfill({ contentType: "image/svg+xml", body: pictureFor(route.request().url()) }));
  await context.addInitScript(openEyes);
}

/** Fails with these faults as they are, so that whoever reads them sees nothing else. */
export function fail(faults: string[]): void {
  if (faults.length === 0) return;
  const error = new Error([...new Set(faults)].join("\n"));
  error.stack = error.message;
  throw error;
}

/** Waits until the page listens, everything has arrived and nothing moves any more. */
export const still = (page: Page) => page.waitForFunction(() => window.eyes.isStill());

/** The name of a page's file without its folder, as in "game" for app/routes/game.tsx. */
export const nameOfPage = (file: string) => file.replace(/^routes\/|\.tsx?$/g, "");
const NAMES = new Set(Object.keys(PAGES).map(nameOfPage));

/** What `npm run verify` picks tests by. */
export const tagOf = (page: string) => `@${page}`;

type Journey = Parameters<typeof test>[2];

/**
 * Something that people do, from one page to the next. `through` names the
 * pages on the way: a change to one of them runs the journey.
 */
export function journey(title: string, through: string[], walk: Journey): void {
  const unknown = through.filter((page) => !NAMES.has(page));
  if (through.length === 0 || unknown.length > 0) throw new Error(`"${title}" has to go through pages of app/routes/. These are none: ${unknown.join(", ") || "(nothing)"}`);
  test(title, { tag: through.map(tagOf) }, walk);
}

/** Opens an address and waits until it can be used. */
export async function open(page: Page, address: string): Promise<void> {
  await page.goto(address);
  await still(page);
}

/** The covers on the wall, or on another one of the page. */
export const covers = (page: Page) => page.locator(".wall .brick:not([inert])");
export const heading = (page: Page) => page.getByRole("heading", { level: 1 });
export const shows = (page: Page, words: string | RegExp) => expect(heading(page)).toHaveText(words);
