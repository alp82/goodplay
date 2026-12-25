import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

// What people see first on both planets, what leads back to it, and that one planet of words goes on from page to page.

test.use({ planet: true });
// Who leaves the planet gives the graphics card back at once, and Firefox tells. The other two are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const ASKS = "What do you feel like playing?";
const words = (page: Page) => page.getByRole("application", { name: "All words" });
const waits = (page: Page) => page.locator(".line-offered .line-own");
const header = (page: Page) => page.getByRole("banner");
const place = (page: Page, name: string) => header(page).getByRole("link", { name, exact: true });
const farDown = (page: Page) => page.evaluate(() => scrollY);
/** How near somebody is, once the planet rests. Each keeps it for whoever comes back. */
async function height(page: Page, planet: "feel-planet" | "planet"): Promise<number> {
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

async function comeNearer(page: Page): Promise<void> {
  await words(page).focus();
  await expect(async () => {
    if ((await waits(page).count()) === 0) await page.keyboard.press("ArrowUp");
    await still(page);
    await expect(waits(page)).toHaveCount(1, { timeout: 2_500 });
  }).toPass();
  await still(page);
}

journey("one planet goes on between the start page, a word and a search, and the name leads back to all of it", ["feel"], async ({ page }) => {
  await open(page, "/");
  const canvas = await words(page).locator("canvas").elementHandle();
  const isSame = () => page.evaluate((first) => document.querySelector(".word-planet canvas") === first, canvas);
  await comeNearer(page);
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await page.goForward();
  await expect(waits(page)).toHaveCount(1);
  expect(await isSame(), "It is the planet from the beginning").toBe(true);

  await page.getByRole("button", { name: "Show the list" }).click();
  await expect(covers(page).first()).toBeInViewport();
  await page.mouse.move(600, 500);
  await page.mouse.wheel(0, -2_000);
  await expect(place(page, "GoodPlay")).toBeInViewport();
  await still(page);
  await place(page, "GoodPlay").click();
  await expect(page).toHaveURL("/");
  await expect(waits(page)).toHaveCount(0);
  await shows(page, ASKS);
  await expect.poll(() => farDown(page)).toBe(0);
  await still(page);
  expect(await height(page, "feel-planet"), "All of it is in sight").toBe(0);
  expect(await isSame()).toBe(true);
});

journey("the first view of the words stands still, and only back leads nearer again", ["feel", "for-you"], async ({ page }) => {
  await open(page, "/");
  expect(await height(page, "feel-planet")).toBe(0);
  await comeNearer(page);
  const word = (await waits(page).textContent())!;
  await place(page, "For you").click();
  await expect(page).toHaveURL("/for-you");
  await page.goBack();
  await expect(waits(page)).toHaveText(word);
  await page.goForward();
  await place(page, "By feel").click();
  await expect(words(page)).toBeVisible();
  await still(page);
  await expect(waits(page)).toHaveCount(0);
  expect(await height(page, "feel-planet")).toBe(0);
});

journey("All games opens with the whole planet, and only back leads to where somebody was", ["games", "for-you"], async ({ page }) => {
  await open(page, "/games");
  await expect(page.getByRole("button", { name: "Closer" })).toBeVisible();
  await still(page);
  const whole = await height(page, "planet");
  await page.getByRole("button", { name: "Further away" }).click();
  await still(page);
  expect(await height(page, "planet"), "Nobody goes further away than that").toBeCloseTo(whole, 2);

  await page.getByRole("button", { name: "Closer" }).click();
  await still(page);
  const near = await height(page, "planet");
  await place(page, "For you").click();
  await expect(page).toHaveURL("/for-you");
  expect(near).toBeLessThan(whole * 0.7);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Closer" })).toBeVisible();
  await still(page);
  expect(await height(page, "planet")).toBeCloseTo(near, 2);

  await place(page, "All games").click();
  await still(page);
  expect(await height(page, "planet")).toBeCloseTo(whole, 2);
});

journey("a word that doesn't come leaves the planet alone, and comes later by itself", ["feel"], async ({ page, trouble }) => {
  trouble.expect(/\.data.* answers with 503/, /status of 503/);
  await open(page, "/");
  let [isDown, asked] = [true, 0];
  await page.route(/\/feel\/.*\.data/, (route) => {
    asked += 1;
    return isDown ? route.fulfill({ status: 503, body: "" }) : route.continue();
  });
  await words(page).focus();
  await expect(async () => {
    if (asked === 0) await page.keyboard.press("ArrowUp");
    await expect.poll(() => asked, { timeout: 1_500 }).toBeGreaterThan(0);
  }).toPass();
  const before = asked;
  await expect.poll(() => asked, { message: "It asks again" }).toBeGreaterThan(before);
  await expect(words(page)).toBeVisible();
  isDown = false;
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
  await expect(waits(page)).toHaveCount(1);
});

journey("a group from the list opens also while a word is open", ["feel"], async ({ page }) => {
  await open(page, "/");
  await comeNearer(page);
  await page.getByRole("link", { name: "Creatures", exact: true }).click();
  await expect(page).toHaveURL(/\/feel\/words\/creatures$/);
  await still(page);
  await shows(page, "Creatures");
  await expect(page).toHaveURL(/\/feel\/words\/creatures$/);
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone the name leads back to the first view as well", ["feel"], async ({ page }) => {
    await open(page, "/feel/farming");
    await expect(waits(page)).toHaveText("farming");
    await place(page, "GoodPlay").tap();
    await expect(page).toHaveURL("/");
    await expect(waits(page)).toHaveCount(0);
    await still(page);
    expect(await height(page, "feel-planet")).toBe(0);
  });
});
