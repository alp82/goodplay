import { openCorners, openSigns, pressSign, saidOn, touchSign } from "../support/corners.ts";
import { anyMailbox, covers, expect, holdBack, journey, type Page, type Locator, open, shows, signIn, slowToDraw, still, test } from "../support/test.ts";

const table = (page: Page) => page.getByRole("list", { name: "Games to say something about" });
const forThem = (page: Page) => page.getByRole("list", { name: "Games for you" }).locator(".brick");
/** So many games for them lie there on a computer. */
const IDEAS = 10;
const inRow = (page: Page) => forThem(page).evaluateAll((all) => all.map((brick) => (brick as HTMLElement).dataset.game!));
const words = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("goodplay.taste" + document.documentElement.dataset.catalog) ?? '{"games":[]}') as { games: { id: number; verdict: string }[] }).games.map(({ id, verdict }) => [String(id), verdict]));
const note = (page: Page) => page.locator(".taste-note output");
const taste = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("goodplay.taste" + document.documentElement.dataset.catalog) ?? '{"games":[]}') as { games: { verdict: string }[] }).games.map(({ verdict }) => verdict));
/** Where somebody says they are with their games. */
const states = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem("goodplay.states" + document.documentElement.dataset.catalog) ?? '{"states":[]}') as { states: { state: string }[] }).states.map(({ state }) => state));

/** The games on the table change with every answer, so each cover is taken once the one before has left. */
async function love(page: Page, count: number, from = 1): Promise<void> {
  for (let said = from; said <= count; said += 1) {
    const cover = table(page).getByRole("button", { name: /^Loved it: / }).first();
    const name = (await cover.getAttribute("aria-label"))!;
    await cover.click();
    await expect(table(page).getByRole("button", { name, exact: true })).toHaveCount(0);
    await expect.poll(() => taste(page)).toHaveLength(said);
  }
}

journey("hiding the page finishes a press immediately without closing it", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  const button = table(page).getByRole("button", { name: /^Loved it: / }).first();
  const saved = await button.evaluate((element) => {
    (element as HTMLButtonElement).click();
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
    Reflect.deleteProperty(document, "visibilityState");
    return localStorage.getItem("goodplay.taste" + document.documentElement.dataset.catalog);
  });
  expect(saved).toContain('"verdict":"loved"');
});

for (const exit of ["reload", "navigate", "close"]) journey(`a press waiting for a lock survives an immediate ${exit}`, ["for-you", "games"], async ({ page, context }) => {
  await open(page, "/for-you");
  // No lock callback can save this press before the document goes away.
  await page.evaluate(() => new Promise<void>((ready) => {
    void navigator.locks.request("goodplay.taste", () => new Promise(() => ready()));
  }));
  await table(page).getByRole("button", { name: /^Loved it: / }).first().click();
  expect(await taste(page)).toEqual([]);
  let next = page;
  if (exit === "reload") await page.reload();
  else if (exit === "navigate") await page.goto("/games");
  else {
    await Promise.all([page.waitForEvent("close"), page.close({ runBeforeUnload: true })]);
    next = await context.newPage();
    await open(next, "/for-you");
  }
  await expect.poll(() => taste(next)).toEqual(["loved"]);
});

journey("three loved games, there are games for somebody, and each word can be taken back", ["for-you", "game"], async ({ page }) => {
  await open(page, "/for-you");
  await expect(page.getByRole("button", { name: "See all" })).toBeHidden();
  await love(page, 3);
  await page.reload();
  await shows(page, "Games for you");
  await expect(covers(page).first()).toBeVisible();
  await still(page);
  await page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: /Your games/ }).click();
  // The row of games for somebody below them doesn't count.
  const said = page.locator(".wall:not(.own-row *) .brick:not([inert])");
  await expect(said).toHaveCount(3);

  await page.keyboard.press("Tab");
  const first = (await said.first().getAttribute("data-game"))!;
  await said.first().locator(".tile").focus();
  await page.keyboard.press("1");
  await expect(note(page)).toContainText("Taken back");
  await page.getByRole("button", { name: "Rate more games" }).focus();
  await expect.poll(() => taste(page)).toHaveLength(2);
  await expect(said, "The cover stays after focus leaves it").toHaveCount(3);
  await expect(said.first()).toHaveAttribute("data-game", first);
  await expect(saidOn(said.first(), "loved")).toHaveCount(0);
  await page.locator(".taste-note").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => taste(page)).toHaveLength(3);
  await expect(saidOn(said.first(), "loved")).toBeVisible();
});

journey("the start goes on to somebody's own wall, and hangs anew when they say more", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await page.getByRole("button", { name: "See all" }).click();
  await shows(page, "Games for you");
  await expect(covers(page).first()).toBeVisible();
  await still(page);
  const cover = covers(page).first();
  const gone = await cover.getAttribute("data-game");
  await page.keyboard.press("Tab");
  await cover.locator(".tile").focus();
  await page.keyboard.press("3");
  await expect(saidOn(cover, "no")).toHaveCount(1);
  const anew = page.getByRole("button", { name: "Show new games" });
  await expect(anew).toBeVisible();
  await anew.click();
  await expect(covers(page).and(page.locator(`[data-game="${gone}"]`))).toHaveCount(0);
});

/** Points at a game in the row and presses one of its signs. */
async function answerInRow(page: Page, at: number, word: string): Promise<string> {
  const cover = forThem(page).nth(at);
  const game = (await cover.getAttribute("data-game"))!;
  await page.mouse.move(0, 0);
  await cover.hover();
  await pressSign(page, word);
  await expect(forThem(page).and(page.locator(`[data-game="${game}"]`))).toHaveCount(0);
  return game;
}

journey("the games for somebody are there with the third loved one, are answered like any other, and come back", ["for-you", "game"], async ({ page }) => {
  await open(page, "/for-you");
  await expect(forThem(page)).toHaveCount(0);
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  await still(page);

  const before = await inRow(page);
  const placeOf = (at: number) => forThem(page).nth(at).evaluate((one) => one.getBoundingClientRect().top + scrollY);
  const place = await placeOf(2);
  const gone = await answerInRow(page, 2, "no");
  expect(gone).toBe(before[2]);
  expect(Math.abs((await placeOf(2)) - place), "The next one appears at its place, and doesn't fly there").toBeLessThan(10);
  // The next one is on its place, and nothing has moved away under the mouse.
  await expect(forThem(page)).toHaveCount(IDEAS);
  expect(await words(page)).toContainEqual([gone, "no"]);
  await still(page);
  await page.getByRole("button", { name: "Undo: Not for me" }).click();
  await expect(forThem(page).nth(2)).toHaveAttribute("data-game", gone);
  expect(await words(page)).toHaveLength(3);
  // The games that fit by now arrive, and the one that came back stays.
  await still(page);
  await expect(forThem(page).nth(2)).toHaveAttribute("data-game", gone);

  await page.keyboard.press("Tab");
  await forThem(page).nth(1).locator(".tile").focus();
  const loved = (await inRow(page))[1]!;
  await page.keyboard.press("1");
  await expect.poll(() => words(page)).toContainEqual([loved, "loved"]);
  // The keyboard goes on with the next one on the same place.
  await expect(forThem(page).nth(1).locator(".tile")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(forThem(page).nth(1)).toHaveAttribute("data-game", loved);

  await still(page);
  const name = (await forThem(page).nth(0).locator(".game-name").getAttribute("title"))!;
  const row = await inRow(page);
  await forThem(page).nth(0).getByRole("link").click();
  await shows(page, name);
  await page.goBack();
  await shows(page, "What have you loved?");
  expect(await inRow(page), "The row is as they left it").toEqual(row);
});

journey("taking back the third loved game empties the row again", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  await page.keyboard.press("Control+z");
  await expect(forThem(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "See all" })).toBeHidden();
});

