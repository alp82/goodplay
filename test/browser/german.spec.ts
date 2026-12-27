import { madeUpCatalog } from "../../made-up/catalog.ts";
import { PAGES } from "../pages.ts";
import { inGerman, mayBeSame } from "../support/german.ts";
import { anyMailbox, covers, expect, fail, mailTo, nameOfPage, open, type Page, shows, signIn, still, tagOf, test } from "./support/test.ts";

/** The narrowest phone, one that people have, a laptop, and a wide window. */
const WIDTHS = [320, 390, 1440, 2450];
const SOMEBODY = { loved: [1, 10, 12, 19], no: [16], want: [9] };
const catalog = madeUpCatalog(Date.now());
const mayBe = mayBeSame(new Set(["games", "companies", "alternative_names", "platforms", "collections", "franchises"].flatMap((endpoint) => [...catalog.table(endpoint).values()].map(({ name }) => String(name)))));

test.use({ german: true, locale: "de-DE" });

/** What somebody reads or hears on the page that is there, without what it marks as English itself. */
const textsOf = (page: Page) => page.evaluate(() => {
  const found = new Set<string>([document.title]);
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) if (!walk.currentNode.parentElement!.closest("script, style, noscript, main [lang=en]")) found.add(walk.currentNode.textContent!.replace(/\s+/g, " ").trim());
  for (const element of document.body.querySelectorAll("*")) for (const name of ["aria-label", "title", "placeholder", "alt"]) found.add(element.getAttribute(name)?.trim() ?? "");
  return [...found].filter((text) => /\p{L}{2}/u.test(text));
});

/**
 * Where words have no room: they are wider than what holds them, or touch the
 * ones beside them. By the place on the page, so that what English doesn't hold
 * either isn't counted here.
 */
const crowded = (page: Page) => page.evaluate(() => {
  const LEAST = 3;
  /** Words on a button or a tab. What is longer is a card with a cover. */
  const MOST = 40;
  const placeOf = (element: Element): string => (element === document.body ? "" : `${placeOf(element.parentElement!)}/${element.localName}.${element.getAttribute("class") ?? ""}:${[...element.parentElement!.children].filter((one) => one.localName === element.localName).indexOf(element)}`);
  const isSeen = (element: HTMLElement) => !element.closest("[aria-hidden=true], .visually-hidden, .skip, .end-languages") && element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const short = (element: Element) => `"${element.textContent!.replace(/\s+/g, " ").trim().slice(0, 50)}"`;
  /** The boxes of its words. There is one for each line. */
  const wordsOf = (element: Element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].filter(({ width }) => width > 0);
  };
  const found: Record<string, string> = {};
  for (const element of document.body.querySelectorAll<HTMLElement>("a, button, h1, h2, h3, label, summary, th, td, p, output, li")) {
    if (!isSeen(element) || !element.textContent!.trim()) continue;
    const { overflowX, textOverflow, display } = getComputedStyle(element);
    if (display !== "inline" && element.scrollWidth > element.clientWidth + 2 && textOverflow !== "ellipsis" && (overflowX !== "visible" || element.matches("a, button"))) found[placeOf(element)] = `${short(element)} needs ${element.scrollWidth} pixels and has ${element.clientWidth}`;
    const next = element.nextElementSibling;
    if (!(next instanceof HTMLElement) || !element.matches("a, button, label, li") || !isSeen(next) || !next.textContent!.trim() || Math.max(element.textContent!.length, next.textContent!.length) > MOST) continue;
    const [one, other] = [wordsOf(element).at(-1), wordsOf(next)[0]];
    if (!one || !other) continue;
    const gap = other.left - one.right;
    if (one.top < other.bottom && other.top < one.bottom && gap < LEAST && gap > -one.width) found[`${placeOf(element)} beside`] = `${short(element)} and ${short(next)} are ${Math.round(gap)} pixels apart`;
  }
  return found;
});
const crowdedAtAll = async (page: Page) => {
  const all: Record<string, string>[] = [];
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await still(page);
    all.push(await crowded(page));
  }
  return all;
};

