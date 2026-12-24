import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Firefox tells of three things that are meant: who leaves the planet gives the graphics card back at once, covers fill
// their room on it one by one, and a cover on its way to a page that somebody has left is given up.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const sky = (page: Page) => page.getByRole("application", { name: "All words" });
/** The word that is open, where the sentence would begin. */
const waits = (page: Page) => page.locator(".line-offered .line-own");
const eye = (page: Page) => page.locator(".spoiler-eye");
const list = (page: Page) => page.getByRole("button", { name: "Show the list" });

/** Opens a word by its address, and waits until the planet is there. */
async function openAt(page: Page, word: string): Promise<void> {
  await open(page, `/feel/${word}`);
  await expect(waits(page)).toHaveText(word);
}
/** Presses a key on the planet, and waits until it has gone there. */
async function press(page: Page, ...keys: string[]): Promise<void> {
  await sky(page).focus();
  for (const key of keys) {
    await page.keyboard.press(key);
    await still(page);
  }
}
/** Comes nearer until a word is open. */
async function openWord(page: Page): Promise<string> {
  await expect(async () => {
    if ((await waits(page).count()) === 0) await press(page, "ArrowUp");
    await expect(waits(page)).toHaveCount(1, { timeout: 1_500 });
  }).toPass();
  return (await waits(page).textContent())!;
}

journey("with the keyboard somebody comes to a word, its address leads there, and back leads out", ["feel"], async ({ page }) => {
  await open(page, "/feel");
  await expect(waits(page)).toHaveCount(0);
  const word = await openWord(page);
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
  const other = await page.context().newPage();
  await open(other, page.url());
  await expect(waits(other)).toHaveText(word);
  await other.close();

  await page.goBack();
  await expect(page).toHaveURL(/\/feel$/);
  await expect(waits(page)).toHaveCount(0);
  await page.goForward();
  await expect(waits(page)).toHaveText(word);
});

journey("another word takes the place of the one before, and Escape leads out step by step", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, "ArrowUp", "Escape", "Escape");
  await expect(waits(page)).toHaveCount(0);
  await press(page, "ArrowRight");
  expect(await openWord(page)).not.toBe("farming");
  await expect(page).not.toHaveURL(/farming/);
});

journey("each Escape is a level, also while the one before it is still on its way", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, "ArrowUp");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/feel$/);
  await expect(waits(page)).toHaveCount(0);
});

journey("whoever turns to the next word and goes nearer in one go gets the next word", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, "Escape");
  await expect(waits(page)).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  await expect(waits(page)).toHaveCount(1);
  await still(page);
  await expect(waits(page)).not.toHaveText("farming");
});

journey("the die leads out of an open word and on to another one", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, " ");
  await expect(page).toHaveURL(/\/feel$/);
  await expect(page.locator(".word-planet output")).not.toHaveText("farming");
  expect(await openWord(page)).not.toBe("farming");
});

journey("what is open on the planet becomes the sentence with one press, and back leads to the word", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await page.locator(".line-offered button").click();
  await expect(page).toHaveURL(/\/feel\?more=make\.farming$/);
  await shows(page, "Farming");
  await expect(covers(page).first()).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL(/\/feel\/farming$/);
  await expect(waits(page)).toHaveText("farming");
});

journey("covers that give an ending away stay hidden until somebody lifts the veil, also with the keyboard", ["feel"], async ({ page }) => {
  await open(page, "/feel/twists");
  await expect(eye(page)).toHaveAccessibleName("Show spoilers");
  await sky(page).focus();
  // The one thing after the planet.
  await page.keyboard.press("Tab");
  await expect(eye(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(eye(page)).toHaveAccessibleName("Hide spoilers");
  await still(page);
  await expect(page, "It throws no die").toHaveURL(/\/feel\/twists$/);
  await page.keyboard.press("Enter");
  await expect(eye(page)).toHaveAccessibleName("Show spoilers");
});

journey("a word without a spoiler has no eye", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await expect(eye(page)).toBeHidden();
});

journey("the words on a game's page lead to their place on the planet", ["game", "feel"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  const word = page.locator('a[href^="/feel/"]:visible').first();
  const address = (await word.getAttribute("href"))!;
  // A press shows some of its games first.
  await word.click();
  await page.getByRole("link", { name: /^All games with/ }).click();
  await expect(page).toHaveURL(new RegExp(`${address}$`));
  await expect(waits(page)).toHaveCount(1);
  await page.goBack();
  await shows(page, "Ashfall Keep");
});

journey("a group at the end of the list opens on the planet above it", ["feel"], async ({ page }) => {
  await open(page, "/feel");
  await list(page).click();
  await expect(covers(page).first()).toBeInViewport();
  await still(page);
  await page.getByRole("link", { name: "Creatures", exact: true }).click();
  await expect(page).toHaveURL(/\/feel\/words\/creatures$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await shows(page, "Creatures");
});

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("whoever wants less motion comes to the same words", ["feel"], async ({ page }) => {
    await open(page, "/feel");
    await openWord(page);
    await press(page, "ArrowRight");
    await openWord(page);
    await press(page, "Escape");
    await expect(waits(page)).toHaveCount(0);
  });
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone a word becomes the sentence, and back leads out of it", ["feel"], async ({ page }) => {
    await open(page, "/feel");
    await openAt(page, "farming");
    await expect(waits(page)).toHaveText("farming");
    await page.locator(".line-offered button").tap();
    await shows(page, "Farming");
    await expect(covers(page).first()).toBeInViewport();
    await page.goBack();
    await expect(waits(page)).toHaveText("farming");
    await page.goBack();
    await expect(page).toHaveURL(/\/feel$/);
    await expect(waits(page)).toHaveCount(0);
  });
});
