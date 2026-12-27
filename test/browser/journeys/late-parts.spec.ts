import { draws } from "../support/planets.ts";
import { expect, holdBack, journey, open, shows, still, test } from "../support/test.ts";

// The wall on For you comes later than its page, with styles of its own.

test.use({ said: { loved: [1, 10, 12] } });

const PARTS = [["styles", /\/assets\/own-[\w-]{8}\.css$/], ["script", /\/assets\/own-[\w-]{8}\.js$/]] as const;

for (const [what, file] of PARTS) {
  journey(`whoever leaves while the ${what} of the wall are still on their way breaks nothing`, ["about", "for-you"], async ({ page, browserName }) => {
    await open(page, "/about");
    const letGo = await holdBack(page, file);
    const asks = page.waitForRequest(file);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "For you" }).click();
    await asks;
    // The page is there, and only its wall is missing.
    await expect(page.locator("main.for-you")).toBeAttached();
    await still(page);
    // The browser breaks it off as soon as somebody goes, and the page stays until the next one answers. In Firefox React still said then that the page is broken, so that one gets the time for it.
    const breaksOff = page.waitForEvent("requestfailed", (request) => file.test(request.url()));
    if (browserName === "firefox") {
      await page.route("**/about", async (route) => {
        await breaksOff;
        await draws(page, { pictures: 12, long: 200 });
        await route.continue();
      });
    }
    await page.goto("/about");
    await breaksOff;
    await letGo();
    await shows(page, /./);
  });

  journey(`where the ${what} of the wall don't come the first time, it is there a moment later`, ["about", "for-you"], async ({ page, trouble }) => {
    // The browser tells of the one that was lost.
    trouble.expect(/\/own-[\w-]{8}\.(css|js)/, /Failed to load resource/);
    await open(page, "/about");
    let isLost = false;
    await page.route(file, (route) => {
      if (isLost) return route.fallback();
      isLost = true;
      return route.abort("connectionfailed");
    });
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "For you" }).click();
    await expect(page.locator(".wall .brick").first()).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
    expect(isLost).toBe(true);
  });
}
