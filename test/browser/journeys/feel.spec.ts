import { covers, expect, holdBack, journey, open, type Page, shows, slowToDraw, still, test } from "../support/test.ts";

const field = (page: Page) => page.getByRole("textbox", { name: /a feeling/i });
const games = (page: Page) => covers(page).evaluateAll((bricks) => bricks.map((brick) => (brick as HTMLElement).dataset.game));

journey("a sentence grows word by word, loses one, and opens the same for somebody else", ["feel"], async ({ page, stranger }) => {
  await open(page, "/");
  await field(page).fill("skerry");
  await page.getByRole("list", { name: "What this could be" }).getByRole("button", { name: /Skerry Light/ }).click();
  await shows(page, "Like Skerry Light");
  await field(page).pressSequentially("less fear");
  await page.keyboard.press("Enter");
  await shows(page, "Like Skerry Light, but less fear");
  await field(page).pressSequentially("tension");
  await page.keyboard.press("Enter");
  await shows(page, "Like Skerry Light, but less fear and more tension");

  await page.getByRole("button", { name: "less fear" }).click();
  const menu = page.getByRole("menu", { name: "fear" });
  await expect(menu.getByRole("menuitemradio", { checked: true })).toHaveText(/less fear/);
  await menu.getByRole("menuitemradio", { name: "no fear" }).click();
  await shows(page, "Like Skerry Light, but no fear and more tension");
  // The answer brings the list up again, and a press on the way there goes past the word
  await expect(page).toHaveURL(/never=feel\.fear/);
  await still(page);
  await page.getByRole("button", { name: "no fear" }).click();
  await menu.getByRole("menuitem", { name: "Remove" }).click();
  await shows(page, "Like Skerry Light, but more tension");
  await still(page);

  await open(stranger, page.url());
  await shows(stranger, "Like Skerry Light, but more tension");
  expect(await games(stranger), "A shared link hangs the same games").toEqual(await games(page));
});

journey("Enter waits for its answer, and takes what comes first in it", ["feel"], async ({ page }) => {
  await open(page, "/");
  const letGo = await holdBack(page, /\/feel\/suggest/);
  await field(page).fill("skerry");
  await page.keyboard.press("Enter");
  await expect(page.locator(".found-none")).toHaveText("Looking …");
  await expect(field(page)).toHaveValue("skerry");
  await letGo();
  await shows(page, "Like Skerry Light");
  await expect(field(page)).toHaveValue("");
  await expect(field(page)).toBeFocused();
});

journey("whoever types on after Enter has taken nothing yet", ["feel"], async ({ page }) => {
  await open(page, "/");
  const letGo = await holdBack(page, /\/feel\/suggest/);
  await field(page).fill("skerry");
  await page.keyboard.press("Enter");
  await field(page).pressSequentially(" light");
  await letGo();
  await expect(page.getByRole("list", { name: "What this could be" }).getByRole("button", { name: /Skerry Light/ })).toBeVisible();
  await expect(field(page)).toHaveValue("skerry light");
  await shows(page, "What do you feel like playing?");
});

journey("a word that fits nothing is named, and the rest of the sentence counts", ["feel"], async ({ page }) => {
  await open(page, "/");
  await field(page).fill("tension with a zubbelwutz");
  await expect(page.getByRole("list", { name: "What this could be" }).getByRole("button").first()).toHaveText(/all but zubbelwutz\s*tension/i);
  await page.keyboard.press("Enter");
  await shows(page, "Tension");
  await expect(page).toHaveURL(/\/feel\?more=feel\.tension$/);
});

journey("where hardly anything from some years fits, games from other years follow and say so", ["feel"], async ({ page }) => {
  await open(page, "/feel?more=feel.tension&from=1950&to=1951");
  await expect(covers(page).filter({ hasText: /from \d{4}/i }).first()).toBeVisible();
  await open(page, "/feel?lots=feel.coziness&lots=feel.fear&play=many-online");
  await expect(page.getByRole("heading", { name: "Nobody here but a ghost" })).toBeVisible();
});

journey("every step can be taken back, with the browser and with the keyboard", ["feel"], async ({ page }) => {
  await open(page, "/feel?more=feel.tension");
  await page.getByRole("list", { name: "Ideas" }).getByRole("button").first().click();
  // The words answer before the step is in the history.
  await expect(page).toHaveURL(/&/);
  await page.goBack();
  await shows(page, "Tension");
  const word = page.getByRole("button", { name: "tension", exact: true });
  await word.focus();
  await page.keyboard.press("ArrowRight");
  await shows(page, "A lot of tension");
  await page.keyboard.press("Control+z");
  await shows(page, "Tension");
  await word.focus();
  await page.keyboard.press("Delete");
  await shows(page, "What do you feel like playing?");
  await expect(field(page)).toBeFocused();
});

