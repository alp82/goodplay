import { expect, type Locator, type Page } from "./test.ts";

/** What stands in the corners of a cover as somebody's own word, whether a hand is on the cover or not. */
export const saidOn = (cover: Locator, word: string): Locator => cover.locator(`.corners [data-say="${word}"]:is(.said-sign, [aria-pressed="true"])`);

/** The signs of the cover that somebody points at, stands on or has touched, also on a planet. */
export const openSigns = (page: Page): Locator => page.locator(".corners-open");
export const sign = (page: Page, word: string): Locator => openSigns(page).locator(`[data-say="${word}"]`);

/** This visitor knows what a hand can do on the planet of words. Its hints would lower the cover for a moment, like any that nobody is busy with. */
export const knowsHands = (page: Page) =>
  page.addInitScript((did) => localStorage.setItem("goodplay.hands", JSON.stringify({ did, shown: {} })), ["words", "lands", "areas", "wall", "nearer", "further", "keep", "join", "part", "throw"]);

/** The cover with the open signs. */
export const heldCover = (page: Page): Locator => page.locator(".corners[data-held]");
/** A planet is one picture and glides on after a hand has let go, which `still(page)` can't know. The signs lie on their cover in every frame, so they tell. */
export async function coverRests(page: Page): Promise<void> {
  let before = "";
  await expect.poll(async () => {
    const box = await heldCover(page).boundingBox({ timeout: 1_000 }).catch(() => null);
    const [at, was] = [box ? `${box.x.toFixed(1)} ${box.y.toFixed(1)} ${box.width.toFixed(1)}` : "", before];
    before = at;
    return at !== "" && at === was;
  }, { message: "The planet rests", intervals: [250], timeout: 8_000 }).toBe(true);
}

/** The middle of a sign. It is measured and not clicked, because `click()` pushes the page and waits for the planet. */
async function middle(one: Locator): Promise<[x: number, y: number]> {
  const { x, y, width, height } = (await one.boundingBox())!;
  return [x + width / 2, y + height / 2];
}
/** Goes to a corner with the mouse, and there to the sign, as a hand does. */
export async function pressSign(page: Page, word: string): Promise<void> {
  const row = openSigns(page).locator(".corners-row").filter({ has: page.locator(`[data-say="${word}"]`) });
  await page.mouse.move(...(await middle(row.locator(".own-sign:not([data-shut])").first())), { steps: 6 });
  await expect(sign(page, word)).not.toHaveAttribute("data-shut");
  await expect(async () => {
    const at = await middle(sign(page, word));
    await page.mouse.move(...at, { steps: 4 });
    await expect(sign(page, word)).toHaveAttribute("data-over", /./, { timeout: 500 });
    expect(await middle(sign(page, word)), "It lies still").toEqual(at);
  }).toPass();
  await page.mouse.down();
  await page.mouse.up();
}
/** Touches what stands in the corner of a closed cover. */
export async function openCorners(page: Page, cover: Locator): Promise<void> {
  await cover.scrollIntoViewIfNeeded();
  await page.touchscreen.tap(...(await middle(cover.locator(".corners-more"))));
  await expect(openSigns(page)).toHaveAttribute("data-by", "finger");
}
export async function touchSign(page: Page, word: string): Promise<void> {
  await expect(sign(page, word)).toBeVisible();
  // They come out of the corner, and are as large as that takes.
  await expect.poll(async () => (await sign(page, word).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.touchscreen.tap(...(await middle(sign(page, word))));
}

const kept = (page: Page, key: string) => page.evaluate((from) => JSON.parse(localStorage.getItem(from + "." + document.documentElement.dataset.catalog) ?? "{}") as { games?: { id: number; verdict: string }[]; states?: { id: number; state: string }[] }, key);
/** What this browser keeps about their games. */
export async function ownWords(page: Page): Promise<string[]> {
  const [{ games = [] }, { states = [] }] = [await kept(page, "goodplay.taste"), await kept(page, "goodplay.states")];
  return [...states.map(({ state }) => state), ...games.map(({ verdict }) => verdict)];
}
