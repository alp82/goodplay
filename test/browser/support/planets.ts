import sharp from "sharp";
import { ROUND_OF_WORDS } from "../../../app/word-planet/words.ts";
import { IN_TOWER, NONE, readWordFile, writeWordFile } from "../../../core/word-planet/address.ts";
import { expect, type Page, still } from "./test.ts";

/** The planet of words, which takes the keys. */
export const allWords = (page: Page) => page.getByRole("application", { name: "All words" });
/** The word that is open there, where the sentence would begin. */
export const waits = (page: Page) => page.locator(".line-offered .line-own");
export const farDown = (page: Page) => page.evaluate(() => scrollY);
/** How many games are left, at the end of a planet's line. */
export const left = (page: Page) => page.locator(".line-count");

/** A planet has all of the window: nothing waits below it, and every link of the footer that shows is in sight. The credits always do. */
export async function fillsTheWindow(page: Page): Promise<void> {
  await expect(page.locator(".planet-list")).toBeHidden();
  await expect(left(page)).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".credits").getByRole("link", { name: "IGDB" })).toBeVisible();
  for (const link of await page.locator(".credits a:visible").all()) await expect(link).toBeInViewport({ ratio: 1 });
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

/** Waits so many milliseconds of the planet's own clock, which stands still while a slow computer draws. */
export const lets = (page: Page, long: number) => page.evaluate((all) => new Promise<void>((done) => {
  let [last, more] = [performance.now(), all];
  const next = (now: number) => {
    [more, last] = [more - Math.min(45, now - last), now];
    if (more > 0) requestAnimationFrame(next);
    else done();
  };
  requestAnimationFrame(next);
}), long);
/** How many columns the wall of a word is from where it began, or on a phone how many rows. The planet keeps that for whoever comes back. */
export const rolled = (page: Page) => page.evaluate(() => {
  dispatchEvent(new PageTransitionEvent("pagehide"));
  return (JSON.parse(sessionStorage.getItem("feel-planet")!) as { place: { rolled: number } }).place.rolled;
});
/** Waits until the wall stands, and gives where. */
export async function wallRests(page: Page): Promise<number> {
  let [before, now] = [NaN, NaN];
  await expect.poll(async () => {
    [before, now] = [now, await rolled(page)];
    return now === before;
  }, { message: "The wall comes to rest", intervals: [300] }).toBe(true);
  return now;
}
/** From now on a word has only so many games. For before its page opens. */
export async function hasOnly(page: Page, address: string, many: number): Promise<void> {
  const { at } = ROUND_OF_WORDS.find(({ slug }) => slug === address)!;
  /** Those that stand in its tower. They are the first ones of its wall as well. */
  const first = new Set<number | null>();
  await page.route(/\/planet\/words\/[0-9a-f]+\.bin/, async (route) => {
    const response = await route.fetch();
    const file = readWordFile(new Uint8Array(await response.body()).buffer);
    file.counts[at] = many;
    for (const game of file.best.subarray(at * IN_TOWER, at * IN_TOWER + Math.min(many, IN_TOWER))) if (game !== NONE) first.add(file.places[game]!);
    file.best.fill(NONE, at * IN_TOWER + Math.min(many, IN_TOWER), (at + 1) * IN_TOWER);
    await route.fulfill({ response, body: Buffer.from(writeWordFile(file)) });
  });
  await page.route("**/planet/words/wall/**", async (route) => {
    const response = await route.fetch();
    const games = (await response.json()) as { place: number | null }[];
    await route.fulfill({ response, json: games.toSorted((a, b) => Number(first.has(b.place)) - Number(first.has(a.place))).slice(0, many) });
  });
}
/** How much of a part of the window has something with edges in it, from 0 to 1. The empty sky has none. */
export async function filled(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<number> {
  const [across, down] = [Math.round(clip.width / 10), Math.round(clip.height / 10)];
  const data = await sharp(await page.screenshot({ clip })).greyscale().resize(across, down, { fit: "fill" }).raw().toBuffer();
  const differs = (at: number, by: number) => Math.abs(data[at]! - data[at - by]!) > 8;
  return data.reduce((sum, _, at) => sum + (at % across > 0 && at > across && (differs(at, 1) || differs(at, across)) ? 1 : 0), 0) / data.length;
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
