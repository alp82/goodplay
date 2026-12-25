import type { Locator } from "@playwright/test";
import { belowWhole } from "../../../app/word-planet/look.ts";
import type { Places } from "../../../app/word-planet/places.ts";
import { allWords as words, comeNearer, farDown, scrolls, waits } from "../support/planets.ts";
import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

// What people see first on both planets, what leads back to it, and that one planet of words goes on from page to page.

test.use({ planet: true });
// Who leaves the planet gives the graphics card back at once, and Firefox tells. The other two are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const ASKS = "What do you feel like playing?";
const header = (page: Page) => page.getByRole("banner");
const place = (page: Page, name: string) => header(page).getByRole("link", { name, exact: true });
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
  await scrolls(page, () => page.mouse.wheel(0, -2_000), (far) => far === 0);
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
  const word = await comeNearer(page);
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

for (const [path, named] of [["/", "the words"], ["/games", "All games"]] as const) {
  journey(`from all of ${named} a wheel turned outwards leads to the list, and back the other way`, [path === "/" ? "feel" : "games"], async ({ page }) => {
    await open(page, path);
    const kept = path === "/" ? "feel-planet" : "planet";
    const whole = await height(page, kept);
    await page.mouse.move(600, 300);
    const goesOn = page.evaluate(() => new Promise<boolean>((resolve) => void addEventListener("wheel", ({ defaultPrevented }) => resolve(!defaultPrevented), { once: true, passive: true })));
    await scrolls(page, () => page.mouse.wheel(0, 120), (far) => far > 60);
    expect(await goesOn, "The first turn is already for the page").toBe(true);
    await expect(async () => {
      await page.mouse.wheel(0, 120);
      await expect(covers(page).first()).toBeInViewport({ timeout: 500 });
    }).toPass();
    await still(page);
    await scrolls(page, async () => page.mouse.wheel(0, -Math.min(await farDown(page), 200)), (far) => far === 0);
    await expect(page.getByRole("button", { name: "Show the list" })).toBeInViewport();
    await expect(page).toHaveURL(path);
    expect(await height(page, kept), "The planet is as it was").toBeCloseTo(whole, 2);
    // The way nearer is still the wheel's.
    await page.mouse.wheel(0, -120);
    await expect.poll(async () => Math.abs((await height(page, kept)) - whole)).toBeGreaterThan(0.1);
    expect(await farDown(page)).toBe(0);
  });
}

journey("what scrolls a page scrolls below the planet of words, too", ["feel"], async ({ page }) => {
  await open(page, "/");
  await words(page).focus();
  const press = (key: string, moved: (far: number) => boolean) => scrolls(page, () => page.keyboard.press(key), moved);
  for (const key of ["PageDown", "End", "ArrowDown"]) {
    await press(key, (far) => far > 20);
    await still(page);
    const before = await farDown(page);
    // The space bar throws no die that nobody sees
    if (key !== "End") await press("Space", (far) => far > before);
    await press("Home", (far) => far === 0);
    await still(page);
  }
  await expect(page).toHaveURL("/");
  await expect(waits(page)).toHaveCount(0);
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

  journey("on a phone what lies far below the games is there for whoever comes near, and whoever comes back stands at the same place", ["feel", "game"], async ({ page }) => {
    await open(page, "/");
    const last = page.getByRole("navigation", { name: "All words" });
    // The first time a phone lays it out only now.
    await expect(async () => {
      // Whoever jumps there in one go comes past nothing, and the lists above it get their sizes only then. The made-up ones are far shorter than the real ones.
      // Playwright finds no way to a part of it that WebKit hasn't laid out yet.
      await last.scrollIntoViewIfNeeded();
      await still(page);
      await last.getByRole("link").first().scrollIntoViewIfNeeded();
      await expect(last.getByRole("link").first()).toBeInViewport({ timeout: 500 });
    }).toPass();
    const cover = page.locator(".results ~ section a[data-game], .results ~ section [data-game] a").first();
    await cover.scrollIntoViewIfNeeded();
    await still(page);
    const [before, far] = [(await cover.boundingBox())!, await farDown(page)];
    await cover.tap();
    await expect(page).toHaveURL(/\/game\//);
    // The address changes while the page before is still seen.
    await expect.poll(() => farDown(page)).toBe(0);
    await still(page);
    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect.poll(() => farDown(page)).toBe(far);
    expect((await cover.boundingBox())!.y).toBeCloseTo(before.y, 0);
  });

  for (const [wide, tall] of [[390, 844], [412, 915]] as const) {
    journey(`on a phone of ${wide} by ${tall} what looks up from below stands calmly under the line, and all of it is in sight`, ["feel"], async ({ page }) => {
      await page.setViewportSize({ width: wide, height: tall });
      await open(page, "/");
      const box = async (found: Locator) => (await found.boundingBox())!;
      const below = [page.getByRole("search"), page.getByRole("button", { name: "Show the list" }), page.getByRole("heading", { name: ASKS }), page.getByRole("link", { name: "Guess the game" })];
      const places = await Promise.all(below.map(box));
      for (const [k, { y }] of places.slice(1).entries()) {
        const above = places[k]!;
        expect(y - above.y - above.height, `Between ${["line and grip", "grip and question", "question and game"][k]}`).toBeGreaterThanOrEqual(8);
      }
      const last = places.at(-1)!;
      expect(tall - last.y - last.height, "Below the last of them").toBeGreaterThanOrEqual(8);
    });
  }

  test.describe("that turns nothing by itself", () => {
    // Then only a throw brings another group.
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    journey("on a phone the die lies in the free sky below all of the words, and a thumb throws it there", ["feel"], async ({ page }) => {
      await open(page, "/");
      const sky = (await words(page).boundingBox())!;
      const line = (await page.getByRole("search").boundingBox())!;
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