journey("quick answers in a row have the next game at once, and only the last deal comes", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  await still(page);
  const letGo = await holdBack(page, /\/taste\/ask/);
  // Three answers, and the server hasn't said a word yet.
  const answered = [await answerInRow(page, 0, "loved"), await answerInRow(page, 1, "no"), await answerInRow(page, 1, "want")];
  await expect(forThem(page)).toHaveCount(IDEAS);
  await letGo();
  await still(page);
  expect(await words(page)).toHaveLength(6);
  const row = await inRow(page);
  for (const game of answered) expect(row).not.toContain(game);
  expect(new Set(row).size).toBe(IDEAS);
  const onTable = await table(page).locator(".brick").evaluateAll((all) => all.map((brick) => (brick as HTMLElement).dataset.game!));
  expect(row.filter((game) => onTable.includes(game)), "No game lies on the page twice").toEqual([]);
});

journey("an answer that was asked for before the last press is never dealt", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  await still(page);
  // The first answer is slow, and brings games that nobody else would deal.
  const slow = Promise.withResolvers<undefined>();
  let asked = 0;
  await page.route(/\/taste\/ask/, async (route) => {
    asked += 1;
    if (asked > 1) return route.continue();
    await slow.promise;
    const games = [901, 902, 903, 904, 905, 906].map((id) => ({ id, name: `Old ${id}`, slug: "old", coverImageId: null }));
    await route.fulfill({ json: { games, portrait: null, deal: { games, loved: [] } } }).catch(() => {});
  });
  await answerInRow(page, 0, "loved");
  await answerInRow(page, 3, "fine");
  await expect.poll(() => asked).toBe(2);
  slow.resolve(undefined);
  await still(page);
  expect((await inRow(page)).filter((game) => Number(game) > 900)).toEqual([]);
});

journey("whatever somebody says on the table shows beside the way back", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await page.getByRole("button", { name: "Not for me", exact: true }).click();
  const cover = table(page).getByRole("button", { name: /^Not for me: / }).first();
  const label = (await cover.getAttribute("aria-label"))!.replace("Not for me: ", "");
  await cover.click();
  const back = page.getByRole("button", { name: `Undo: Not for me, ${label}` });
  await expect(back.locator("img")).toBeVisible();
  await back.click();
  await expect(table(page).getByRole("button", { name: `Not for me: ${label}` })).toBeVisible();
  expect(await taste(page)).toEqual([]);
});

journey("whoever wants to say more finds their games dealt already", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await page.getByRole("button", { name: "See all" }).click();
  await shows(page, "Games for you");
  await page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: /Your games/ }).click();
  await still(page);
  const letGo = await holdBack(page, /\/taste\//);
  await page.getByRole("button", { name: "Rate more games" }).click();
  await shows(page, "What have you loved?");
  await expect(forThem(page)).toHaveCount(IDEAS);
  await letGo();
});

const shelf = (page: Page) => page.getByRole("button", { name: /^You loved/ });
const onShelf = (page: Page) => page.getByRole("list", { name: "Games you loved" }).locator(".brick");
const topOf = (page: Page, what: string) => page.locator(what).evaluate((one) => one.getBoundingClientRect().top + scrollY);

journey("one press opens the shelf, and each loved game can be looked at, taken off and put back", ["for-you", "game"], async ({ page }) => {
  await open(page, "/for-you");
  await expect(shelf(page)).toBeDisabled();
  await love(page, 3);
  await still(page);
  const [asking, ideas] = [await topOf(page, ".table"), await topOf(page, ".ideas")];
  await shelf(page).click();
  await expect(onShelf(page)).toHaveCount(3);
  await expect(onShelf(page).first().locator(".game-name")).toHaveAttribute("title", /./);
  await still(page);
  expect(await topOf(page, ".table"), "The covers to pick from stay where they are").toBeCloseTo(asking, 1);

  // Whoever takes one off by mistake finds it at the same place.
  const loved = (await words(page))[1]![0]!;
  await page.keyboard.press("Tab");
  await onShelf(page).nth(1).locator(".tile").focus();
  await page.keyboard.press("1");
  await expect.poll(() => words(page)).toHaveLength(2);
  await expect(onShelf(page).nth(1)).toHaveAttribute("data-game", loved);
  await expect(onShelf(page).nth(1).locator(".tile")).toBeFocused();
  await still(page);
  await expect(page.locator(`:is(.table, .dealt) [data-game="${loved}"]`), "Nobody asks about it again while it still lies there").toHaveCount(0);
  await expect(shelf(page)).toHaveAccessibleName("You loved 2");
  await page.getByRole("button", { name: /^Undo/ }).click();
  await expect(shelf(page)).toHaveAccessibleName("You loved 3");

  // Another answer takes it off, too, and once the shelf is closed it is gone.
  await page.keyboard.press("Tab");
  await onShelf(page).nth(1).locator(".tile").focus();
  await page.keyboard.press("2");
  await expect.poll(() => words(page)).toContainEqual([loved, "fine"]);
  await shelf(page).click();
  await expect(onShelf(page)).toHaveCount(0);
  await still(page);
  expect(await topOf(page, ".ideas"), "Closed, it is as high as before").toBeCloseTo(ideas, 1);
  await shelf(page).click();
  await expect(onShelf(page)).toHaveCount(2);

  await expect(onShelf(page).first().locator(".game-name")).toHaveAttribute("title", /./);
  const name = (await onShelf(page).first().locator(".game-name").getAttribute("title"))!;
  await still(page);
  await onShelf(page).first().getByRole("link").click();
  await shows(page, name);
  await page.goBack();
  await shows(page, "What have you loved?");
  await expect(onShelf(page), "It is open as they left it").toHaveCount(2);
});