for (const [file, visits] of Object.entries(PAGES)) for (const { address, knows, signedIn, status } of visits.filter(({ planet, after }) => !planet && !after)) {
  test.describe(() => {
    if (knows) test.use({ said: SOMEBODY });
    test(`${address}${knows ? ", for somebody who has said something," : ""} speaks German and holds its places`, { tag: tagOf(nameOfPage(file)) }, async ({ page, trouble }) => {
      if (status) trouble.expect(/answers with 404|status of 404/);
      if (signedIn) {
        await open(page, "/sign-in");
        await signIn(page, anyMailbox());
      }
      await open(page, address);
      await still(page);
      const before = new Set(await textsOf(page));
      const inEnglish = await crowdedAtAll(page);
      await open(page, inGerman(address));
      const faults: string[] = [];
      for (const [at, places] of (await crowdedAtAll(page)).entries()) {
        const others = Object.entries(places).filter(([place]) => !(place in inEnglish[at]!)).map(([, fault]) => fault);
        await page.setViewportSize({ width: WIDTHS[at]!, height: 900 });
        await still(page);
        faults.push(...[...(await page.evaluate(() => window.eyes.sideways())), ...others].map((fault) => `At ${WIDTHS[at]} pixels ${fault}`));
      }
      faults.push(...(await textsOf(page)).filter((text) => before.has(text) && !mayBe(text) && !text.endsWith("@goodplay.example")).map((text) => `It says the same as in English: ${text}`));
      expect(await page.evaluate(() => document.documentElement.lang)).toBe("de");
      fail(faults);
    });
  });
}

test("A link that somebody asks for in German comes in a German mail, and leads to the German page", { tag: ["@sign-in", "@open-mail"] }, async ({ page }) => {
  const email = anyMailbox();
  await open(page, "/de/sign-in?to=%2Fgames");
  await page.getByRole("textbox", { name: "E-Mail" }).fill(email);
  await page.getByRole("button", { name: "Link per Mail schicken" }).click();
  await expect(page.getByText(email)).toBeVisible();
  const mail = await mailTo(email);
  expect(mail).toContain("Willkommen bei GoodPlay");
  const link = /http\S+\/sign-in\/mail#\S+/.exec(mail)![0];
  expect(link).toContain("/de/sign-in/mail#");
  await page.goto(link);
  await expect(page).toHaveURL(/\/de\/games$/);
  await expect(page.getByRole("link", { name: "Dein Konto" })).toBeVisible();
});

test("The offer comes once, and a no is kept", { tag: "@games" }, async ({ page }) => {
  await open(page, "/games");
  const offer = page.getByText("GoodPlay auf Deutsch?");
  await expect(offer).toBeVisible();
  await page.getByRole("button", { name: "Nein danke" }).click();
  await expect(offer).toBeHidden();
  await page.reload();
  await expect(offer).toBeHidden();
  await page.getByRole("contentinfo").getByRole("link", { name: "Deutsch" }).click();
  await expect(page).toHaveURL(/\/de\/games$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Alle Spiele");
  await page.getByRole("contentinfo").getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(offer).toBeHidden();
});

test("Whoever says what they loved on one page finds it on the other", { tag: ["@for-you", "@game"] }, async ({ page }) => {
  await open(page, "/de/game/1-ashfall-keep");
  await page.getByRole("button", { name: "Liebe ich" }).first().click();
  await expect(page.getByRole("button", { name: "Liebe ich" }).first()).toHaveAttribute("aria-pressed", "true");
  await open(page, "/de/for-you");
  await expect(page.getByText("1 von 3 Spielen, die du liebst")).toBeAttached();
  await open(page, "/for-you");
  await expect(page.getByText("1 of 3 games you loved")).toBeAttached();
});

test("Typing the German name of a word finds it, in the line and in the search by feel", { tag: ["@games", "@feel"] }, async ({ page }) => {
  await open(page, "/de/games");
  const line = page.getByRole("searchbox", { name: "Spiele filtern" });
  const words = page.waitForResponse(/\/games\/words/);
  await line.click();
  await (await words).finished();
  await line.pressSequentially("gemütlichk");
  await expect(page.locator(".line-rest button")).toHaveText("eit");
  await page.keyboard.press("Tab");
  await expect(line).toHaveValue("gemütlichkeit");
  await shows(page, "Spiele zu „gemütlichkeit“");
  await expect(covers(page).first()).toBeVisible();

  await open(page, "/de/feel");
  await page.getByRole("textbox", { name: /Gefühl/ }).pressSequentially("ohne angst");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "ohne Angst" })).toBeVisible();
  await expect(page).toHaveURL(/never=feel\.fear/);
});
