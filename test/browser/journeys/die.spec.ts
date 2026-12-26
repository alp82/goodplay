import { allWords, height, planetIsThere, waits } from "../support/planets.ts";
import { expect, journey, open, type Page, test } from "../support/test.ts";

// The die before the whole planet of words: it turns the wheel and leads one step nearer, as one movement.

// In half as many pixels a slow computer draws the planet more than twice as fast, see phone-wheel.spec.ts.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const [WHOLE, GROUPS] = [0, 3];
/** How near one is, and the word before one. The planet keeps both for whoever comes back. */
const place = (page: Page) => page.evaluate(() => {
  sessionStorage.removeItem("feel-planet");
  dispatchEvent(new PageTransitionEvent("pagehide"));
  return (JSON.parse(sessionStorage.getItem("feel-planet")!) as { place: { word: string; z: number } }).place;
});
/** Waits until the wheel stands, and gives the word before one. Before the whole planet it never does. */
async function rests(page: Page): Promise<string> {
  let [before, now] = ["", ""];
  await expect.poll(async () => {
    [before, now] = [now, (await place(page)).word];
    return now === before;
  }, { message: "The wheel comes to rest", intervals: [700] }).toBe(true);
  return now;
}
async function begins(page: Page): Promise<void> {
  await open(page, "/");
  await planetIsThere(page);
  expect(await height(page, "feel-planet")).toBe(WHOLE);
  await allWords(page).focus();
}
/** Each throw from the whole planet leads to its groups, and the next one only on to another word there. */
async function leadsOneStepNearer(page: Page): Promise<void> {
  await begins(page);
  await page.keyboard.press("Space");
  await expect.poll(() => height(page, "feel-planet")).toBe(GROUPS);
  const first = await rests(page);
  await page.keyboard.press("Space");
  await expect.poll(async () => (await place(page)).word).not.toBe(first);
  await rests(page);
  expect(await height(page, "feel-planet"), "From there it only turns").toBe(GROUPS);
  await expect(waits(page)).toHaveCount(0);
  await expect(page).toHaveURL("/");
}

journey("before the whole planet the die leads one step nearer, and from there it only turns", ["feel"], ({ page }) => leadsOneStepNearer(page));

journey("a key takes over while the die leads nearer", ["feel"], async ({ page }) => {
  await begins(page);
  await page.keyboard.press("Space");
  await page.keyboard.press("Escape");
  await expect.poll(() => height(page, "feel-planet"), "Escape leads out again").toBe(WHOLE);
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => height(page, "feel-planet"), "An arrow goes on from where the die leads").toBeGreaterThan(GROUPS);
});

journey("a hand catches the wheel while the die leads nearer", ["feel"], async ({ page }) => {
  await begins(page);
  await page.keyboard.press("Space");
  await page.mouse.move(690, 300);
  await page.mouse.down();
  await expect.poll(() => height(page, "feel-planet"), "It still comes to the groups").toBe(GROUPS);
  const caught = await rests(page);
  await page.mouse.move(290, 330, { steps: 8 });
  await expect.poll(async () => (await place(page)).word, "The same hand turns it on").not.toBe(caught);
  await page.mouse.up();
});

test.describe("on a phone", () => {
  test.use({ phone: true });
  journey("on a phone the die leads from the whole planet to the fan, and from there it only turns", ["feel"], ({ page }) => leadsOneStepNearer(page));
});

test.describe("where nothing moves by itself", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });
  journey("with less motion the die leads nearer as well", ["feel"], ({ page }) => leadsOneStepNearer(page));
});
