import type { LaunchOptions } from "@playwright/test";
import { covers, expect, journey, open, shows, test } from "../support/test.ts";
import { WEBKIT } from "../support/webkit.ts";

/** Browsers that refuse WebGL themselves, as on a computer whose graphics card they don't trust. */
const REFUSES: Record<string, LaunchOptions> = {
  chromium: { args: ["--disable-3d-apis"] },
  firefox: { firefoxUserPrefs: { "webgl.disabled": true } },
  webkit: WEBKIT,
};

test.use({ planet: true, launchOptions: [async ({ browserName }, use) => use(REFUSES[browserName]!), { scope: "worker" }] });

// Every other word in the console is one of ours, and fails the walk.
test.beforeEach(({ browserName, trouble }) => {
  if (browserName === "firefox") trouble.expect(/Failed to create WebGL context: WebGL is currently disabled/);
});

journey("where the browser refuses to draw the planet, the list is the page, and a search and a game open as ever", ["games", "charts", "game"], async ({ page, browserName }) => {
  // WebKit has no switch for it.
  if (browserName === "webkit") {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
  }
  await open(page, "/games");
  expect(await page.evaluate(() => document.createElement("canvas").getContext("webgl2"))).toBeNull();
  await expect(covers(page).first()).toBeInViewport();
  await expect(page.locator(".planet")).toBeHidden();
  await expect(page.locator(".planet canvas")).toHaveCount(0);
  await open(page, "/games?q=skerry+light");
  await expect(covers(page).first()).toBeInViewport();
  await page.getByRole("navigation", { name: "Order" }).getByRole("link", { name: "Best", exact: true }).click();
  await shows(page, 'The best games for “skerry light”');
  await page.goBack();
  await shows(page, 'Games for "skerry light"');
  await covers(page).getByRole("link", { name: "Skerry Light", exact: false }).first().click();
  await shows(page, /Skerry Light/);
});

journey("where the browser refuses to draw the planet of words, a word's games and all other words are the page", ["feel"], async ({ page, browserName }) => {
  if (browserName === "webkit") {
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = () => null;
    });
  }
  await open(page, "/feel/farming");
  await shows(page, "Farming");
  await expect(covers(page).first()).toBeInViewport();
  await expect(page.locator(".planet")).toBeHidden();
  await page.getByRole("link", { name: "Creatures", exact: true }).click();
  await shows(page, "Creatures");
});
