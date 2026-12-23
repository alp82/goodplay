import { anyMailbox, covers, expect, journey, open, type Page, shows, signIn, still, test } from "../support/test.ts";

const list = (page: Page) => page.getByRole("navigation", { name: "What to show" }).getByRole("link", { name: /Your games/ });

test.describe("for somebody who has said something", () => {
  test.use({ said: { loved: [1, 10, 12], no: [16] } });

  journey("games go along to another device, and are gone from here after signing out", ["sign-in", "open-mail", "account", "for-you"], async ({ page, stranger }) => {
    const email = anyMailbox();
    await open(page, "/sign-up");
    await shows(page, "Save your 4 games");
    await signIn(page, email);

    await open(stranger, "/sign-in?to=/for-you?show=rated");
    await signIn(stranger, email);
    await open(stranger, "/for-you?show=rated");
    await expect(covers(stranger)).toHaveCount(4);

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
