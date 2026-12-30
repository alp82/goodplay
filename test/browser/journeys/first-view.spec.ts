import type { Locator } from "@playwright/test";
import sharp from "sharp";
import { belowWhole } from "../../../app/word-planet/look.ts";
import type { Places } from "../../../app/word-planet/places.ts";
import { allWords as words, comeNearer, farDown, fillsTheWindow, height, planetIsThere, waits } from "../support/planets.ts";
import { expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

// What people see first on both planets, what leads back to it, and that one planet of words goes on from page to page.

// In half as many pixels a computer without a graphics card draws a planet much faster.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// Who leaves the planet gives the graphics card back at once, and Firefox tells. The other two are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const ASKS = "What do you feel like playing?";
const header = (page: Page) => page.getByRole("banner");
const place = (page: Page, name: string) => header(page).getByRole("link", { name, exact: true });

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

  await place(page, "GoodPlay").click();
  await expect(page).toHaveURL("/");
  await expect(waits(page)).toHaveCount(0);
  await shows(page, ASKS);
  await still(page);
  expect(await height(page, "feel-planet"), "All of it is in sight").toBe(0);
  expect(await isSame()).toBe(true);
});

journey("the first view of the words stands still, and only back leads nearer again", ["feel", "for-you"], async ({ page }) => {
  await open(page, "/");
  expect(await height(page, "feel-planet")).toBe(0);
  const word = await comeNearer(page);
  await place(page, "For you").click();
  await expect(page).toHaveURL("/for-you");
  await page.goBack();
  await expect(waits(page)).toHaveText(word);
  await page.goForward();
  await expect(place(page, "For you"), "The next page is there").toHaveAttribute("aria-current", "page");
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

  // On a busy computer the planet sets off a while after the press.
  await place(page, "All games").click();
  await expect.poll(() => height(page, "planet")).toBeCloseTo(whole, 2);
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

journey("the address of a group opens it on the planet, and from there somebody comes to its words", ["feel"], async ({ page }) => {
  await open(page, "/feel/words/creatures");
  await shows(page, "Creatures");
  await fillsTheWindow(page);
  await comeNearer(page);
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
});

for (const [path, named] of [["/", "the words"], ["/games", "All games"]] as const) {
  journey(`from all of ${named} a wheel turned outwards leads nowhere, and the other way nearer`, [path === "/" ? "feel" : "games"], async ({ page }) => {
    await open(page, path);
    const kept = path === "/" ? "feel-planet" : "planet";
    const whole = await height(page, kept);
    await page.mouse.move(600, 300);
    for (let turn = 0; turn < 3; turn += 1) await page.mouse.wheel(0, 120);
    await still(page);
    expect(await farDown(page)).toBe(0);
    await fillsTheWindow(page);
    await expect(page).toHaveURL(path);
    expect(await height(page, kept), "The planet is as it was").toBeCloseTo(whole, 2);
    await page.mouse.wheel(0, -120);
    await expect.poll(async () => Math.abs((await height(page, kept)) - whole)).toBeGreaterThan(0.1);
  });
}

/** How bright something is for an eye, from 0 to 1. */
const linear = (part: number) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4);
/** The brightest there is in a part of the window. */
async function brightest(page: Page, clip: { x: number; y: number; width: number; height: number }): Promise<number> {
  const data = await sharp(await page.screenshot({ clip })).removeAlpha().raw().toBuffer();
  let most = 0;
  for (let at = 0; at < data.length; at += 3) most = Math.max(most, 0.2126 * linear(data[at]!) + 0.7152 * linear(data[at + 1]!) + 0.0722 * linear(data[at + 2]!));
  return most;
}
/** How bright the credits are as they are drawn, which is the same wherever the planet is, and how well they can be read against the brightest that it has behind them now. */
async function credits(page: Page): Promise<() => Promise<number>> {
  const row = page.locator(".credits");
  const [first, last] = [(await row.locator("a:visible").first().boundingBox())!, (await row.locator("a:visible").last().boundingBox())!];
  const clip = { x: first.x, y: first.y, width: last.x + last.width - first.x, height: first.height };
  const letters = await brightest(page, clip);
  await row.evaluate((element) => (element.style.opacity = "0"));
  return async () => (letters + 0.05) / ((await brightest(page, clip)) + 0.05);
}

test.describe("where nothing moves by itself", () => {
  // The names of the wheels came below the line here.
  test.use({ contextOptions: { reducedMotion: "reduce" }, viewport: { width: 1024, height: 768 } });

  journey("the credits can be read from the wall of a word out to the whole planet", ["feel"], async ({ page }) => {
    await open(page, "/feel/farming");
    await planetIsThere(page);
    await words(page).focus();
    await page.keyboard.press("ArrowUp");
    await expect.poll(() => height(page, "feel-planet")).toBe(8);
    const readable = await credits(page);
    for (const step of [8, 6, 5, 3, 0]) {
      await expect.poll(() => height(page, "feel-planet")).toBe(step);
      expect(await readable(), `At ${step}`).toBeGreaterThan(4);
      if (step > 0) await words(page).press("ArrowDown");
    }
  });
});

test.describe("on a phone in all pixels", () => {
  // Small letters lose their light in fewer of them.
  test.use({ phone: true, deviceScaleFactor: 1 });

  journey("on a phone the credits can be read before a word and its games", ["feel"], async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/feel/farming");
    await planetIsThere(page);
    const readable = await credits(page);
    expect(await readable(), "Before the word").toBeGreaterThan(4);
    await words(page).focus();
    await page.keyboard.press("ArrowDown");
    await still(page);
    expect(await readable(), "Before the words of its group").toBeGreaterThan(4);
  });
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone the name leads back to the first view as well", ["feel"], async ({ page }) => {
    // On a narrower one "By feel" stands for it.
    await page.setViewportSize({ width: 412, height: 800 });
    await open(page, "/feel/farming");
    await expect(waits(page)).toHaveText("farming");
    await place(page, "GoodPlay").tap();
    await expect(page).toHaveURL("/");
    await expect(waits(page)).toHaveCount(0);
    await still(page);
    expect(await height(page, "feel-planet")).toBe(0);
  });

  for (const [wide, tall] of [[390, 844], [412, 915]] as const) {
    journey(`on a phone of ${wide} by ${tall} the line and the links below it stand calmly, and all of it is in sight`, ["feel"], async ({ page }) => {
      await page.setViewportSize({ width: wide, height: tall });
      await open(page, "/");
      const box = async (found: Locator) => (await found.boundingBox())!;
      const below = [page.locator(".line"), page.locator(".credits")];
      const places = await Promise.all(below.map(box));
      const [above, last] = places as [(typeof places)[number], (typeof places)[number]];
      expect(last.y - above.y - above.height, "Between the line and the links").toBeGreaterThanOrEqual(0);
      expect(tall - last.y - last.height, "Below the last of them").toBeGreaterThanOrEqual(0);
      await fillsTheWindow(page);
    });
  }

  for (const [address, search, places] of [["/top-games", /^Search/, ["By feel", "All games", "Top games", "For you"]], ["/de/top-games", /^Suchen/, ["Nach Gefühl", "Alle Spiele", "Top-Spiele", "Für dich"]]] as const) journey(`the menu at ${address} is one line on every phone, also with large type, and each place in it takes a thumb`, ["charts"], async ({ page }) => {
    await open(page, address);
    const all = header(page).locator("a:visible, search, .door");
    for (const type of ["100%", "130%"]) {
      for (const width of [360, 372, 390, 412]) {
        await page.setViewportSize({ width, height: 800 });
        await page.evaluate((size) => void (document.documentElement.style.fontSize = size), type);
        await expect(all).toHaveText([...(width > 404 ? ["GoodPlay"] : []), search, ...places, ""]);
        const boxes = await all.evaluateAll((links) => links.map((link) => link.getBoundingClientRect().toJSON() as DOMRect));
        const at = `${width} pixels, type at ${type}`;
        expect(new Set(boxes.map(({ y, height: tall }) => Math.round(y + tall / 2))).size, `Lines at ${at}`).toBe(1);
        for (const { width: wide, height: tall } of boxes) expect(Math.min(wide, tall), `A thumb at ${at}`).toBeGreaterThanOrEqual(43.5);
        for (const [k, { right }] of boxes.entries()) expect(boxes[k + 1]?.left ?? width, `Nothing lies on what is beside it at ${at}`).toBeGreaterThanOrEqual(right - 0.5);
        const [feel, games, top] = boxes.slice(-5);
        expect(Math.min(games!.left - feel!.right, top!.left - games!.right), `Between the words at ${at}`).toBeGreaterThan(8);
        expect(await page.evaluate(() => window.eyes.sideways())).toEqual([]);
      }
    }
  });

  test.describe("that turns nothing by itself", () => {
    // Then only a throw brings another group.
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    journey("on a phone the die lies in the free sky below all of the words, and a thumb throws it there", ["feel"], async ({ page }) => {
      await open(page, "/");
      const sky = (await words(page).boundingBox())!;
      const line = (await page.locator(".line").boundingBox())!;
      const room = { play: { wide: sky.width, tall: line.y - 10 - sky.y, isPhone: true }, scale: sky.width / 390 } as Places;
      const told = words(page).locator("output");
      await expect(told).not.toBeEmpty();
      const before = (await told.textContent())!;
      await page.touchscreen.tap(sky.x + sky.width / 2, sky.y + belowWhole(room));
      await expect(told).not.toHaveText(before);
      await expect(page).toHaveURL("/");
    });
  });
});