journey("whoever is faster than the search takes back their own steps, and never leaves the page", ["feel"], async ({ page }) => {
  await open(page, "/feel?more=feel.tension");
  const word = page.getByRole("button", { name: "tension", exact: true });
  await word.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/lots=/);
  await still(page);
  const letGo = await holdBack(page, /\/feel\.data/);
  await field(page).fill("less fear");
  await page.keyboard.press("Enter");
  await shows(page, "A lot of tension and hardly any fear");
  // One for the step that is still on its way, one for the turn before it, and one too many.
  for (let press = 0; press < 3; press += 1) await page.keyboard.press("Control+z");
  await letGo();
  await shows(page, "Tension");
  await still(page);
  await expect(page).toHaveURL(/\/feel\?more=feel\.tension$/);
});

journey("a word typed before the page has drawn the last step keeps that step", ["feel"], async ({ page }) => {
  const drawing = await slowToDraw(page);
  await open(page, "/feel?more=feel.tension");
  await drawing.hold();
  await page.getByRole("button", { name: "tension", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/lots=/);
  await field(page).fill("less fear");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/less=/);
  await drawing.letGo();
  await shows(page, "A lot of tension and hardly any fear");
  await expect(page).toHaveURL(/\/feel\?lots=feel\.tension&less=feel\.fear$/);
});

journey("a word that is turned while Enter waits for its answer stays turned", ["feel"], async ({ page }) => {
  await open(page, "/feel?more=feel.tension");
  const letGo = await holdBack(page, /\/feel\/suggest/);
  await field(page).fill("skerry");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "tension", exact: true }).focus();
  await page.keyboard.press("ArrowRight");
  await shows(page, "A lot of tension");
  await letGo();
  await shows(page, "Like Skerry Light, but a lot more tension");
});

journey("where nothing fits, two words are taken away faster than the wall follows", ["feel"], async ({ page }) => {
  await open(page, "/feel?lots=feel.coziness&lots=feel.fear&play=many-online");
  const letGo = await holdBack(page, /\/feel\.data/);
  const without = page.locator(".without").getByRole("button");
  await without.nth(0).click();
  await shows(page, "A lot of fear");
  await without.nth(1).click();
  await shows(page, "What do you feel like playing?");
  await letGo();
  await expect(page).toHaveURL(/\/\?play=many-online$/);
});

journey("where nothing fits, a word is taken away and then the filter, faster than the wall follows", ["feel"], async ({ page }) => {
  await open(page, "/feel?lots=feel.coziness&lots=feel.fear&play=many-online");
  const letGo = await holdBack(page, /\/feel\.data/);
  await page.locator(".without").getByRole("button").first().click();
  await shows(page, "A lot of fear");
  await page.getByRole("link", { name: "Among all games" }).click();
  await letGo();
  await expect(page).toHaveURL(/\/feel\?lots=feel\.fear$/);
  await shows(page, "A lot of fear");
});

journey("a word on a game's page leads to more games like it", ["game", "feel"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  const word = page.locator(".own-areas a").first();
  const words = await word.innerText();
  await word.click();
  const shared = page.locator(".shared");
  await expect(shared.getByRole("img").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(shared).toBeHidden();
  await expect(word).toBeFocused();
  await word.click();
  await shared.getByRole("link", { name: /^All games with a lot of/ }).click();
  await expect(page).toHaveURL(/\/feel\/[a-z-]+/);
  await shows(page, new RegExp(words.trim(), "i"));
});

journey("only what somebody can play at all hangs there", ["feel"], async ({ page }) => {
  await open(page, "/feel?more=feel.tension");
  await page.getByRole("button", { name: "Platform", exact: true }).click();
  await page.getByRole("region", { name: "Platform", exact: true }).getByRole("button").first().click();
  await expect(page).toHaveURL(/platform=/);
  await shows(page, "Tension");
  await still(page);
  await page.getByRole("link", { name: "Start over" }).click();
  await shows(page, "What do you feel like playing?");
  await expect(page).toHaveURL(/platform=/);
});

for (const [width, height] of [[390, 664], [412, 915]] as const) test.describe(`on a phone of ${width} by ${height}`, () => {
  test.use({ phone: true, viewport: { width, height } });

  journey(`on a phone of ${width} by ${height} what a second word could be lies in the window, and all of it can be pressed`, ["feel"], async ({ page }) => {
    await open(page, "/feel?more=feel.tension");
    await field(page).fill("co");
    const list = page.getByRole("list", { name: "What this could be" });
    await expect(list.getByRole("button").first()).toBeVisible();
    const { x, width: wide } = (await list.boundingBox())!;
    expect(x, "It begins in the window").toBeGreaterThanOrEqual(0);
    expect(x + wide, "It ends in the window").toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => Math.max(innerWidth, document.documentElement.scrollWidth)), "The page is as wide as the window").toBe(width);
    await list.getByRole("button").first().tap();
    await expect(page).toHaveURL(/more=.*more=/);
  });
});
