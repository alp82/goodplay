import { covers, expect, heading, holdBack, journey, open, type Page, shows, still } from "../support/test.ts";

const nameField = (page: Page) => page.getByRole("searchbox", { name: "Find a game" });
const offered = (page: Page) => page.getByRole("list", { name: "Games with this name" }).getByRole("link", { name: /Skerry Light/ });

journey("finds a game by its name from any page and opens it", ["about", "game"], async ({ page }) => {
  await open(page, "/about");
  await page.keyboard.press("/");
  await expect(page.getByRole("searchbox", { name: "Find a game" })).toBeFocused();
  await page.keyboard.type("skerry");
  await expect(offered(page)).toBeVisible();
  await page.keyboard.press("Enter");
  await shows(page, "Skerry Light");
  await expect(page.getByText("Keep the lamp burning.")).toBeVisible();
});

journey("shows games with their scores while somebody types, and all of them on its last line", ["about", "games", "game"], async ({ page, trouble }) => {
  await open(page, "/about");
  const field = page.getByRole("searchbox", { name: "Find a game" });
  const list = page.getByRole("list", { name: "Games with this name" });
  await field.pressSequentially("skerry");
  await expect(list.getByRole("link", { name: /Skerry Light/ })).toContainText(/\d\d/);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await shows(page, "Skerry Light");
  await still(page);
  // No name here has more games than the list shows, so its answer says that there are.
  await page.route(/\/games\/named/, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...((await response.json()) as object), total: 12 } });
  });
  await field.pressSequentially("keep");
  await list.getByRole("button", { name: "All 12 games" }).click();
  await shows(page, 'Games for "keep"');
  await still(page);
  // Without an answer there is no list, and the search itself still works.
  trouble.expect(/\/games\/named/, /Failed to load resource/);
  await page.route(/\/games\/named/, (route) => route.abort("connectionrefused"));
  await field.fill("skerry");
  await field.press("Enter");
  await shows(page, 'Games for "skerry"');
  await expect(list).toBeHidden();
});

journey("an Enter right after the last letter opens the game that these letters mean", ["about", "game"], async ({ page }) => {
  await open(page, "/about");
  await nameField(page).fill("keep");
  await expect(page.getByRole("list", { name: "Games with this name" })).toBeVisible();
  // Both come before the page has had a moment for the letters, as on a slow computer.
  await nameField(page).evaluate((field: HTMLInputElement) => {
    field.value = "skerry";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    field.form!.requestSubmit();
  });
  await shows(page, "Skerry Light");
});

journey("typing on cancels an Enter while the answer is on its way", ["about", "game"], async ({ page }) => {
  await open(page, "/about");
  await nameField(page).focus();
  await expect(page.getByRole("search", { name: "Find a game" }).locator("output"), "The part that brings the list is there").toBeAttached();
  const letGo = await holdBack(page, /\/games\/named/);
  const enters = async (text: string) => {
    const asked = page.waitForRequest((request) => request.url().endsWith(`/games/named?q=${text}`));
    await nameField(page).fill(text);
    await nameField(page).press("Enter");
    await asked;
  };
  await enters("keep");
  await nameField(page).press("Escape");
  await enters("skerry");
  await nameField(page).fill("keep");
  await letGo();
  await expect(page.getByRole("list", { name: "Games with this name" })).toBeVisible();
  await still(page);
  await expect(nameField(page)).toHaveValue("keep");
  await expect(nameField(page)).toBeFocused();
  await shows(page, "How the score works");
});

journey("typing on cancels an Enter while the list loads", ["about", "game"], async ({ page }) => {
  await open(page, "/about");
  const letGo = await holdBack(page, /\/assets\/games-named[^/]*\.js/);
  await page.keyboard.press("/");
  await nameField(page).fill("keep");
  await nameField(page).press("Enter");
  await nameField(page).press("Escape");
  await nameField(page).fill("skerry");
  await nameField(page).press("Enter");
  await nameField(page).fill("keep");
  await shows(page, "How the score works");
  await letGo();
  await expect(page.getByRole("list", { name: "Games with this name" })).toBeVisible();
  await still(page);
  await expect(nameField(page)).toHaveValue("keep");
  await expect(nameField(page)).toBeFocused();
  await shows(page, "How the score works");
});

journey("an Enter leads to all games with that name when the list doesn't come", ["about", "games"], async ({ page, trouble }) => {
  trouble.expect(/games-named/, /Failed to load resource|dynamically imported module|Importing a module script failed/);
  await open(page, "/about?side=critics");
  await page.route(/\/assets\/games-named[^/]*\.js/, (route) => route.abort("connectionreset"));
  await page.keyboard.press("/");
  await nameField(page).fill("skerry");
  await nameField(page).press("Enter");
  await shows(page, 'Games for "skerry"');
  await expect(page).toHaveURL(/side=critics/);
});