journey("a game that is named at the shelf goes there, whatever is asked above it", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await page.getByRole("button", { name: "Not for me", exact: true }).click();
  await shows(page, "What wasn’t for you?");
  await page.getByRole("textbox", { name: "The name of a game" }).fill("skerry l");
  await page.getByRole("list", { name: "Games with this name" }).getByRole("button", { name: /Skerry Light/ }).click();
  await expect.poll(() => taste(page)).toEqual(["loved"]);
  await expect(shelf(page)).toHaveAccessibleName("You loved 1");
});

test.describe("for somebody who loves many games", () => {
  // The fourth and the fifth are editions of others.
  test.use({ said: { loved: [1, 2, 3, ...Array.from({ length: 23 }, (_, at) => at + 6)] } });
  journey("a full shelf is no higher than an empty one, and open it has all of them", ["for-you"], async ({ page, stranger }) => {
    await open(page, "/for-you");
    await page.getByRole("link", { name: "You loved 26" }).click();
    // The page before has a heading and a button of these names, too.
    await shows(page, "Your games");
    await page.getByRole("button", { name: "Rate more games" }).click();
    await shows(page, "What have you loved?");
    await expect(page.locator(".pile [data-stands]")).toHaveCount(24);
    await still(page);
    await stranger.setViewportSize(page.viewportSize()!);
    await open(stranger, "/for-you");
    await stranger.getByRole("button", { name: "Skip", exact: true }).click();
    await still(stranger);
    expect(await topOf(page, ".ideas"), "The games for them begin at the same place").toBeCloseTo(await topOf(stranger, ".ideas"), 1);
    await shelf(page).click();
    await expect(onShelf(page)).toHaveCount(26);
  });

  journey("“Rate more” counts, also while the page still draws what they pressed before", ["for-you"], async ({ page }) => {
    const { hold, letGo } = await slowToDraw(page);
    await open(page, "/for-you?side=critics");
    await hold();
    await page.getByRole("link", { name: "You loved 26" }).click();
    await expect(page).toHaveURL(/show=rated/);
    await page.getByRole("button", { name: "Rate more games" }).click();
    await expect(page).not.toHaveURL(/show=rated/);
    await letGo();
    await still(page);
    await shows(page, "What have you loved?");
    await expect(page).toHaveURL(/\/for-you\?side=critics$/);
    await page.goBack();
    await shows(page, "Your games");
  });

  journey("a filter that is pressed right after a kind of game keeps that, and the other way around", ["for-you"], async ({ page }) => {
    const { hold, letGo } = await slowToDraw(page);
    await open(page, "/for-you");
    const kinds = page.getByRole("region", { name: "What you love" }).locator("button.taste-tile");
    await hold();
    await kinds.nth(1).click();
    await expect(page).toHaveURL(/kind=2/);
    await page.getByRole("combobox", { name: "With whom" }).selectOption({ label: "Two on one screen" });
    await expect(page).toHaveURL(/play=/);
    await expect(page, "The kind stays").toHaveURL(/kind=2/);
    await kinds.nth(0).click();
    await expect(page).toHaveURL(/kind=1/);
    await expect(page, "The filter stays").toHaveURL(/play=/);
    await letGo();
    await still(page);
    await expect(page).toHaveURL(/play=.*kind=1/);
    await expect(kinds.nth(0)).toHaveAttribute("aria-pressed", "true");
  });

  journey("“Rate more” counts, also while what they pressed before is still on its way", ["for-you", "games"], async ({ page }) => {
    await open(page, "/for-you");
    const letGo = await holdBack(page, /\.data/);
    await page.getByRole("link", { name: "All games", exact: true }).click();
    await page.getByRole("link", { name: "You loved 26" }).click();
    await page.getByRole("button", { name: "Rate more games" }).click();
    await shows(page, "What have you loved?");
    await letGo();
    await still(page);
    await shows(page, "What have you loved?");
    await expect(page).toHaveURL(/\/for-you$/);
  });
});

journey("a list without any games shows the start, and it stays when they say the first one", ["for-you", "game"], async ({ page }) => {
  const letGo = await holdBack(page, /\.data/);
  await page.goto("/for-you?show=rated&side=critics");
  // It listens from then on, and is still on its way to the address of the start.
  await expect(page.locator("main[data-server]")).toHaveCount(0);
  await love(page, 1);
  await shows(page, "What have you loved?");
  await letGo();
  await expect(page).toHaveURL(/\/for-you\?side=critics$/);
  await still(page);
  await shows(page, "What have you loved?");
  await love(page, 3, 2);
  await still(page);
  const name = (await forThem(page).first().locator(".game-name").getAttribute("title"))!;
  await forThem(page).first().getByRole("link").click();
  await shows(page, name);
  await page.goBack();
  await shows(page, "What have you loved?");
  await page.getByRole("button", { name: "See all" }).click();
  await shows(page, "Games for you");
});

for (const [width, height] of [[2450, 1950], [390, 664]] as const) {
  test.describe(`in a window of ${width} by ${height}`, () => {
    test.use({ viewport: { width, height } });
    // The styles of a page stay when somebody goes on by a link, so they come through both that once took this one apart.
    journey(`the question, the shelf and the games lie below each other at ${width} pixels, also for whoever comes from other pages`, ["sign-in", "feel", "for-you"], async ({ page, trouble }) => {
      // Who leaves the planet gives the graphics card back, and Firefox tells.
      trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/);
      const menu = (name: string) => page.getByRole("banner").getByRole("link", { name, exact: true });
      await open(page, "/sign-in");
      await menu("By feel").click();
      await expect(page).toHaveURL("/");
      await still(page);
      await menu("For you").click();
      await shows(page, "What have you loved?");
      await still(page);
      const box = async (found: Locator) => (await found.boundingBox())!;
      const asking = await box(table(page));
      const loved = await box(page.getByRole("heading", { name: "You loved", exact: true }));
      const theirs = await box(page.getByRole("heading", { name: "Games for you" }));
      const cards = await box(page.getByRole("list", { name: "Games for you" }));
      expect(loved.y, "“You loved” begins below the covers that ask").toBeGreaterThanOrEqual(asking.y + asking.height);
      expect.soft(theirs.y, "“Games for you” begins below “You loved”").toBeGreaterThanOrEqual(loved.y + loved.height);
      expect.soft(cards.y, "Their cards begin below “Games for you”").toBeGreaterThanOrEqual(theirs.y + theirs.height);
    });
  });
}

test.describe("for somebody who rated different editions of the same games", () => {
  test.use({ said: { loved: [1, 2, 3], fine: [6] } });
  journey("the shelf keeps all three, and progress counts the latest opinion per game", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    await page.getByRole("button", { name: "Rate more games" }).click();
    await expect(page.getByText("1 of 3 games you loved")).toBeAttached();
    await expect(page.locator(".pile [data-stands]")).toHaveCount(3);
    await expect(page.locator(".ideas .onward")).toBeDisabled();
  });
});

