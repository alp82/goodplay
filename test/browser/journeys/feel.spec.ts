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

journey("a word opens its own detail in Atlas and Escape retraces the steps", ["game"], async ({ page }) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if ((request.method() === "GET" && path.includes("/feel/atlas/")) || path.endsWith(".data")) asked.push(path);
  });
  await open(page, "/game/1-ashfall-keep");
  const word = page.locator(".own-areas a").first();
  await word.scrollIntoViewIfNeeded();
  await expect(page.getByRole("button", { name: "Pause illustrations" })).toBeVisible();
  await word.focus();
  await expect(word.locator(".at-clock")).toHaveCount(1);
  expect(asked).toEqual([]);
  await word.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Gameplay/ });
  await expect(dialog.getByRole("button", { name: /Ashfall Keep .*Back to the game/ })).toBeVisible();
  const selected = dialog.getByRole("button", { pressed: true }).filter({ hasNot: page.locator("svg") });
  await expect(selected).toBeFocused();
  await expect(selected).toHaveAccessibleDescription(/of .* games/);
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("complementary")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("region", { name: "Gameplay" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(word).toBeFocused();
  await word.press("Enter");
  await expect(selected).toBeFocused();
  await page.goBack();
  await expect(word).toBeFocused();
  expect(asked).toEqual(["/feel/atlas/1"]);
});

journey("Atlas shows the games it counted and the game name goes straight back", ["game"], async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/game/1-ashfall-keep");
  const area = page.locator(".own-areas h3 button").first();
  await area.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.locator(".gp-word").first().press("Enter");
  const find = dialog.getByRole("button", { name: "Find games" });
  await expect(find).toBeEnabled();
  const detail = await dialog.getByRole("status").innerText();
  const total = Number(/(\d+) of/.exec(detail)![1]);
  await find.press("Enter");
  const results = dialog.getByRole("region", { name: "Matching games" });
  await expect(results.getByRole("link")).toHaveCount(Math.min(total, 24));
  await page.keyboard.press("Escape");
  await expect(results).toBeHidden();
  await expect(find).toBeFocused();
  await dialog.getByRole("button", { name: /Back to the game/ }).press("Enter");
  await expect(dialog).toBeHidden();
  await expect(area).toBeFocused();
});

journey("pressing twice on the way out of Atlas stays on the game", ["game"], async ({ page }) => {
  await open(page, "/about");
  await open(page, "/game/1-ashfall-keep");
  const game = page.url();
  const dialog = page.getByRole("dialog");
  for (const leave of [
    () => dialog.getByRole("button", { name: /Back to the game/ }).dblclick(),
    () => page.evaluate(() => {
      // Both come before the browser has gone back.
      for (let i = 0; i < 2; i++) document.querySelector("dialog")?.dispatchEvent(new Event("cancel", { cancelable: true }));
    }),
  ]) {
    await page.locator(".gp-dive").click();
    const map = dialog.getByRole("region", { name: "Gameplay" });
    await expect(map).toBeVisible();
    await leave();
    await expect(dialog).toBeHidden();
    // Only after a single step back does the next one forward lead here again.
    await page.goForward();
    await expect(map).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(game);
  }
});

for (const [width, height] of [[1978, 2037], [2560, 1440]] as const) {
  journey(`Atlas centers the map and its open area at ${width} by ${height}`, ["game"], async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "/game/1-ashfall-keep#atlas");
    const dialog = page.getByRole("dialog");
    const action = dialog.getByRole("button", { name: /^Action/ });
    await expect(action).toBeVisible();

    // Measure the cover and the buttons, including Tonight. The map itself can have empty space.
    const map = await dialog.evaluate((el) => {
      const header = el.querySelector("header")!.getBoundingClientRect();
      const bounds = [...el.querySelectorAll(".gp-anchor, [data-visit]")].map((node) => node.getBoundingClientRect());
      const top = Math.min(...bounds.map((box) => box.top)) - header.bottom;
      const bottom = el.getBoundingClientRect().bottom - Math.max(...bounds.map((box) => box.bottom));
      return { top, bottom, cover: bounds[0]!.width };
    });
    expect(Math.min(map.top, map.bottom), "No part of the map is cut off").toBeGreaterThan(0);
    // A translated label may add a line on one side.
    expect(Math.abs(map.top - map.bottom), "There is as much room above the map as below it").toBeLessThan(45);
    expect(map.cover, "The cover grows with the shorter side").toBeGreaterThan(Math.min(width, height) / 5);

    await action.press("Enter");
    const area = dialog.getByRole("region", { name: "Action" });
    const space = await area.evaluate((el) => {
      const view = el.getBoundingClientRect();
      const columns = [...el.querySelectorAll(".gp-column")].map((node) => node.getBoundingClientRect());
      return { top: Math.min(...columns.map((box) => box.top)) - view.top, bottom: view.bottom - Math.max(...columns.map((box) => box.bottom)) };
    });
    expect(Math.min(space.top, space.bottom)).toBeGreaterThan(0);
    expect(Math.abs(space.top - space.bottom), "The columns stand together in the middle").toBeLessThan(10);
  });
}

journey("Atlas keeps a place in each area and one step in the history of the game", ["game"], async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const game = "/game/1-ashfall-keep?side=critics";
  await open(page, game);
  const dive = page.getByRole("button", { name: /Gameplay Explore all \d+ traits/ });
  await dive.focus();
  // WebKit scrolls to it only with the next frame.
  await expect(dive).toBeInViewport({ ratio: 1 });
  const top = await page.evaluate(() => scrollY);
  await dive.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: /^Action/ }).press("Enter");
  const area = dialog.getByRole("region", { name: "Action" });
  const position = await area.evaluate((e) => (e.scrollTop = Math.min(e.scrollHeight - e.clientHeight, 100)));
  expect(position).toBeGreaterThan(0);
  await page.keyboard.press("ArrowRight");
  await expect(area).toBeHidden();
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => area.evaluate((e) => Math.round(e.scrollTop))).toBe(position);
  await page.goBack();
  await expect(dive).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(top);
  await open(page, game + "#atlas");
  await dialog.getByRole("button", { name: /^Action/ }).click();
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/ashfall-keep\?side=critics$/);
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
