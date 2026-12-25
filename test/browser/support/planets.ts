import { expect, type Page, still } from "./test.ts";

/** The planet of words, which takes the keys. */
export const allWords = (page: Page) => page.getByRole("application", { name: "All words" });
/** The word that is open there, where the sentence would begin. */
export const waits = (page: Page) => page.locator(".line-offered .line-own");
export const farDown = (page: Page) => page.evaluate(() => scrollY);
/** The door between a planet and Charts. It says how many games are left. */
export const door = (page: Page) => page.locator(".way");

/** A planet has all of the window: nothing waits below it, and every link of the footer is in sight. */
export async function fillsTheWindow(page: Page): Promise<void> {
  await expect(page.locator(".planet-list")).toBeHidden();
  await expect(door(page)).toBeInViewport({ ratio: 1 });
  for (const link of await page.locator(".credits a").all()) await expect(link).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), "Nobody can scroll").toBeLessThanOrEqual(0);
}

/** How near somebody is, once the planet rests. Each keeps it for whoever comes back. */
export async function height(page: Page, planet: "feel-planet" | "planet"): Promise<number> {
  const read = () =>
    page.evaluate((name) => {
      sessionStorage.removeItem(name);
      dispatchEvent(new PageTransitionEvent("pagehide"));
      const kept = JSON.parse(sessionStorage.getItem(name) ?? "null") as { place?: { z: number }; view?: { high: number } } | null;
      return kept?.place?.z ?? kept?.view?.high ?? NaN;
    }, planet);
  let found = NaN;
  const rests = async () => {
    const before = found;
    found = await read();
    return Math.abs(found - before) < 0.0005;
  };
  await expect.poll(rests, { intervals: [400] }).toBe(true);
  return found;
}

/** What the planet of words says to whoever doesn't see it. Until it is there that is nothing, and nobody hears a key. */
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
