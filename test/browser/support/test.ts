import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type BrowserContext, expect, type Page, type Route, test as base, type TestInfo } from "@playwright/test";
import { PICTURES } from "../../../core/pictures/address.ts";
import { PAGES } from "../../pages.ts";
import { openEyes } from "./eyes.ts";
import { pictureFor } from "./pictures.ts";
import { NETWORK, type Site } from "./start.ts";

export { expect } from "@playwright/test";
export type { Locator, Page, Route } from "@playwright/test";

interface Options {
  /** A phone in the hand instead of a window on a computer. */
  phone: boolean;
  /** On the site whose games make a planet. The other one has too few. */
  planet: boolean;
  /** On the site that has the German pages, below /de. The other two say nothing of them. */
  german: boolean;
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
  isWorthIt: void;
  trouble: Trouble;
  /** Somebody else with a browser of their own, who has never been here. */
  stranger: Page;
}

/** Large enough for a computer that people have, and as much of a phone as the bars of its browser leave. */
const [WINDOW, PHONE] = [{ width: 1366, height: 700 }, { width: 390, height: 664 }];

/** A browser stops a question itself when nobody needs the answer any more: the page goes on, or asks something newer. */
const GIVEN_UP = /ERR_ABORTED|NS_BINDING_ABORTED|cancelled|canceled|Load request cancelled/i;

/** Chromium lets go of its connections when another program on this computer adds or takes away a network, as containers do. */
const NETWORK_CHANGED = /ERR_NETWORK_CHANGED/;
/** Lies in the folder of a try that this happened to. */
const NOTE = "network-changed";

/** Firefox says the first about being driven by a program. The second comes only where a page takes seconds, so it tells of a busy computer. The third is about a computer without a graphics card, where Chromium has to read back what WebGL has drawn. With the fourth Firefox speaks of what it notes for itself about an address that has led on to another page. */
const NOT_OURS = /execution of microtasks on this page was reordered|preload (but|was) not used within a few seconds|GPU stall due to ReadPixels|classified as a bounce tracker/;

function watch(context: BrowserContext, site: string): Trouble {
  const said: string[] = [];
  const expected: RegExp[] = [];
  const short = (address: string) => address.replace(site, "");
  context.on("weberror", (error) => said.push(`A script breaks: ${error.error().message}`));
  context.on("console", (message) => {
    if (["error", "warning"].includes(message.type()) && !NOT_OURS.test(message.text())) said.push(`The console says: ${message.text().slice(0, 300)} (${short(message.location().url)})`);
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
    if (!address.startsWith(site) && /^https?:/.test(address)) said.push(`The page asks somebody else: ${address}`);
  });
  return {
    get found() {
      return said.filter((one) => !expected.some((pattern) => pattern.test(one)));
    },
    expect: (...patterns) => void expected.push(...patterns),
  };
}

const site = () => JSON.parse(process.env.GOODPLAY_SITE!) as Site;
const anyNetwork = () => `2001:db8:${randomBytes(2).toString("hex")}::1`;

export const test = base.extend<Options & Tools>({
  phone: [false, { option: true }],
  said: [{}, { option: true }],
  planet: [false, { option: true }],
  german: [false, { option: true }],
  baseURL: async ({ planet, german }, use) => use(planet ? site().planet : german ? site().german : site().address),
  viewport: async ({ phone }, use) => use(phone ? PHONE : WINDOW),
  hasTouch: async ({ phone }, use) => use(phone),
  // Firefox has no phone to offer. There it is a narrow window with a finger.
  isMobile: async ({ phone, browserName }, use) => use(phone && browserName !== "firefox"),
  context: async ({ context, said, browserName, baseURL }, use) => {
    await prepare(context, browserName, baseURL!);
    const games = Object.entries(said).flatMap(([verdict, ids]) => ids.map((id) => ({ id, verdict, at: 1 })));
    if (games.length > 0) {
      // Only once, so that what a test says later stays after a reload.
      const html = await (await context.request.get(`${baseURL}/about`)).text();
      const storageKey = `goodplay.taste${/data-catalog="([^"]*)"/.exec(html)![1]}`;
      await context.addInitScript(({ key, form }) => {
        // The empty page that a tab begins with has no storage.
        if (location.protocol.startsWith("http") && localStorage.getItem(key) === null) localStorage.setItem(key, form);
      }, { key: storageKey, form: JSON.stringify({ goodplay: "taste", version: 1, games, traits: {} }) });
    }
    await use(context);
  },
  // It comes before anything that would start the browser.
  isWorthIt: [
    async ({ browserName }, use, { skip, retry, outputDir }) => {
      const { GOODPLAY_NO_WEBKIT: trouble } = process.env;
      skip(browserName === "webkit" && Boolean(trouble), `WebKit doesn't start on this computer: ${trouble}`);
      // Only a network that changed is a reason for another try. Everything else that fails only sometimes has to be mended.
      const before = outputDir.replace(/-retry\d+(?=$|-repeat\d+$)/, retry > 1 ? `-retry${retry - 1}` : "");
      if (retry > 0 && !existsSync(join(before, NOTE))) throw new Error("It has failed already");
      await use();
    },
    { auto: true },
  ],
  // Every test fails when something goes wrong behind what it looks at.
  trouble: [
    async ({ context, baseURL }, use, info) => {
      const trouble = watch(context, baseURL!);
      await use(trouble);
      judge(trouble, info);
    },
    { auto: true },
  ],
  stranger: async ({ browser, browserName, baseURL, trouble: _ }, use, info) => {
    const context = await browser.newContext({ baseURL: baseURL! });
    const trouble = watch(context, baseURL!);
    await prepare(context, browserName, baseURL!);
    await use(await context.newPage());
    await context.close();
    judge(trouble, info);
  },
});