test.describe("for somebody who said more than what they loved", () => {
  test.use({ said: { loved: [10, 12, 19], fine: [6] } });
  journey("“See all” counts, also while what they pressed before is still on its way", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    await page.getByRole("button", { name: "Rate more games" }).click();
    await shows(page, "What have you loved?");
    await still(page);
    const letGo = await holdBack(page, /\.data/);
    await page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: /Your games/ }).click();
    await page.getByRole("button", { name: "See all" }).click();
    await shows(page, "Games for you");
    await letGo();
    await still(page);
    await shows(page, "Games for you");
    await expect(page).toHaveURL(/\/for-you$/);
  });
});

journey("the numbers 1 to 4 say it on any cover, and Ctrl+Z takes it back", ["feel"], async ({ page }) => {
  await open(page, "/");
  const cover = covers(page).first();
  await page.keyboard.press("Tab");
  await cover.locator(".tile").focus();
  await page.keyboard.press("1");
  await expect(note(page)).toContainText("Loved it");
  await expect(saidOn(cover, "loved")).toHaveCount(1);
  await page.keyboard.press("4");
  await expect(saidOn(cover, "want")).toHaveCount(1);
  // They love it still, and want to play it once more.
  await expect(saidOn(cover, "loved")).toHaveCount(1);
  expect([await taste(page), await states(page)]).toEqual([["loved"], ["want"]]);
  await page.keyboard.press("Control+z");
  await expect(saidOn(cover, "loved")).toHaveCount(1);
  await page.keyboard.press("Control+z");
  await expect(note(page)).toContainText("Taken back");
  await expect.poll(async () => [await taste(page), await states(page)]).toEqual([[], []]);
});

journey("the mouse finds the same signs in the corners of a cover", ["feel"], async ({ page }) => {
  await open(page, "/");
  const cover = covers(page).first();
  // The signs are at its lower edge. If the page were pushed for them, the cover would leave the mouse and take them along.
  await cover.locator(".game-name").scrollIntoViewIfNeeded();
  await cover.hover();
  await pressSign(page, "no");
  await expect(saidOn(cover, "no")).toHaveCount(1);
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

journey("what another tab says is there at once", ["feel"], async ({ page, context }) => {
  await open(page, "/");
  const other = await context.newPage();
  await open(other, "/");
  await other.keyboard.press("Tab");
  await covers(other).first().locator(".tile").focus();
  await other.keyboard.press("2");
  await expect(saidOn(covers(page).first(), "fine")).toHaveCount(1);
});

test.describe("with a finger", () => {
  test.use({ phone: true });
  journey("a touch in the corner opens the signs where the thumb is", ["feel"], async ({ page }) => {
    await open(page, "/");
    const cover = covers(page).first();
    await openCorners(page, cover);
    expect(await taste(page), "It only opens").toEqual([]);
    // WebKit moves a touch near a cover onto it, so this one is far from all of them.
    await page.getByRole("heading", { level: 1 }).tap();
    await expect(openSigns(page)).toHaveCount(0);
    await openCorners(page, cover);
    await touchSign(page, "loved");
    await expect(saidOn(cover, "loved")).toHaveCount(1);
  });
  journey("a thumb answers a game in the row with the same signs", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    for (const count of [1, 2, 3]) {
      await table(page).getByRole("button", { name: /^Loved it: / }).first().tap();
      await expect.poll(() => taste(page)).toHaveLength(count);
      await still(page);
    }
    await expect(forThem(page)).toHaveCount(6);
    const [first] = await inRow(page);
    await openCorners(page, forThem(page).first());
    await touchSign(page, "want");
    await expect.poll(() => words(page)).toContainEqual([first, "want"]);
    await expect(forThem(page)).toHaveCount(6);
    await still(page);
    expect(await inRow(page)).not.toContain(first);
    await page.getByRole("button", { name: "Undo: Want to play" }).tap();
    await expect(forThem(page).first()).toHaveAttribute("data-game", first!);
  });
  journey("the covers to pick from are pushed sideways, and at their end lie other games", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    const row = table(page);
    const names = () => row.getByRole("button", { name: /^Loved it: / }).evaluateAll((all) => all.map((one) => one.getAttribute("aria-label")));
    const before = await names();
    const last = row.getByRole("button", { name: "Other games" });
    await expect(last).not.toBeInViewport();
    await last.scrollIntoViewIfNeeded();
    expect(await taste(page), "Pushing the row says nothing about a game").toEqual([]);
    await last.tap();
    await expect.poll(async () => (await names()).filter((name) => before.includes(name))).toEqual([]);
    await expect.poll(() => row.evaluate((list) => list.scrollLeft), "The new ones are seen from the first on").toBe(0);
  });
  journey("a thumb takes a game off the opened shelf", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    await table(page).getByRole("button", { name: /^Loved it: / }).first().tap();
    await expect.poll(() => taste(page)).toEqual(["loved"]);
    await still(page);
    await shelf(page).tap();
    await openCorners(page, onShelf(page).first());
    await touchSign(page, "loved");
    await expect.poll(() => taste(page)).toEqual([]);
    await page.getByRole("button", { name: /^Undo/ }).tap();
    await expect.poll(() => taste(page)).toEqual(["loved"]);
  });
  journey("a finger picks three games and gets its own wall", ["for-you"], async ({ page }) => {
    await open(page, "/for-you");
    for (const said of [1, 2, 3]) {
      await table(page).getByRole("button", { name: /^Loved it: / }).first().tap();
      await expect.poll(() => taste(page)).toHaveLength(said);
      await still(page);
    }
    await page.getByRole("button", { name: "See all" }).tap();
    await shows(page, "Games for you");
    await expect(covers(page).first()).toBeVisible();
  });
});

/** Something changes below a mouse that lies there. A browser tells the page then that the mouse is over something new, and hasn't moved. */
const changesBelow = (page: Page, what: string[], at: { x: number; y: number }) => page.evaluate(({ types, x, y }) => {
  for (const type of types) document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse", clientX: x, clientY: y }));
}, { types: what, ...at });
/** The middle of a cover, in whole pixels, as a mouse has them. */
async function middleOf(cover: Locator): Promise<{ x: number; y: number }> {
  await cover.scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await cover.boundingBox())!;
  return { x: Math.round(x + width / 2), y: Math.round(y + height / 2) };
}

journey("the keyboard keeps its cover when something changes below a mouse that lies still", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  await still(page);
  // The mouse lies on the fourth game, and the keyboard is on the first one.
  const at = await middleOf(forThem(page).nth(3));
  await page.mouse.move(at.x, at.y);
  await still(page);
  await page.keyboard.press("Tab");
  await forThem(page).nth(0).locator(".tile").focus();
  const [first] = await inRow(page);
  // The browser tells of it as well, as soon as the page has moved. So it has to be where the mouse really is.
  await changesBelow(page, ["pointermove", "pointerover"], at);
  await expect(forThem(page).nth(0).locator(".corners-open")).toBeVisible();
  await page.keyboard.press("2");
  await expect.poll(() => words(page)).toContainEqual([first, "fine"]);
});

