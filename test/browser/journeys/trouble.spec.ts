import { PANEL } from "../../../core/pictures/address.ts";
import { covers, expect, holdBack, journey, open, type Page, shows, still, test } from "../support/test.ts";

const field = (page: Page) => page.getByRole("textbox", { name: /a feeling/i });
const own = (page: Page) => page.getByRole("region", { name: "Games for you" });

journey("a slow answer says that something is on its way, and the page stays usable", ["start", "games"], async ({ page }) => {
  await open(page, "/");
  const letGo = await holdBack(page, /\/games\.data/);
  const main = page.getByRole("navigation", { name: "Main" });
  await main.getByRole("link", { name: "All games" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-loading", "true");
  await shows(page, "What do you feel like playing?");
  // An answer that never comes keeps nobody from going elsewhere.
  await page.getByRole("contentinfo").getByRole("link", { name: "How the score works" }).click();
  await shows(page, "How the score works");
  await letGo();
  await main.getByRole("link", { name: "All games" }).click();
  await shows(page, "All games");
});

journey("the server goes away on the way to a page, and comes back", ["start", "games"], async ({ page, trouble }) => {
  trouble.expect(/\.data/, /Failed to fetch|NetworkError|Load failed|access control/i);
  await open(page, "/");
  await page.route(/\/games\.data/, (route) => route.abort("connectionrefused"));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
  await shows(page, "Something went wrong");
  await page.getByRole("link", { name: "Try again" }).click();
  await shows(page, "All games");
  await still(page);
});

journey("the server is away while somebody types a feeling", ["feel"], async ({ page, trouble }) => {
  trouble.expect(/\/feel\//, /Failed to load resource/);
  await open(page, "/feel");
  await page.route(/\/feel\/suggest/, (route) => route.abort("connectionrefused"));
  await field(page).fill("zzzz");
  await expect(page.locator(".found-none")).toHaveText("The answer didn’t arrive.");
  await field(page).fill("tension");
  await page.keyboard.press("Enter");
  await shows(page, "Tension");
  await page.unroute(/\/feel\/suggest/);
  await field(page).fill("skerry");
  await expect(page.getByRole("list", { name: "What this could be" }).getByRole("button", { name: /Skerry Light/ })).toBeVisible();
});

journey("the server is away while somebody names a game that they loved", ["for-you"], async ({ page, trouble }) => {
  trouble.expect(/\/taste\/named/, /Failed to load resource|Failed to fetch|NetworkError|Load failed|access control/i);
  await open(page, "/for-you");
  await page.route(/\/taste\/named/, (route) => route.abort("connectionrefused"));
  const name = page.getByRole("textbox", { name: "The name of a game" });
  await name.fill("skerry");
  await expect(page.locator(".found-none")).toHaveText("The games didn’t arrive.");
  await shows(page, "What have you loved?");
  await page.unroute(/\/taste\/named/);
  await name.fill("skerry l");
  await page.getByRole("list", { name: "Games with this name" }).getByRole("button", { name: /Skerry Light/ }).click();
  await expect(page.locator(".taste-note output")).toContainText("Loved it: Skerry Light");
});

test.describe("for somebody who has said something", () => {
  test.use({ said: { loved: [1, 10, 12], no: [16] } });

  journey("their games don't arrive, and do when they try again", ["for-you"], async ({ page, trouble }) => {
    trouble.expect(/\/taste\//, /Failed to load resource/);
    await page.route(/\/taste\/games/, (route) => route.fulfill({ status: 503, body: "" }));
    await open(page, "/for-you");
    await expect(page.getByRole("alert")).toContainText("Your games didn’t arrive.");
    await page.unroute(/\/taste\/games/);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(own(page)).toBeVisible();
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  journey("a game's page stays whole when the answer about them doesn't arrive", ["game"], async ({ page, trouble }) => {
    trouble.expect(/\/taste\//, /Failed to load resource/);
    await page.route(/\/taste\/match/, (route) => route.abort("connectionreset"));
    await open(page, "/game/9");
    const take = page.getByRole("region", { name: "You and this game" });
    await expect(take).toContainText("The answer didn’t arrive.");
    await page.unroute(/\/taste\/match/);
    await take.getByRole("button", { name: "Try again" }).click();
    await expect(take).not.toContainText("didn’t arrive");
  });

  journey("something else than a taste in the storage is no trouble", ["for-you"], async ({ page }) => {
    await page.addInitScript(() => location.protocol.startsWith("http") && localStorage.setItem("goodplay.taste", "{not a taste"));
    await open(page, "/for-you");
    await shows(page, "What have you loved?");
  });
});

for (const [how, why] of [["full", "QuotaExceededError"], ["blocked", "SecurityError"]] as const) {
  journey(`a storage that is ${how} is said, and everything still works`, ["for-you", "start"], async ({ page }) => {
    await page.addInitScript(({ isBlocked, name }) => {
      const refuse = () => {
        throw new DOMException("The test refuses", name);
      };
      if (isBlocked) Object.defineProperty(window, "localStorage", { get: refuse });
      else Storage.prototype.setItem = refuse;
    }, { isBlocked: how === "blocked", name: why });
    await open(page, "/for-you");
    const table = page.getByRole("list", { name: "Games to say something about" });
    for (const missing of [/Two more/, /One more/, /You seem to go for|3 games you loved/]) {
      await table.getByRole("button", { name: /^Loved it: / }).first().click();
      await expect(page.locator(".dock-says")).toHaveText(missing);
      await still(page);
    }
    await expect(page.locator(".taste-note output")).toContainText("Gone when you close this page");
    await page.getByRole("button", { name: "Games for you" }).click();
    await expect(own(page)).toBeVisible();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
    await shows(page, "All games");
    await expect(covers(page).first()).toBeVisible();
  });
}

journey("covers that never arrive leave the names", ["games", "game"], async ({ page, trouble }) => {
  trouble.expect(/\/pictures\//, /Failed to load resource/);
  await page.route("**/pictures/**", (route) => route.abort("failed"));
  await open(page, "/games");
  const cover = covers(page).first();
  await expect(cover.locator(".game-name")).toBeVisible();
  const name = await cover.locator(".game-name").getAttribute("title");
  await cover.getByRole("link").click();
  await shows(page, name!);
});

/** What the server says while IGDB doesn't give it a picture. */
const NOT_NOW = { status: 503, contentType: "image/png", headers: { "Cache-Control": "no-store" }, body: Buffer.from(PANEL.split(",")[1]!, "base64") };

journey("a cover that doesn't come leaves the initials, and comes later by itself", ["for-you"], async ({ page, trouble }) => {
  trouble.expect(/\/pictures\/.*503/, /Failed to load resource/);
  await page.route(/\/pictures\/[^?]+$/, (route) => route.fulfill(NOT_NOW));
  await open(page, "/for-you");
  const table = page.getByRole("list", { name: "Games to say something about" });
  await expect(table.locator(".cover-missing").first()).toBeVisible();
  await expect(table.locator(".cover img")).toHaveCount(0);
  await expect(table.locator(".cover img").first()).toHaveJSProperty("complete", true, { timeout: 15_000 });
  // The small one on the dock comes from where the large one was found.
  await table.locator(".tile:has(.cover img)").first().click();
  await expect(page.locator(".dock-covers img")).toHaveAttribute("src", /again=1/);
});

journey("a small cover that never arrives keeps its place without a torn picture", ["for-you"], async ({ page, trouble }) => {
  trouble.expect(/\/pictures\//, /Failed to load resource/);
  await page.route("**/pictures/**", (route) => route.abort("failed"));
  await open(page, "/for-you");
  await page.getByRole("textbox", { name: "The name of a game" }).fill("tide");
  const small = page.locator(".found-cover img").first();
  await expect(small).toHaveAttribute("src", /^data:image/);
  await expect(small).toHaveJSProperty("complete", true);
  expect(await small.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
});

test.describe("somebody's own wall", () => {
  test.use({ said: { loved: [5, 6, 8, 9] } });
  journey("the small covers of the games that it comes from keep their place, too", ["for-you"], async ({ page, trouble }) => {
    trouble.expect(/\/pictures\//, /Failed to load resource/);
    await page.route("**/pictures/**", (route) => route.abort("failed"));
    await open(page, "/for-you");
    const small = page.locator(".because img");
    await expect(small.first()).toBeAttached();
    await expect(small.and(page.locator(':not([src^="data:image/"])'))).toHaveCount(0);
    // A browser gives a torn picture no width.
    await expect(small.first()).toHaveJSProperty("complete", true);
    expect(await small.first().evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  });
});
