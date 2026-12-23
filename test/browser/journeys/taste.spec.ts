import { covers, expect, journey, type Page, open, shows, still, test } from "../support/test.ts";

const table = (page: Page) => page.getByRole("list", { name: "Games to say something about" });
const note = (page: Page) => page.locator(".taste-note output");
const taste = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("goodplay.taste") ?? '{"games":[]}') as { games: { verdict: string }[] }).games.map(({ verdict }) => verdict));

/** The games on the table change with every answer, so each cover is taken once the one before has left. */
async function love(page: Page, count: number): Promise<void> {
  for (let said = 1; said <= count; said += 1) {
    const cover = table(page).getByRole("button", { name: /^Loved it: / }).first();
    const name = (await cover.getAttribute("aria-label"))!;
    await cover.click();
    await expect(table(page).getByRole("button", { name, exact: true })).toHaveCount(0);
    await expect.poll(() => taste(page)).toHaveLength(said);
  }
}

journey("three loved games, and there are games for somebody; forgotten, and taken back", ["for-you", "game"], async ({ page }) => {
  await open(page, "/for-you");
  await expect(page.getByRole("button", { name: "Games for you" })).toBeDisabled();
  await love(page, 3);
  await page.reload();
  await shows(page, "Games for you");
  await expect(covers(page).first()).toBeVisible();
  await still(page);
  await page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: /Your games/ }).click();
  await expect(covers(page)).toHaveCount(3);

  await page.getByRole("button", { name: "Forget everything" }).click();
  await page.getByRole("button", { name: "Keep" }).click();
  await expect(covers(page)).toHaveCount(3);
  await page.getByRole("button", { name: "Forget everything" }).click();
  await page.getByRole("button", { name: "Forget", exact: true }).click();
  await shows(page, "What have you loved?");
  await expect(note(page)).toContainText("Everything is forgotten");
  expect(await taste(page)).toEqual([]);
  await page.locator(".taste-note").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => taste(page)).toHaveLength(3);
});

journey("the start goes on to somebody's own wall, and hangs anew when they say more", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await page.getByRole("button", { name: "Games for you" }).click();
  await shows(page, "Games for you");
  await expect(covers(page).first()).toBeVisible();
  await still(page);
  const cover = covers(page).first();
  const gone = await cover.getAttribute("data-game");
  await page.keyboard.press("Tab");
  await cover.locator(".tile").focus();
  await page.keyboard.press("3");
  await expect(cover.locator(".say-corner")).toHaveAttribute("data-verdict", "no");
  const anew = page.getByRole("button", { name: "Show new games" });
  await expect(anew).toBeVisible();
  await anew.click();
  await expect(covers(page).and(page.locator(`[data-game="${gone}"]`))).toHaveCount(0);
});

journey("the numbers 1 to 4 say it on any cover, and Ctrl+Z takes it back", ["start"], async ({ page }) => {
  await open(page, "/");
  const cover = covers(page).first();
  await page.keyboard.press("Tab");
  await cover.locator(".tile").focus();
  await page.keyboard.press("1");
  await expect(note(page)).toContainText("Loved it");
  await expect(cover.locator(".say-corner")).toHaveAttribute("data-verdict", "loved");
  await page.keyboard.press("4");
  await expect(cover.locator(".say-corner")).toHaveAttribute("data-verdict", "want");
  expect(await taste(page)).toEqual(["want"]);
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(note(page)).toContainText("Taken back");
  expect(await taste(page)).toEqual([]);
});

journey("the mouse finds the same four buttons on a cover", ["start"], async ({ page }) => {
  await open(page, "/");
  const cover = covers(page).first();
  // The buttons are at its lower edge. If the page were pushed for them, the cover would leave the mouse and take them along.
  await cover.locator(".game-name").scrollIntoViewIfNeeded();
  await cover.hover();
  const button = cover.getByRole("button", { name: /^Not for me/ });
  await expect(button).toBeVisible();
  // A click that finds it moving tries again, and pushes the page each time.
  await still(page);
  await button.click();
  await expect(cover.locator(".say-corner")).toHaveAttribute("data-verdict", "no");
  expect(await taste(page)).toEqual(["no"]);
});

journey("a game's page says how well it fits, in words", ["game", "for-you"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  const own = page.getByRole("region", { name: "You and this game" });
  await own.getByRole("link", { name: "Pick three games you loved" }).click();
  await shows(page, "What have you loved?");
  await love(page, 3);
  await page.getByRole("button", { name: "Back to the game" }).click();
  await shows(page, "Ashfall Keep");
  await expect(own.locator(".take b")).toHaveText(/./);
  await expect(own.locator(".take-words"), "How well it fits is never a number").not.toHaveText(/\d+ ?%|\d\/\d/);
});

journey("what another tab says is there at once", ["start"], async ({ page, context }) => {
  await open(page, "/");
  const other = await context.newPage();
  await open(other, "/");
  await other.keyboard.press("Tab");
  await covers(other).first().locator(".tile").focus();
  await other.keyboard.press("2");
  await expect(covers(page).first().locator(".say-corner")).toHaveAttribute("data-verdict", "fine");
});

test.describe("with a finger", () => {
  test.use({ phone: true });
  journey("the sheet comes up where the thumb is", ["start"], async ({ page }) => {
    await open(page, "/");
    const cover = covers(page).first();
    await cover.locator(".say-corner").tap();
    const sheet = page.locator("dialog.say-sheet");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Never mind" }).tap();
    await expect(sheet).toBeHidden();
    await cover.locator(".say-corner").tap();
    await sheet.getByRole("button", { name: /^Loved it/ }).tap();
    await expect(sheet).toBeHidden();
    await expect(cover.locator(".say-corner")).toHaveAttribute("data-verdict", "loved");
  });
  journey("a finger picks three games and gets its own wall", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    for (const said of [1, 2, 3]) {
      await table(page).getByRole("button", { name: /^Loved it: / }).first().tap();
      await expect.poll(() => taste(page)).toHaveLength(said);
      await still(page);
    }
    await page.getByRole("button", { name: "Games for you" }).tap();
    await shows(page, "Games for you");
    await expect(covers(page).first()).toBeVisible();
  });
});
