import { anyMailbox, expect, holdBack, journey, open, type Page, shows, signIn, still, test } from "../support/test.ts";

const list = (page: Page) => page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: /Your games/ });

test.describe("for somebody who has said something", () => {
  test.use({ said: { loved: [1, 10, 12], no: [16] } });

  journey("an existing browser keeps the list and what was typed when the catalog comes back", ["sign-in"], async ({ page }) => {
    let visits = 0;
    await page.route("**/sign-up", async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      // The stamp wasn't there when the document arrived. The first loader answer knows it again.
      await route.fulfill({ response, body: ++visits === 1 ? html.replace('data-catalog=""', 'data-catalog="unavailable"') : html });
    });
    const draw = await holdBack(page, /\.js$/);
    await page.goto("/sign-up", { waitUntil: "commit" });
    const field = page.getByRole("textbox", { name: "Email" });
    const email = anyMailbox();
    try {
      await field.fill(email);
    } finally {
      await draw();
    }
    await still(page);
    await shows(page, "Save your 4 games");
    await expect(field).toHaveValue(email);
    expect(visits).toBe(1);
  });

  journey("games go along to another device, and are gone from here after signing out", ["sign-in", "open-mail", "account", "for-you"], async ({ page, stranger }) => {
    const email = anyMailbox();
    await open(page, "/sign-up");
    await shows(page, "Save your 4 games");
    await signIn(page, email);

    await open(stranger, "/sign-in?to=/for-you?show=rated");
    await signIn(stranger, email);
    await open(stranger, "/for-you?show=rated");
    // Below what they have said hang others for them.
    await expect(stranger.locator(".wall:not(.own-row .wall) .brick:not([inert])")).toHaveCount(4);
    // What has only a state now goes along as well.
    await stranger.locator(".said-list .tile").last().focus();
    await stranger.keyboard.press("3");
    await stranger.keyboard.press("5");
    await expect(async () => {
      await open(page, "/for-you?show=rated");
      await expect(page.locator(".said-list h2").first()).toHaveText("Playing 1", { timeout: 2_000 });
      await expect(page.locator(".said-list h2").nth(1)).toHaveText("You loved 3", { timeout: 1_000 });
    }).toPass();

    await open(page, "/account");
    await expect(page.getByText("4 games saved")).toBeVisible();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await shows(page, "What do you feel like playing?");
    await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "For you" }).click();
    await shows(page, "What have you loved?");

    await stranger.reload();
    await expect(list(stranger)).toContainText("4");
  });
});

journey("what somebody with an account takes off their shelf is gone from their other device, too", ["sign-in", "open-mail", "for-you"], async ({ page, stranger }) => {
  const email = anyMailbox();
  await open(page, "/sign-in?to=/for-you");
  await signIn(page, email);
  await shows(page, "What have you loved?");
  for (const loved of [1, 2, 3]) {
    await page.getByRole("button", { name: /^Loved it: / }).first().click();
    await expect(page.getByRole("button", { name: `You loved ${loved}` })).toBeVisible();
    await still(page);
  }
  const shelf = page.getByRole("list", { name: "Games you loved" }).locator(".brick");
  await page.getByRole("button", { name: "You loved 3" }).click();
  await expect(shelf).toHaveCount(3);
  await still(page);
  await page.keyboard.press("Tab");
  await shelf.first().locator(".tile").focus();
  await page.keyboard.press("1");
  await expect(page.getByRole("button", { name: "You loved 2" })).toBeVisible();
  await still(page);

  await open(stranger, "/sign-in?to=/for-you");
  await signIn(stranger, email);
  await expect(stranger.getByRole("button", { name: "You loved 2" })).toBeVisible();
});

journey("an account is deleted, and the link that led to it is used up", ["sign-in", "open-mail", "account"], async ({ page }) => {
  const email = anyMailbox();
  await open(page, "/sign-in?to=/account");
  await signIn(page, email);
  await shows(page, "Your account");
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: "Delete account" }).click();
  await page.getByRole("button", { name: "Delete it all" }).click();
  await shows(page, "What do you feel like playing?");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await open(page, "/account");
  await shows(page, "Sign in");
});

journey("a word that is wrong is said below its field, and what was typed stays", ["sign-in"], async ({ page }) => {
  await open(page, "/sign-in");
  await page.getByRole("button", { name: "Use a password" }).click();
  const email = page.getByRole("textbox", { name: "Email" });
  await email.fill("nobody@goodplay.example");
  await page.getByLabel("Password", { exact: true }).fill("not the right one");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Email and password don’t go together.")).toBeVisible();
  await expect(email).toHaveValue("nobody@goodplay.example");
  await still(page);
});

journey("signing out clears the account in another tab", ["sign-in", "account"], async ({ page, context }) => {
  const email = anyMailbox();
  await open(page, "/sign-in?to=/account");
  await signIn(page, email);
  await expect(page.getByText(email)).toBeVisible();
  const other = await context.newPage();
  await open(other, "/account");
  await other.getByRole("button", { name: "Sign out", exact: true }).click();
  await shows(other, "What do you feel like playing?");
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Ways to sign in" })).toHaveCount(0);
});

journey("signing out clears an open shelf in another tab", ["sign-in", "account", "for-you"], async ({ page, context }) => {
  await open(page, "/sign-in?to=/for-you");
  await signIn(page, anyMailbox());
  await page.getByRole("button", { name: /^Loved it: / }).first().click();
  await page.getByRole("button", { name: "You loved 1" }).click();
  const shelf = page.getByRole("list", { name: "Games you loved" }).locator(".brick");
  await expect(shelf).toHaveCount(1);
  const other = await context.newPage();
  await open(other, "/account");
  await other.getByRole("button", { name: "Sign out", exact: true }).click();
  await shows(other, "What do you feel like playing?");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await still(page);
  await expect(shelf).toHaveCount(0);
  await expect(page.locator(".taste-note output")).toBeEmpty();
});

journey("an existing browser brings its list and waiting changes to the first visit", ["sign-in", "for-you"], async ({ page }) => {
  await open(page, "/sign-in?to=/for-you");
  await signIn(page, anyMailbox());
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("goodplay.account") ?? "{}").is)).toBe("in");
  await page.evaluate(() => {
    const link = JSON.parse(localStorage.getItem("goodplay.account")!);
    const at = Date.now();
    const game = { id: 1, verdict: "loved", at };
    const state = { id: 10, state: "playing", at };
    const change = { changed: at, base: link.revision };
    link.waiting.games = [{ ...game, ...change, opinion: game.verdict }];
    localStorage.setItem("goodplay.account", JSON.stringify(link));
    localStorage.setItem("goodplay.taste", JSON.stringify({ goodplay: "taste", version: 1, games: [game], traits: {} }));
    localStorage.setItem("goodplay.states", JSON.stringify({ of: link.account, revision: link.revision, states: [state], waiting: { account: link.account, states: [{ ...state, ...change }] } }));
  });
  const pending = page.waitForRequest((request) => request.url().endsWith("/account/list") && request.postDataJSON().changes.games.length > 0);
  await open(page, "/for-you?show=rated");
  expect((await pending).postDataJSON().changes).toMatchObject({ games: [{ id: 1, verdict: "loved" }], states: [{ id: 10, state: "playing" }] });
  await expect(page.locator(".said-list h2")).toHaveText(["Playing 1", "You loved 1"]);
});