journey("gives up what it asked for a few letters as soon as somebody types on", ["about"], async ({ page, trouble }) => {
  trouble.expect(/\/games\/named\?q=sk$/);
  await open(page, "/about");
  const field = page.getByRole("searchbox", { name: "Find a game" });
  // The server is still at it when the next letters come.
  await page.route(/\/games\/named\?q=sk$/, () => {});
  const asked = page.waitForRequest(/\/games\/named\?q=sk$/);
  await field.fill("sk");
  const first = await asked;
  const givenUp = page.waitForEvent("requestfailed", (request) => request === first);
  await field.fill("skerry");
  await givenUp;
  await expect(page.getByRole("list", { name: "Games with this name" }).getByRole("link", { name: /Skerry Light/ })).toBeVisible();
});

journey("comes back from a game to the same place on the wall", ["games", "game"], async ({ page }) => {
  await open(page, "/games");
  const cover = covers(page).nth(20).locator(".tile");
  await cover.scrollIntoViewIfNeeded();
  await still(page);
  const [before, name] = [await cover.boundingBox(), await cover.locator(".game-name").getAttribute("title")];
  await cover.click();
  await shows(page, name!);
  await page.goBack();
  await shows(page, "All games");
  await expect(cover).toBeFocused();
  await expect.poll(async () => Math.round((await cover.boundingBox())!.y - before!.y), { message: "The wall stands where it stood" }).toBe(0);
});

journey("narrows the wall with a filter, and takes it back", ["games"], async ({ page }) => {
  await open(page, "/games");
  await page.getByRole("button", { name: "Kind", exact: true }).click();
  await page.getByRole("button", { name: /^Puzzle/ }).click();
  await expect(page).toHaveURL(/\/games\?genre=puzzle/);
  await shows(page, "Puzzle");
  await still(page);
  const found = await covers(page).count();
  await page.getByRole("button", { name: "Year", exact: true }).click();
  await page.getByLabel("From year").fill("2016");
  await page.getByLabel("From year").press("Enter");
  await expect(page).toHaveURL(/from=2016/);
  await expect(page.getByLabel("From year")).toBeHidden();
  await expect.poll(() => covers(page).count()).toBeLessThan(found);
  await page.goBack();
  await expect(covers(page)).toHaveCount(found);
  await page.goBack();
  await shows(page, "All games");
});

journey("finds a game for two, and those that perhaps are", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await page.getByRole("button", { name: "With whom", exact: true }).click();
  await page.getByRole("button", { name: /^Two on one screen/ }).click();
  await shows(page, "The best games for two on one screen");
  await still(page);
  await page.getByRole("link", { name: /perhaps$/ }).click();
  await shows(page, "The best games perhaps for two on one screen");
  await expect(page.locator("[data-game]").first()).toBeVisible();
  await page.getByRole("link", { name: /for sure$/ }).click();
  await shows(page, "The best games for two on one screen");
});

journey("says when nothing is found, and leads on", ["games"], async ({ page }) => {
  await open(page, "/games?genre=puzzle&from=1950&to=1951");
  await expect(page.getByText("Nothing is all of that.")).toBeVisible();
  await page.getByRole("link", { name: /without 1950 to 1951$/ }).click();
  await shows(page, "Puzzle");
  await expect(covers(page).first()).toBeVisible();
  await open(page, "/games?q=xqzzyqvw");
  await expect(page.getByRole("heading", { name: "Nobody here but a ghost" })).toBeVisible();
  await page.getByRole("link", { name: "Show all games" }).click();
  await shows(page, "All games");
});

journey("lets a card be picked by whoever can't decide", ["feel", "charts", "game"], async ({ page }) => {
  await open(page, "/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Top games" }).click();
  await shows(page, "The best games");
  await still(page);
  // The cards fly past for a second. Here they wait for whoever stops them, however slow the computer is.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  const opener = page.getByRole("button", { name: "Pick one for me" });
  await opener.click();
  const table = page.getByRole("dialog", { name: "A game for you" });
  await table.getByRole("button", { name: "Stop" }).click();
  const name = table.getByRole("heading");
  await expect(name).toBeVisible();
  const first = await name.innerText();
  await table.getByRole("button", { name: "Something else" }).click();
  await expect(name).not.toHaveText(first);
  await page.keyboard.press("Escape");
  await expect(table).toBeHidden();
  await opener.focus();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("button", { name: "Stop" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(table.getByRole("link", { name: "See this game" })).toBeFocused();
  const picked = await name.innerText();
  await page.clock.resume();
  await page.keyboard.press("Enter");
  await shows(page, picked);
});

journey("an address that leads nowhere has a way on", ["games"], async ({ page, trouble }) => {
  trouble.expect(/404/);
  await open(page, "/game/999999");
  await shows(page, "We don't know this page");
  await page.getByRole("link", { name: "Search all games" }).click();
  await shows(page, "All games");
  await expect(heading(page)).toHaveCount(1);
});