journey("the keyboard keeps its cover also when the mouse hasn't moved since the page came", ["games"], async ({ page }) => {
  await open(page, "/games");
  const strip = (at: number) => covers(page).nth(at).locator(".corners-open");
  await page.keyboard.press("Tab");
  await covers(page).nth(0).locator(".tile").focus();
  await expect(strip(0)).toBeVisible();
  const at = await middleOf(covers(page).nth(1));
  await changesBelow(page, ["pointerover"], at);
  await still(page);
  await expect(strip(0)).toBeVisible();
  // Whoever takes the mouse has it.
  await page.mouse.move(at.x, at.y, { steps: 3 });
  await expect(strip(1)).toBeVisible();
});

test.describe("for somebody who has said a few things", () => {
  test.use({ said: { loved: [1, 10, 12, 19], want: [7] } });

  journey("the surest games for somebody stand below what they have said, and lead to all of them", ["for-you"], async ({ page }) => {
    await open(page, "/for-you?show=want");
    const row = page.locator(".own-row");
    await expect(row.locator(".brick").filter({ visible: true })).toHaveCount(6);
    const ids = await row.locator(".brick").evaluateAll((bricks) => bricks.map((brick) => Number((brick as HTMLElement).dataset.game)));
    expect(ids.filter((id) => [1, 7, 10, 12, 19].includes(id)), "They have said something about none of them").toEqual([]);
    await row.getByRole("link", { name: "Games for you" }).click();
    await shows(page, "Games for you");
    await expect(row, "There the wall has them").toHaveCount(0);
  });
});

test.describe("saved games", () => {
  test.use({ said: { loved: [1, 10, 12], no: [16], want: [7] } });

  journey("taking back the last word in Want to play leaves the cover ready to change again", ["for-you"], async ({ page }) => {
    await open(page, "/for-you?show=want");
    const cover = page.locator('.said-list [data-game="7"]');
    await cover.locator(".tile").focus();
    await page.keyboard.press("4");
    await page.keyboard.press("Tab");
    await still(page);
    await expect(cover).toBeVisible();
    await expect(saidOn(cover, "want")).toHaveCount(0);
    await cover.locator(".tile").focus();
    await page.keyboard.press("6");
    await expect(saidOn(cover, "finished")).toBeVisible();
    await page.getByRole("link", { name: /Your games/ }).click();
    await expect(page.getByRole("heading", { name: "Finished 1" })).toBeVisible();
  });

  journey("ordinary groups sort by name and regroup only when the order changes", ["for-you"], async ({ page }) => {
    await open(page, "/for-you?show=rated");
    const loved = page.locator(".said-list").filter({ has: page.getByRole("heading", { name: /You loved/ }) });
    const first = loved.locator(".tile").first();
    await first.focus();
    await page.keyboard.press("2");
    const order = loved.getByRole("combobox");
    await order.focus();
    await still(page);
    await expect(loved.locator(".tile")).toHaveCount(3);
    await order.selectOption({ label: "Name" });
    await expect(loved.locator(".tile")).toHaveCount(2);
    const names = await loved.locator(".game-name").allTextContents();
    expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, "en")));
    await expect(page.getByRole("heading", { name: "It was fine 1" })).toBeVisible();
  });

  journey("the lists share one request for covers even when an opinion changes", ["for-you"], async ({ page }) => {
    const questions: number[][] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/taste/cards")) questions.push((request.postDataJSON() as { games: number[] }).games);
    });
    await open(page, "/for-you?show=rated");
    const tile = page.locator(".said-list .tile").first();
    await tile.focus();
    await page.keyboard.press("2");
    await still(page);
    expect(questions).toEqual([[1, 10, 12, 16]]);
  });

  for (const show of ["want", "rated"]) {
    journey(`missing covers can be asked for again on ${show}`, ["for-you"], async ({ page, trouble }) => {
      trouble.expect(/\/taste\/cards/, /Failed to load resource/);
      await page.route(/\/taste\/cards/, (route) => route.fulfill({ status: 503, body: "" }));
      await open(page, `/for-you?show=${show}`);
      await expect(page.getByRole("alert")).toContainText("Your games didn’t arrive.");
      await page.unroute(/\/taste\/cards/);
      const request = page.waitForRequest(/\/taste\/cards/);
      await page.getByRole("button", { name: "Try again" }).click();
      if (show === "want") expect((await request).postDataJSON()).toMatchObject({ games: [7] });
      await expect(page.locator(".said-list .tile").first()).toBeVisible();
      await expect(page.getByRole("alert")).toHaveCount(0);
    });
  }
});

journey("an existing browser knows its list before the first page is drawn", ["for-you"], async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("goodplay.taste", JSON.stringify({ goodplay: "taste", version: 1, games: [{ id: 1, verdict: "loved", at: 1 }], traits: {} }));
    localStorage.setItem("goodplay.states", JSON.stringify({ of: null, revision: null, states: [{ id: 10, state: "playing", at: 1 }], waiting: null }));
  });
  const draw = await holdBack(page, /\.js$/);
  await page.goto("/for-you?show=rated", { waitUntil: "commit" });
  try {
    await expect(page.locator(".for-you[data-server][data-known]")).toHaveCount(1);
  } finally {
    await draw();
  }
  await expect(page.locator(".said-list h2")).toHaveText(["Playing 1", "You loved 1"]);
});

test.describe("after rebuilding from scratch", () => {
  test.use({ planet: true });

  journey("a fresh catalog leaves an existing browser's list alone", ["for-you"], async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("goodplay.taste", JSON.stringify({ goodplay: "taste", version: 1, games: [{ id: 1, verdict: "loved", at: 1 }], traits: {} }));
      localStorage.setItem("goodplay.states", JSON.stringify({ of: null, revision: null, states: [{ id: 10, state: "playing", at: 1 }], waiting: null }));
    });
    await open(page, "/for-you?show=rated");
    await shows(page, "What have you loved?");
    await expect(page.getByRole("link", { name: /Your games/ })).toHaveCount(0);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("goodplay.taste")!).games)).toHaveLength(1);
  });
});

const setupButton = (page: Page) => page.getByRole("button", { name: "Steam & settings" });

