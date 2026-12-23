import { covers, expect, journey, open, type Page, shows, still } from "../support/test.ts";

const switchOf = (page: Page) => page.getByRole("navigation", { name: "Whose scores count" }).first();
const chosen = (page: Page) => switchOf(page).locator("[aria-current]");
/** How big each cover of the first wall hangs, by its game. */
const sizes = (page: Page) => page.locator(".wall").first().locator(".brick:not([inert])").evaluateAll((bricks) => bricks.map((brick) => `${(brick as HTMLElement).dataset.game} ${(brick as HTMLElement).dataset.size}`).toSorted().join());

journey("the covers follow whose scores count, on every page", ["start", "game", "games"], async ({ page }) => {
  await open(page, "/");
  const forBoth = await sizes(page);
  await switchOf(page).getByRole("link", { name: "Critics" }).click();
  await expect(chosen(page)).toHaveText("Critics");
  await expect(page).toHaveURL(/side=critics/);
  await expect.poll(() => sizes(page), "Some covers are bigger or smaller for critics").not.toBe(forBoth);
  const forCritics = await sizes(page);
  await switchOf(page).getByRole("link", { name: "Players" }).click();
  await expect(chosen(page)).toHaveText("Players");
  await expect.poll(() => sizes(page), "Some covers are bigger or smaller for players").not.toBe(forCritics);
  await still(page);
  await covers(page).first().getByRole("link").click();
  await expect(page).toHaveURL(/\/game\/.*side=players/);
  await still(page);
  await expect(chosen(page)).toHaveText("Players");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
  await shows(page, "All games");
  await expect(chosen(page)).toHaveText("Players");
  await page.reload();
  await expect(chosen(page)).toHaveText("Players");
  await switchOf(page).getByRole("link", { name: "Both" }).click();
  await expect(page).toHaveURL(/\/games$/);
});

journey("going back leaves the page, and doesn't walk through every side", ["start", "games"], async ({ page }) => {
  await open(page, "/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
  await shows(page, "All games");
  for (const side of ["Critics", "Players", "Critics"]) {
    await switchOf(page).getByRole("link", { name: side }).press("Enter");
    await expect(chosen(page)).toHaveText(side);
  }
  await page.goBack();
  await shows(page, "What do you feel like playing?");
});