function judge({ found }: Trouble, { outputDir, annotations }: TestInfo): void {
  if (found.some((one) => NETWORK_CHANGED.test(one))) {
    mkdirSync(outputDir, { recursive: true });
    writeFileSync(join(outputDir, NOTE), "");
    annotations.push({ type: NOTE });
  }
  fail(found);
}

/** Draws the covers, because none of these games is real, and looks at what the page does from its first script on. */
async function prepare(context: BrowserContext, browserName: string, address: string): Promise<void> {
  const { files } = site();
  // What waits for a connection is lost when the network changes, and that is nearly always one of these. The other browsers ask the server.
  if (browserName === "chromium") await context.route(`${address}/assets/**`, (route) => {
    const { pathname } = new URL(route.request().url());
    return route.fulfill({ path: files.map((folder) => join(folder, pathname)).find((path) => existsSync(path)) ?? join(files[0]!, pathname) });
  });
  await context.route(`${address}${PICTURES}/**`, (route) => {
    const body = pictureFor(route.request().url());
    return route.fulfill(body ? { contentType: "image/svg+xml", body } : { status: 404 });
  });
  await context.addInitScript(openEyes);
  // Firefox tells a test of every error only that it is one, and never which.
  if (browserName === "firefox") {
    await context.addInitScript(() => {
      const { error } = console;
      console.error = (...said: unknown[]) => error(...said.map((one) => (one instanceof Error ? `${one.name}: ${one.message}` : one)));
    });
  }
  await context.setExtraHTTPHeaders({ [NETWORK]: anyNetwork() });
}

/** Fails with these faults as they are, so that whoever reads them sees nothing else. */
export function fail(faults: string[]): void {
  if (faults.length === 0) return;
  const error = new Error([...new Set(faults)].join("\n"));
  error.stack = error.message;
  throw error;
}

/** Waits until the page listens, everything has arrived and nothing moves any more. */
export const still = (page: Page) => page.waitForFunction((wait) => window.eyes.isStill(wait), (waits += 1));
let waits = 0;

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
export const covers = (page: Page) => page.locator(".page:not([data-lies]) .wall .brick:not([inert])");
/** Of the page that somebody is on. Another one may lie below it, or be on its way out. */
export const heading = (page: Page) => page.getByRole("heading", { level: 1 }).and(page.locator(":not([data-lies] *)"));
export const shows = (page: Page, words: string | RegExp) => expect(heading(page)).toHaveText(words);

/** Holds back what the page asks for until the test lets it go. */
export async function holdBack(page: Page, what: RegExp): Promise<() => Promise<void>> {
  const held: Route[] = [];
  let isHeld = true;
  await page.route(what, (route) => (isHeld ? void held.push(route) : route.continue()));
  return async () => {
    isHeld = false;
    await Promise.all(held.map((route) => route.continue().catch(() => {})));
  };
}

/**
 * Holds back what the page draws, as on a slow phone: the router knows it
 * already, and it doesn't show. React puts off all work that can wait with a
 * channel to itself. What somebody types it still shows at once. Call it before
 * `open`, and `hold` when the page should fall behind.
 */
export async function slowToDraw(page: Page): Promise<{ hold: () => Promise<void>; letGo: () => Promise<void> }> {
  await page.addInitScript(() => {
    const held: (() => void)[] = [];
    const drawing = { isHeld: false, letGo: () => held.splice(0).forEach((send) => send()) };
    Object.assign(window, { drawing });
    window.MessageChannel = class extends MessageChannel {
      constructor() {
        super();
        const send = this.port2.postMessage.bind(this.port2);
        this.port2.postMessage = (message: unknown) => void (drawing.isHeld ? held.push(() => send(message)) : send(message));
      }
    };
  });
  const set = (isHeld: boolean) => page.evaluate((to) => {
    const { drawing } = window as unknown as { drawing: { isHeld: boolean; letGo: () => void } };
    drawing.isHeld = to;
    if (!to) drawing.letGo();
  }, isHeld);
  return { hold: () => set(true), letGo: () => set(false) };
}

/** An address that no other test has. */
export const anyMailbox = () => `${randomBytes(6).toString("hex")}@goodplay.example`;

/** The next mail that the site has sent to an address. */
export const mailTo = async (email: string): Promise<string> => (await fetch(`${site().mails}/${encodeURIComponent(email)}`)).text();

/** Asks for a link by mail on the page that is open, and opens it. */
export async function signIn(page: Page, email: string): Promise<void> {
  const field = page.getByRole("textbox", { name: "Email" });
  await field.fill(email);
  await field.press("Enter");
  await shows(page, "Check your mail");
  const mail = await mailTo(email);
  await page.goto(/http\S+\/sign-in\/mail#\S+/.exec(mail)![0]);
  await expect(page.getByRole("link", { name: "Your account" })).toBeVisible();
  await still(page);
}
