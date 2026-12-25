import { covers, expect, journey, shows, test } from "../support/test.ts";

/** Before the scripts are there, or when they never come, links and forms do what they can. */
test.use({ javaScriptEnabled: false });
// The page still asks for them, and the browser refuses.
test.beforeEach(({ trouble }) => trouble.expect(/\.js doesn't arrive: csp/));

journey("without scripts a game is found, opened, and compared by side", ["feel", "games", "game"], async ({ page }) => {
  await page.goto("/");
  const search = page.getByRole("searchbox", { name: "Search for a game" });
  await search.fill("skerry");
  await search.press("Enter");
  await shows(page, 'Games for "skerry"');
  await covers(page).getByRole("link", { name: /Skerry Light/ }).click();
  await shows(page, "Skerry Light");
  await page.getByRole("navigation", { name: "Whose scores count" }).first().getByRole("link", { name: "Players" }).click();
  await expect(page).toHaveURL(/side=players/);
  await expect(page.getByRole("navigation", { name: "Whose scores count" }).first().locator("[aria-current]")).toHaveText("Players");
});

journey("without scripts the filters have a button", ["games"], async ({ page }) => {
  await page.goto("/games");
  await page.getByLabel("Genre").selectOption("puzzle");
  await page.getByRole("button", { name: "Show games" }).first().click();
  await expect(page).toHaveURL(/genre=puzzle/);
  await shows(page, "Puzzle");
});

journey("without scripts a shared sentence reads the same, and keeps to a platform", ["feel"], async ({ page }) => {
  await page.goto("/feel?like=1&less=feel.fear");
  await shows(page, "Like Ashfall Keep, but less fear");
  await expect(covers(page).first()).toBeVisible();
  await page.getByRole("combobox", { name: "Platform" }).selectOption({ index: 1 });
  await page.getByRole("button", { name: "Show games" }).first().click();
  await expect(page).toHaveURL(/like=1.*platform=|platform=.*like=1/);
  await shows(page, "Like Ashfall Keep, but less fear");
});

journey("without scripts every word is a link in its group", ["feel"], async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Creatures", exact: true }).click();
  await shows(page, "Creatures");
  const word = page.locator("main").getByRole("link", { name: "with dragons", exact: true });
  await word.click();
  await expect(page).toHaveURL(/\/feel\/with-dragons$/);
  await shows(page, "With dragons");
});

journey("without scripts the page about somebody's own games leads to one that works", ["for-you", "feel"], async ({ page }) => {
  await page.goto("/for-you");
  await shows(page, "Games for you need JavaScript");
  await page.getByRole("link", { name: "Games by feel" }).click();
  await shows(page, "What do you feel like playing?");
});

journey("without scripts a cover that doesn't come is an empty panel and no torn picture", ["games"], async ({ page, trouble }) => {
  trouble.expect(/\/pictures\/.*503/, /Failed to load resource/);
  // Our own server answers here, and nobody gives it a picture.
  await page.context().unrouteAll();
  await page.goto("/games");
  const cover = covers(page).first().locator("img");
  // A browser gives a torn picture no width.
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
});

journey("without scripts Top games has filters, orders and pages", ["charts"], async ({ page }) => {
  await page.goto("/top-games");
  await page.getByLabel("Genre").selectOption("puzzle");
  await page.getByRole("button", { name: "Show games" }).first().click();
  await expect(page).toHaveURL(/\/top-games\?.*genre=puzzle/);
  await shows(page, "The best puzzle games");
  await page.getByRole("navigation", { name: "Order" }).getByRole("link", { name: "Newest" }).click();
  await shows(page, "The newest puzzle games");
  await page.goto("/top-games?sort=newest");
  const first = await covers(page).first().getAttribute("data-game");
  await page.getByRole("link", { name: "Next page" }).click();
  await expect(page).toHaveURL(/page=2/);
  await expect(page.locator(`.brick[data-game="${first}"]`)).toHaveCount(0);
});