journey("Escape closes the settings as soon as they have the focus", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await page.getByRole("region", { name: "Settings" }).getByRole("button", { name: "Skip" }).press("Enter");
  await expect(setupButton(page)).toBeFocused();
  // Nobody is faster than a key that comes with the focus itself.
  await page.evaluate(() => {
    document.addEventListener("focusin", ({ target }) => {
      const at = target as Element;
      if (at.matches(".taste-setup")) at.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
  });
  await setupButton(page).press("Enter");
  await expect(page.getByRole("region", { name: "Settings" })).toHaveCount(0);
  await expect(setupButton(page)).toBeFocused();
});

journey("the first visit allows immediate ratings, skipping and reopening by keyboard", ["for-you"], async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/for-you");
  const setup = page.getByRole("region", { name: "Settings" });
  await expect(setup.getByRole("link", { name: "English" })).toHaveAttribute("aria-current", "true");
  await expect(connectSteam(page)).toBeVisible();
  await expect(table(page)).toBeVisible();
  await setup.getByRole("button", { name: "Skip" }).press("Enter");
  await expect(setupButton(page)).toBeFocused();
  await page.reload();
  await still(page);
  await expect(setup).toHaveCount(0);
  await setupButton(page).press("Enter");
  await expect(setup).toBeFocused();
  await setup.press("Escape");
  await expect(setupButton(page)).toBeFocused();
  await love(page, 1);
});

journey("several platforms survive switching languages and a Steam trip from German", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  const picker = page.locator("#setup-platform");
  await picker.press("Enter");
  const boxes = page.locator("#setup-platform-panel input[type=checkbox]");
  const platforms = new URLSearchParams();
  for (const index of [0, 1]) {
    const box = boxes.nth(index);
    platforms.append("platform", await box.inputValue());
    await box.press("Space");
    await expect(box).toBeChecked();
  }
  await boxes.nth(1).press("Escape");
  await expect(picker).toBeFocused();
  await page.locator(".taste-setup").getByRole("link", { name: "Deutsch" }).click();
  await expect(page).toHaveURL("/de/for-you?" + platforms);
  await still(page);
  await expect(picker).toHaveText("2 Plattformen");
  await expect(page.locator(".taste-setup [aria-current]")).toHaveText("Deutsch");
  expect(await page.evaluate(() => document.cookie.includes("goodplay.language=de"))).toBe(true);
  const trip = "b".repeat(48);
  await page.route("**/made-up-steam", (route) => route.fulfill({
    contentType: "text/html", body: `<!doctype html><script>location.replace("/de/for-you?steam=${trip}")</script>`,
  }));
  await page.route("**/de/steam-games", (route) => route.fulfill({
    json: route.request().headers()["x-goodplay-steam"] === trip
      ? { status: "played", games: [{ id: 1, minutes: 120 }] }
      : { login: "/made-up-steam" },
  }));
  await page.getByRole("button", { name: /Steam verbinden/ }).click();
  await expect(page).toHaveURL("/de/for-you?show=rated&" + platforms);
  await expect(page.locator(".steam-list .hours")).toBeVisible();
  await page.getByRole("button", { name: "Steam & Einstellungen" }).click();
  await expect(picker).toHaveText("2 Plattformen");
  await page.locator(".taste-setup").getByRole("link", { name: "English" }).click();
  await still(page);
  await expect(picker).toHaveText("2 platforms");
  await picker.click();
  await expect(boxes.and(page.locator(":checked"))).toHaveCount(2);
  await page.locator("#setup-platform-panel .button").click();
  await page.locator(".taste-setup > .setup-done").click();
  await expect(page.locator(".views .setup-open")).toBeVisible();
  await expect(page.locator(".steam-list .hours")).toBeVisible();
});

journey("the wall keeps both platforms when changing age and can clear them together", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  await page.locator(".ideas .onward").click();
  const picker = page.locator(".among #platform");
  await picker.click();
  const boxes = page.locator("#platform-panel input[type=checkbox]");
  await boxes.first().check();
  await boxes.nth(1).check();
  await page.locator("#platform-panel .button").click();
  await expect(picker).toHaveText("2 platforms");
  await page.locator(".among #age").selectOption({ index: 1 });
  await expect(page).toHaveURL(/age=/);
  expect(new URL(page.url()).searchParams.getAll("platform")).toHaveLength(2);
  await picker.click();
  await boxes.first().uncheck();
  await expect(page).toHaveURL((url) => url.searchParams.getAll("platform").length === 1);
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(picker).toHaveText("Any platform");
  await expect(page).toHaveURL((url) => !url.searchParams.has("platform"));
  expect(new URL(page.url()).searchParams.has("age")).toBe(true);
});

async function steamStart(page: Page) {
  await open(page, "/for-you");
  await love(page, 3);
  await expect(forThem(page)).toHaveCount(IDEAS);
  const id = Number((await inRow(page))[0]);
  const json = { status: "played", games: [{ id, minutes: 120 }] };
  return { id, json };
}

journey("rating three Steam games leaves the first ready for Finished and the next page starts with game 25", ["for-you"], async ({ page }) => {
  const games = Array.from({ length: 30 }, (_, at) => at + 1).filter((id) => ![3, 4, 5, 17].includes(id)).map((id) => ({ id, minutes: 100 - id }));
  await page.route("**/steam-games", (route) => route.fulfill({ json: { status: "played", games } }));
  await open(page, "/for-you");
  await page.getByRole("button", { name: "Connect Steam to import my games", exact: true }).click();
  const steam = page.locator(".steam-list");
  const tiles = steam.locator(".tile");
  const posters = steam.locator(".brick");
  await expect(posters).toHaveCount(24);
  await steam.getByRole("button", { name: "Next page" }).first().focus();
  await page.keyboard.press("Tab");
  await expect(tiles.first()).toBeFocused();
  for (const index of [0, 1, 2]) {
    await tiles.nth(index).focus();
    await page.keyboard.press(String(index + 1));
  }
  await tiles.first().focus();
  await page.keyboard.press("6");
  await steam.getByRole("combobox").focus();
  await still(page);
  await expect(posters.first()).toHaveAttribute("data-game", "1");
  await expect(saidOn(posters.first(), "loved")).toBeVisible();
  await expect(saidOn(posters.first(), "finished")).toBeVisible();
  await expect(steam.getByRole("heading")).toHaveText("From Steam 26");
  await steam.getByRole("button", { name: "Next page" }).last().click();
  await expect(posters.first()).toHaveAttribute("data-game", "29");
  await expect(posters.last()).toHaveAttribute("data-game", "30");
  await expect(steam.getByRole("heading")).toHaveText("From Steam 23");
  await steam.getByRole("button", { name: "Previous page" }).first().click();
  await expect(posters.first()).toHaveAttribute("data-game", "7");
  await steam.getByRole("combobox").selectOption({ label: "Least played" });
  await expect(posters.first()).toHaveAttribute("data-game", "30");
});

