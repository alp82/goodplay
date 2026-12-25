import { expect, holdBack, journey, open, type Page, shows, still, test } from "../support/test.ts";

/** One deck and not any, so that every run plays the same riddle. */
const ROUND = "/which-game?round=abc123-1";
const QUESTION = "Which game is it?";
const turned = (page: Page) => page.locator(".play-card button[aria-disabled]");
const games = (page: Page) => page.locator(".guess-games li");
const further = (page: Page) => page.getByRole("link", { name: "Next game" });

/** Tries one cover after the other, whatever `press` does it with, until it is the right one. */
async function find(page: Page, press: (cover: ReturnType<typeof games>) => Promise<void>): Promise<void> {
  for (let tried = 1; (await further(page).count()) === 0; tried += 1) {
    await press(page.locator(".guess-games button:not([aria-disabled])").first());
    await expect(page.locator(".guess-games :is([data-wrong], [data-right])")).toHaveCount(tried);
  }
}

journey("cards turn over until the game is found, and back from it the round lies there", ["which-game", "game"], async ({ page }) => {
  await open(page, ROUND);
  await shows(page, QUESTION);
  await expect(turned(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Another card" }).click();
  await expect(turned(page)).toHaveCount(2);
  await page.getByRole("button", { name: "Turn over a card" }).last().click();
  await expect(turned(page)).toHaveCount(3);
  await find(page, (cover) => cover.click());
  await expect(turned(page)).toHaveCount(6);
  await expect(page.locator(".guess-next")).toContainText(/Found with \d cards/);
  await still(page);
  const name = await page.locator(".guess-games [data-right] bdi").innerText();
  await shows(page, name);
  await page.getByRole("link", { name: "See this game" }).click();
  await shows(page, name);
  await expect(page).toHaveURL(/\/game\//);
  await page.goBack();
  await expect(turned(page)).toHaveCount(6);
  await shows(page, name);
  await expect(further(page)).toBeVisible();
});

journey("a wrong guess costs a card, and a game can't be guessed twice", ["which-game"], async ({ page }) => {
  const wrong = page.locator(".guess-games [data-wrong]");
  await open(page, ROUND);
  await games(page).first().getByRole("button").click();
  await expect(wrong.or(further(page))).toBeVisible();
  // The first cover can be the right one. Then the next round begins.
  while (await further(page).isVisible()) {
    await further(page).click();
    await shows(page, QUESTION);
    await games(page).first().getByRole("button").click();
    await expect(wrong.or(further(page))).toBeVisible();
  }
  await expect(turned(page)).toHaveCount(2);
  await expect(page.locator(".guess > output")).toContainText(/^Not .+\. /);
  await wrong.getByRole("button").dispatchEvent("click");
  await expect(turned(page)).toHaveCount(2);
  await page.reload();
  await expect(wrong).toHaveCount(1);
  await expect(turned(page)).toHaveCount(2);
});

journey("the keyboard plays from one round to the next", ["which-game"], async ({ page }) => {
  await open(page, ROUND);
  const another = page.getByRole("button", { name: "Another card" });
  await another.press("Enter");
  await expect(turned(page)).toHaveCount(2);
  await expect(another).toBeFocused();
  await find(page, (cover) => cover.press("Enter"));
  await expect(further(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await shows(page, QUESTION);
  await expect(page).not.toHaveURL(/abc123-1$/);
  await expect(turned(page)).toHaveCount(1);
});

journey("the page for finding by feel leads to a riddle, and the way there stays in its place when the words come", ["feel", "which-game"], async ({ page }) => {
  const letGo = await holdBack(page, /\/assets\/words-/);
  // Firefox lets "load" wait for the words, too
  await page.goto("/", { waitUntil: "domcontentloaded" });
  const way = page.getByRole("link", { name: "Guess the game" });
  // Safari promises its fonts only when everything else has come, too.
  await expect.poll(() => page.evaluate(() => document.fonts.status)).toBe("loaded");
  const before = await way.boundingBox();
  await letGo();
  await expect(page.getByRole("navigation", { name: "Words", exact: true })).toContainText("Mood");
  await still(page);
  expect(await way.boundingBox()).toEqual(before);
  await way.click();
  await shows(page, QUESTION);
  await expect(games(page)).toHaveCount(5);
});

test.describe("with a finger", () => {
  test.use({ phone: true });
  journey("a game is found on a phone", ["which-game"], async ({ page }) => {
    await open(page, ROUND);
    await page.getByRole("button", { name: "Turn over a card" }).first().tap();
    await expect(turned(page)).toHaveCount(2);
    await find(page, (cover) => cover.tap());
    await further(page).tap();
    await shows(page, QUESTION);
  });
});
