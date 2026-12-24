import { covers, expect, holdBack, journey, open, type Page, shows, still, test } from "../support/test.ts";

const ASKS = "What do you feel like playing?";
const field = (page: Page) => page.getByRole("textbox", { name: /a feeling/i });
const own = (page: Page) => page.locator(".own-row");
const ownGames = (page: Page) => own(page).locator(".brick").filter({ visible: true });
/** Where the wall for everybody begins on the page. */
const wallAt = (page: Page) => page.locator(".feel-wall").evaluate((wall) => Math.round(wall.getBoundingClientRect().top + scrollY));

journey("an idea on the start page begins a sentence at once, and going back leads home", ["feel"], async ({ page }) => {
  await open(page, "/");
  const letGo = await holdBack(page, /\/feel\.data/);
  const idea = page.getByRole("list", { name: "Ideas" }).getByRole("button").first();
  const word = (await idea.innerText()).trim();
  await idea.click();
  // The line says it before the games are there.
  await expect(page.locator(".line-word .line-own")).toHaveText(new RegExp(word, "i"));
  await letGo();
  await expect(page).toHaveURL(/\/feel\?/);
  await still(page);
  await shows(page, new RegExp(word, "i"));
  await page.goBack();
  await shows(page, ASKS);
  await expect(page).toHaveURL(/\/$/);
});

journey("words typed on the start page lead to their games, and the sentence goes on there", ["feel"], async ({ page }) => {
  await open(page, "/");
  await field(page).pressSequentially("like skerry light but tension");
  await expect(page.getByRole("list", { name: "What this could be" }).getByRole("button").first()).toHaveText(/all of it/i);
  await expect(page, "What somebody types stands in no address").toHaveURL(/\/$/);
  await page.keyboard.press("Enter");
  await shows(page, "Like Skerry Light, but more tension");
  await expect(page).toHaveURL(/\/feel\?like=\d+&more=feel\.tension$/);
  await still(page);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("less fear");
  await page.keyboard.press("Enter");
  await shows(page, "Like Skerry Light, but more tension and less fear");
  await expect(page).toHaveURL(/less=/);
  await still(page);
  await page.keyboard.press("Control+z");
  await shows(page, "Like Skerry Light, but more tension");
  await page.keyboard.press("Control+z");
  await shows(page, ASKS);
  await expect(page).toHaveURL(/\/$/);
});

journey("whoever names three games finds their own above the wall the next time", ["feel", "for-you"], async ({ page }) => {
  await open(page, "/");
  await expect(own(page)).toHaveCount(0);
  const before = await wallAt(page);
  await page.keyboard.press("Tab");
  for (const nth of [0, 1, 2]) {
    const cover = covers(page).nth(nth);
    await cover.locator(".tile").focus();
    await page.keyboard.press("1");
    await expect(cover.locator(".say-corner")).toHaveAttribute("data-verdict", "loved");
  }
  expect(await wallAt(page), "Nothing moves under their hands").toBe(before);

  const letGo = await holdBack(page, /\/taste\/games/);
  await page.reload();
  await expect(own(page).getByRole("heading", { name: "For you" })).toBeVisible();
  const waiting = await wallAt(page);
  await letGo();
  await expect(ownGames(page)).toHaveCount(6);
  await still(page);
  expect(Math.abs((await wallAt(page)) - waiting), "The wall doesn't jump when their games arrive").toBeLessThanOrEqual(1);
  await own(page).getByRole("link", { name: "All games for you" }).click();
  await shows(page, "Games for you");
});

test.describe("with a finger", () => {
  test.use({ phone: true, said: { loved: [1, 10, 12, 19] } });
  journey("a phone shows three of somebody's own games, and one of them opens", ["feel", "game"], async ({ page }) => {
    await open(page, "/");
    await expect(ownGames(page)).toHaveCount(3);
    const name = await ownGames(page).first().locator(".game-name").getAttribute("title");
    await ownGames(page).first().getByRole("link").tap();
    await shows(page, name!);
  });
});

test.describe("with two that are the same game", () => {
  test.use({ said: { loved: [1, 2, 3] } });
  journey("where three loved games say too little, the row asks for one more", ["feel", "for-you"], async ({ page }) => {
    await open(page, "/");
    await expect(own(page)).toContainText("One more game you loved");
    await own(page).getByRole("link", { name: "Pick games" }).click();
    await expect(page).toHaveURL(/\/for-you$/);
  });
});