journey("Steam games stay in Your games, leave the suggestions, and have one removal with Undo", ["for-you", "game"], async ({ page }) => {
  const { id, json } = await steamStart(page);
  const known = Number((await words(page))[0]![0]);
  const before = await words(page);
  await page.route("**/steam-games", (route) => route.fulfill({ json: { ...json, games: [...json.games, { id: known, minutes: 40 }] } }));
  const bring = page.getByRole("button", { name: "Connect Steam to import my games", exact: true });
  await expect(bring).toHaveCount(1);
  await expect(bring.getByText("Import my games")).toBeVisible();
  const hours = page.locator(".steam-list .hours");
  const [request] = await Promise.all([page.waitForRequest("**/steam-games"), bring.click()]);
  expect(request.headers()["x-goodplay-catalog"]).toBe(await page.locator("html").getAttribute("data-catalog"));
  await expect(page).toHaveURL("/for-you?show=rated");
  await expect(hours).toHaveText("2 h");
  await page.reload();
  await expect(hours).toHaveText("2 h");
  await expect(page.locator(`.own-row [data-game="${id}"]`)).toHaveCount(0);
  await page.locator(".steam-list .tile").first().click();
  await expect(page).toHaveURL(/\/game\//);
  await page.goBack();
  await expect(hours).toHaveText("2 h");
  await page.getByRole("button", { name: "Rate more games" }).click();
  await expect(table(page).locator(".hours")).toHaveText("2 h");
  await expect.poll(() => inRow(page)).not.toContain(String(id));
  await page.getByRole("button", { name: "Usual games" }).click();
  await page.getByRole("button", { name: "See all" }).click();
  await expect(setupButton(page)).toBeVisible();
  await expect(page.locator(`.own-wall [data-game="${id}"]`)).toHaveCount(0);
  await page.getByRole("link", { name: /Your games/ }).click();
  await expect(hours).toHaveText("2 h");
  await page.getByRole("button", { name: "Steam import options" }).click();
  await page.getByRole("button", { name: "Remove Steam games" }).click();
  const dialog = page.getByRole("dialog", { name: "Remove 2 imported games from GoodPlay?" });
  await expect(dialog).toContainText("Your ratings stay. Reconnect Steam anytime.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(hours).toHaveText("2 h");
  await page.getByRole("button", { name: "Steam import options" }).click();
  await page.getByRole("button", { name: "Remove Steam games" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove Steam games" }).click();
  await expect(hours).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(hours).toHaveText("2 h");
  expect(await words(page)).toEqual(before);
  await page.locator(".steam-list .tile").first().hover();
  await pressSign(page, "loved");
  await expect.poll(() => taste(page)).toHaveLength(4);
  await page.mouse.move(0, 0);
  await still(page);
  await expect(hours).toHaveText("2 h");
  await page.reload();
  await expect(page.getByText("You loved 4")).toBeVisible();
  await expect(hours).toHaveCount(0);
  await expect(page.locator(`.said-list [data-game="${id}"]`)).toHaveCount(1);
  expect(await taste(page)).toHaveLength(4);
});

journey("a Steam import still waiting when a game opens cannot arrive later", ["for-you", "game"], async ({ page }) => {
  const { json } = await steamStart(page);
  const pending = Promise.withResolvers<void>();
  await page.route("**/steam-games", async (route) => {
    await pending.promise;
    await route.fulfill({ json });
  });
  const bring = page.getByRole("button", { name: "Connect Steam to import my games", exact: true });
  await Promise.all([page.waitForRequest("**/steam-games"), bring.click()]);
  await forThem(page).first().getByRole("link").click();
  await expect(page).toHaveURL(/\/game\//);
  await expect(page.locator('[data-lies="below"] .table')).toHaveCount(1);
  pending.resolve();
  await page.goBack();
  await expect(setupButton(page)).toBeVisible();
  await expect(table(page).locator(".hours")).toHaveCount(0);
});

journey("signing out in another tab clears the Steam games", ["sign-in", "account", "for-you"], async ({ page, context }) => {
  await open(page, "/sign-in?to=/for-you");
  await signIn(page, anyMailbox());
  const json = { status: "played", games: [{ id: 1, minutes: 120 }] };
  await page.route("**/steam-games", (route) => route.fulfill({ json }));
  await page.getByRole("button", { name: "Connect Steam to import my games", exact: true }).click();
  await expect(page.locator(".steam-list .hours")).toHaveText("2 h");
  const other = await context.newPage();
  await open(other, "/account");
  await other.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await expect(page.locator(".hours")).toHaveCount(0);
  await expect(setupButton(page)).toBeVisible();
});

test.describe("a Steam trip from an existing wall", () => {
  test.use({ said: { loved: [1, 10, 12, 19, 22] } });

  /** Two document loads as on the trip to Steam. Only the return page can claim the games. */
  async function visitSteam(page: Page) {
    const trip = "a".repeat(48);
    const answer = Promise.withResolvers<void>();
    let claims = 0;
    await page.route("**/made-up-steam", (route) => route.fulfill({
      contentType: "text/html", body: `<!doctype html><script>location.replace("/for-you?steam=${trip}")</script>`,
    }));
    await page.route("**/steam-games", async (route) => {
      const step = route.request().headers()["x-goodplay-steam"];
      if (step === "start") return route.fulfill({ json: { login: "/made-up-steam" } });
      if (step !== trip || claims++) return route.fulfill({ json: { status: "cancelled" } });
      await answer.promise;
      await route.fulfill({ json: { status: "played", games: [{ id: 7, minutes: 120 }] } });
    });
    const button = page.getByRole("button", { name: "Connect Steam to import my games", exact: true });
    await setupButton(page).click();
    await expect(button).toBeVisible();
    await expect(page.getByRole("button", { name: "Rate more" })).toBeVisible();
    await Promise.all([page.waitForURL(/\/for-you\?steam=/, { waitUntil: "commit" }), button.click()]);
    return { answer, claims: () => claims };
  }

  journey("a slow sign-in check leaves all five loves and the games from Steam in Your games", ["for-you"], async ({ page, context, baseURL, trouble }) => {
    await open(page, "/for-you");
    // A cookie can outlive the session. A guest with local games still has a wall.
    await context.addCookies([{ name: "goodplay.session_token", value: "expired", url: baseURL! }]);
    trouble.expect(/account\/list answers with 401/, /Failed to load resource.*401/);
    const check = Promise.withResolvers<void>();
    await page.route("**/account/list", async (route) => {
      await check.promise;
      await route.fulfill({ status: 401, body: "" });
    });
    const checking = page.waitForRequest("**/account/list");
    const { answer, claims } = await visitSteam(page);
    await checking;
    await expect(page.getByText("Importing your Steam games …").or(page.getByText("Getting your games …"))).toBeVisible();
    check.resolve();
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    answer.resolve();
    await expect(page.locator(".steam-list .hours")).toHaveText("2 h");
    await expect(page).toHaveURL("/for-you?show=rated");
    expect(claims()).toBe(1);
    expect(await taste(page)).toEqual(Array(5).fill("loved"));
  });

  for (const expired of [false, true]) journey(`reloading during a Steam return${expired ? " with an expired session" : ""} shows an interrupted import`, ["for-you"], async ({ page, context, baseURL, trouble }) => {
    await open(page, "/for-you");
    const { answer, claims } = await visitSteam(page);
    await expect.poll(claims).toBe(1);
    await expect(page.getByText("Importing your Steam games …")).toBeVisible();
    if (expired) {
      await context.addCookies([{ name: "goodplay.session_token", value: "expired", url: baseURL! }]);
      trouble.expect(/account\/list answers with 401/, /Failed to load resource.*401/);
      await page.route("**/account/list", (route) => route.fulfill({ status: 401, body: "" }));
    }
    await page.reload();
    answer.resolve();
    await still(page);
    await expect(page.getByText("No games imported from Steam.")).toBeVisible();
    await expect(table(page)).toBeVisible();
    await expect(page).toHaveURL("/for-you");
  });
});

journey("only played Steam games, refreshed as a guest and saved on another device", ["for-you", "sign-in", "open-mail", "account"], async ({ page, stranger }) => {
  const email = anyMailbox();
  const games = [{ id: 1, minutes: 125 }];
  await page.route("**/steam-games", (route) => route.fulfill({ json: { status: "played", games } }));
  await open(page, "/for-you");
  const bring = page.getByRole("button", { name: "Connect Steam to import my games", exact: true });
  await bring.click();
  const hours = page.locator(".steam-list .hours");
  await expect(hours).toHaveText("2 h");
  games[0]!.minutes = 305;
  games.push({ id: 9, minutes: 12 });
  await setupButton(page).click();
  await bring.click();
  await expect(hours).toHaveText(["5 h", "<1 h"]);
  await page.evaluate(() => {
    const key = "goodplay.steam" + document.documentElement.dataset.catalog;
    const library = JSON.parse(localStorage.getItem(key)!);
    library.games[1][2] = Date.UTC(2020, 0, 2, 12);
    localStorage.setItem(key, JSON.stringify(library));
  });
  await page.reload();
  await expect(page.locator(".steam-details time")).toContainText("2020");
  await page.route("**/steam-games", (route) => route.fulfill({ json: { status: "private" } }));
  await setupButton(page).click();
  await bring.click();
  await expect(page.getByText("Your Steam games look private.")).toBeVisible();
  await page.getByRole("link", { name: "Your games 2" }).click();
  await expect(hours).toHaveText(["5 h", "<1 h"]);
  expect(await taste(page)).toEqual([]);
  expect(await states(page)).toEqual([]);
  await open(page, "/sign-up?to=/account");
  await shows(page, "Save your 2 games");
  const saved = page.waitForResponse((response) => response.url().endsWith("/account/list") && response.request().headers()["x-goodplay-library"] === "1");
  await signIn(page, email);
  expect((await saved).ok()).toBe(true);
  await expect(page.getByRole("link", { name: "2 games" })).toBeVisible();
  await open(stranger, "/sign-in?to=/for-you?show=rated");
  await signIn(stranger, email);
  await expect(stranger.locator(".steam-list .hours")).toHaveText(["5 h", "<1 h"]);
  expect(await taste(stranger)).toEqual([]);
});

journey("a Steam import started before another person signs in cannot enter their account", ["for-you", "sign-in", "open-mail"], async ({ page, context }) => {
  await open(page, "/for-you");
  await page.route("**/steam-games", (route) => route.fulfill({ json: { login: "/made-up-steam" } }));
  await page.route("**/made-up-steam", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Steam</title>" }));
  await page.getByRole("button", { name: "Connect Steam to import my games", exact: true }).click();
  await page.waitForURL("**/made-up-steam");
  const other = await context.newPage();
  await open(other, "/sign-in?to=/account");
  await signIn(other, anyMailbox());
  await shows(other, "Your account");
  await page.route("**/steam-games", (route) => route.fulfill({ json: { status: "played", games: [{ id: 1, minutes: 120 }] } }));
  await open(page, "/for-you?steam=" + "a".repeat(48));
  await expect(page.getByText("No games imported from Steam.")).toBeVisible();
  await expect(page.locator(".steam-list")).toHaveCount(0);
});

const connectSteam = (page: Page) => page.getByRole("button", { name: "Connect Steam to import my games", exact: true });
const steamHours = (page: Page) => page.locator(".steam-list .hours");
journey("a removal keeps its Undo while another tab is open", ["for-you", "sign-in"], async ({ page, context }) => {
  await open(page, "/sign-in?to=/for-you");
  await signIn(page, anyMailbox());
  await page.route("**/steam-games", (route) => route.fulfill({ json: { status: "played", games: [{ id: 1, minutes: 120 }] } }));
  await connectSteam(page).click();
  await expect(steamHours(page)).toHaveText("2 h");
  const other = await context.newPage();
  await open(other, "/for-you?show=rated");
  await expect(steamHours(other)).toHaveText("2 h");
  await page.getByRole("button", { name: "Steam import options" }).click();
  await page.getByRole("button", { name: "Remove Steam games" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove Steam games" }).click();
  await expect(steamHours(other)).toHaveCount(0);
  await expect(note(page)).toContainText("Removed Steam games");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(steamHours(page)).toHaveText("2 h");
  await expect(steamHours(other)).toHaveText("2 h");
});

journey("games from Steam that can't join hold back nothing, and are not kept for later", ["for-you", "sign-in", "account"], async ({ page, stranger }) => {
  const email = anyMailbox();
  await open(stranger, "/sign-in?to=/for-you");
  await signIn(stranger, email);
  await open(page, "/for-you");
  await love(page, 1);
  await page.route("**/steam-games", (route) => route.fulfill({ json: { status: "played", games: [{ id: 1, minutes: 120 }] } }));
  await connectSteam(page).click();
  await expect(steamHours(page)).toHaveText("2 h");
  // Imports have been switched off since.
  await page.route("**/account/list", async (route) => {
    const question = route.request().postDataJSON();
    if (!question.steam?.games?.length) return route.fallback();
    await route.fulfill({ json: { account: question.account, revision: question.since, now: Date.now(), states: true, form: null, steam: { revision: 0, games: [], problem: "off" } } });
  });
  await open(page, "/sign-in?to=/for-you?show=rated");
  await signIn(page, email);
  await expect(note(page)).toContainText("Your Steam games didn’t come along");
  await expect(steamHours(page)).toHaveCount(0);
  await stranger.reload();
  await expect(stranger.getByRole("heading", { name: "You loved 1" })).toBeVisible();
  await page.unroute("**/account/list");
  await open(page, "/for-you?show=rated");
  await expect(steamHours(page)).toHaveCount(0);
  await setupButton(page).click();
  await connectSteam(page).click();
  await expect(steamHours(page)).toHaveText("2 h");
});
