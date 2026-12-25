import { expect, type Page, still } from "./test.ts";

/** The planet of words, which takes the keys. */
export const allWords = (page: Page) => page.getByRole("application", { name: "All words" });
/** The word that is open there, where the sentence would begin. */
export const waits = (page: Page) => page.locator(".line-offered .line-own");
export const farDown = (page: Page) => page.evaluate(() => scrollY);

/** What the planet of words says to whoever doesn't see it. Until it is there that is nothing, and nobody hears a key. Below a list that is up it goes on. */
const told = (page: Page) => page.locator(".word-planet output");

/** The planet comes a moment after its page, and brings the word of the address into the line. For a page that has just opened. */
export async function planetIsThere(page: Page): Promise<void> {
  if ((await told(page).count()) > 0) {
    await expect(told(page)).not.toBeEmpty();
    const isWord = /^\/feel\/(?!words\/)/.test(new URL(page.url()).pathname);
    if (isWord) await expect(page.locator(".line-offered")).toHaveCount(1);
  } else if ((await page.locator(".planet").count()) > 0) await expect(page.getByRole("button", { name: "Closer" })).toBeVisible();
  await still(page);
}

/** Comes nearer with the keyboard, a step with each press, until a word is open. Gives that word. */
export async function comeNearer(page: Page): Promise<string> {
  await expect(told(page)).not.toBeEmpty();
  await allWords(page).focus();
  await expect(async () => {
    if ((await waits(page).count()) === 0) await page.keyboard.press("ArrowUp");
    await still(page);
    await expect(waits(page)).toHaveCount(1, { timeout: 1_500 });
  }).toPass();
  await still(page);
  return (await waits(page).textContent())!;
}

/**
 * A key or a turn of the wheel that scrolls the page, until the page is where
 * it should be. A busy Chromium sometimes drops a scroll of its own, and people
 * press again. It is only for those: a key that the page itself hears always
 * arrives, so one that does nothing is a fault of the page.
 */
export async function scrolls(page: Page, how: () => Promise<void>, isThere: (far: number) => boolean): Promise<void> {
  await expect(async () => {
    if (!isThere(await farDown(page))) await how();
    await expect.poll(async () => isThere(await farDown(page)), { timeout: 1_500 }).toBe(true);
  }).toPass({ timeout: 20_000 });
}
