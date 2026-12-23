import { covers, expect, journey, shows, test } from "../support/test.ts";

/** Before the scripts are there, or when they never come, links and forms do what they can. */
test.use({ javaScriptEnabled: false });
// The page still asks for them, and the browser refuses.
test.beforeEach(({ trouble }) => trouble.expect(/\.js doesn't arrive: csp/));

journey("without scripts a game is found, opened, and compared by side", ["start", "games", "game"], async ({ page }) => {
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
  await page.getByLabel("Platform").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Show games" }).first().click();
  await expect(page).toHaveURL(/like=1.*platform=|platform=.*like=1/);
  await shows(page, "Like Ashfall Keep, but less fear");
});

journey("without scripts the cards turn over", ["draw", "game"], async ({ page }) => {
  await page.goto("/draw");
  for (const pile of ["a feeling", "something to do", "a place"]) await page.getByRole("link", { name: `Turn over ${pile}` }).click();
  await shows(page, "Play one of these games");
  const game = page.locator(".drawn-games a").first();
  const name = await game.locator("bdi").innerText();
  await game.click();
  await shows(page, name);
});

journey("without scripts the page about somebody's own games leads to one that works", ["for-you", "feel"], async ({ page }) => {
  await page.goto("/for-you");
  await shows(page, "Games for you need JavaScript");
  await page.getByRole("link", { name: "Find by feel" }).last().click();
  await shows(page, "What do you feel like playing?");
});
