import { chooseDesign } from "../support/lists.ts";
import { anyMailbox, expect, journey, mailTo, open, type Page, shows, signIn, still } from "../support/test.ts";

async function makeList(page: Page, title: string) {
  await page.getByLabel("List title").fill(title);
  await page.locator(".lp input[type=search]").fill("ashfall");
  await page.locator(".hits button").filter({ hasText: "Ashfall Keep ·" }).first().click();
  await expect(page.locator(".rows li")).toHaveCount(1);
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

journey("only editing changes a list, and a game remembers the second list after reloading", ["game", "lists"], async ({ page }) => {
  await open(page, "/lists");
  await makeList(page, "First");
  await page.locator(".list-bar > a").click();
  await page.getByRole("link", { name: "+ New list" }).click();
  await makeList(page, "Second");
  for (const [design, selector] of [".rankboard", ".tiles", ".premiere", ".dial"].entries()) {
    await chooseDesign(page, design);
    await expect(page.locator(".print " + selector + " a")).toHaveCount(0);
    await button(page, "Done").click();
    await expect(page.locator(".design-picker summary")).toHaveCount(0);
    await expect(page.locator(".print " + selector + " a").first()).toHaveAttribute("href", "/game/1-ashfall-keep");
    if (design < 3) await button(page, "Edit").click();
  }
  await page.locator(".sky a").press("Enter");
  await expect(page.locator(".way-back b")).toHaveText("Second");
  await page.reload();
  await expect(page.locator(".way-back b")).toHaveText("Second");
  await page.locator(".way-back").click();
  await shows(page, "Second");
  await expect(page.locator(".sky a")).toBeVisible();
  await page.locator(".sky a").click();
  await expect(page.locator(".memberships a")).toHaveText(["First", "Second"]);
  await page.getByRole("link", { name: "First", exact: true }).click();
  await shows(page, "First");
  await page.goBack();
  await shows(page, /Ashfall Keep/);
});

journey(
  "a guest can cancel sign in and share only the chosen list by a mail link in another tab",
  ["lists", "sign-in", "open-mail", "shared-list", "game"],
  async ({ page, stranger }) => {
    const email = anyMailbox();
    await open(stranger, "/sign-in");
    await signIn(stranger, email);
    await open(stranger, "/lists");
    await makeList(stranger, "Weekend");
    await expect(stranger.getByText("Saved in your account", { exact: true })).toBeVisible();
    await open(page, "/lists");
    await makeList(page, "Private");
    await page.locator(".list-bar > a").click();
    await page.getByRole("link", { name: "+ New list" }).click();
    await makeList(page, "Weekend");
    await page.locator(".rows select").selectOption("0");
    await chooseDesign(page, 1);
    await button(page, "Done").click();
    await expect(page.getByText("Only in this browser")).toBeVisible();
    await button(page, "Publish").click();
    await expect(button(page, "Sign up and publish")).toHaveCount(0);
    await button(page, "Sign in and publish").click();
    await expect(page).toHaveURL(/sign-in\?/);
    await page.goBack();
    await shows(page, "Weekend");
    await button(page, "Publish").click();
    await button(page, "Sign in and publish").click();
    await page.getByLabel("Email", { exact: true }).fill(email);
    await page.getByLabel("Email", { exact: true }).press("Enter");
    await shows(page, "Check your mail");
    const other = await page.context().newPage();
    await other.goto(/http\S+\/sign-in\/mail#\S+/.exec(await mailTo(email))![0]);
    const field = other.getByRole("dialog").locator("input");
    await expect(field).toBeVisible();
    await expect(other.locator(".tools .withdraw")).toHaveCount(1);
    const url = await field.inputValue();
    await expect(page.getByRole("dialog").locator("input")).toHaveValue(url);
    await other.keyboard.press("Escape");
    await other.locator(".tools a").first().click();
    await expect(other.locator(".mine article")).toHaveCount(3);
    await expect(other.locator(".mine article").filter({hasText:"Weekend"})).toHaveCount(2);
    await stranger.goto(url);
    await shows(stranger, "Weekend");
    await stranger.locator(".tiles a").click();
    await expect(stranger.locator(".way-back b")).toHaveText("Weekend");
    await stranger.reload();
    await still(stranger);
    await stranger.goBack();
    await shows(stranger, "Weekend");
    await button(stranger, "Plain list").click();
    await expect(stranger.locator(".plain")).toContainText("S");
    await stranger.getByRole("link", { name: "Make your own" }).click();
    await expect(stranger.getByLabel("List title")).toHaveValue("");
    await expect(stranger.locator(".formats")).toBeVisible();
    await other.close();
  },
);

journey("only the chosen guest revision is eligible for automatic sharing", ["lists", "sign-in", "open-mail"], async ({ page }) => {
  await open(page, "/lists");
  await makeList(page, "Keep this private");
  await page.locator(".list-bar > a").click();
  await page.getByRole("link", { name: "+ New list" }).click();
  await makeList(page, "Weekend");
  await button(page, "Publish").click();
  await button(page, "Sign in and publish").click();
  await expect(page).toHaveURL(/sign-in\?/);
  const other = await page.context().newPage();
  await open(other, "/lists");
  await other.locator(".tools a").first().click();
  await other.locator(".mine article").filter({hasText:"Weekend"}).getByRole("link",{name:"Edit"}).click();
  await other.getByLabel("List title").fill("Private draft");
  await other.locator(".rows select").selectOption("1");
  await other.close();
  await signIn(page, anyMailbox());
  await expect(page.locator(".lp h1")).toHaveAccessibleName("Private draft");
  await expect(button(page, "Publish")).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  if (await button(page, "Done").isVisible()) await button(page, "Done").click();
  await button(page, "Plain list").click();
  await expect(page.locator(".plain")).toContainText("A");
});

journey("Top list positions and the selected rank survive going back after a reload", ["lists", "game"], async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 620 });
  await open(page, "/lists");
  await makeList(page, "My top two");
  await page.locator(".finder input").click();
  await page.locator(".hits button").filter({ hasText: "The Thaw" }).first().click();
  await chooseDesign(page, 2);
  await button(page, "Done").click();
  await page.locator(".ranks button").last().click();
  await expect(page.locator(".stage > b")).toHaveText("1");
  const cover = page.locator(".ranks a").last();
  await cover.scrollIntoViewIfNeeded();
  await still(page);
  const scroll = await page.evaluate(() => scrollY);
  expect(scroll).toBeGreaterThan(0);
  await cover.click();
  await expect(page.locator(".way-back b")).toHaveText("My top two");
  await page.reload();
  await still(page);
  await page.goBack();
  await expect(page.locator(".stage > b")).toHaveText("1");
  await still(page);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(scroll, 0);
});

journey(
  "an account's game shows private membership on another device and forgets it on removal",
  ["lists", "game", "sign-in"],
  async ({ page, stranger }) => {
    const email = anyMailbox();
    await open(page, "/sign-in");
    await signIn(page, email);
    await open(page, "/lists");
    await makeList(page, "My quiet weekend");
    await expect(page.getByText("Saved in your account", { exact: true })).toBeVisible();

    await open(stranger, "/sign-in?to=%2Fgame%2F1-ashfall-keep");
    await signIn(stranger, email);
    const links = stranger.locator(".memberships a");
    await expect(links).toHaveText(["My quiet weekend"]);
    await expect(stranger.locator(".page-signs .to-list")).toHaveAccessibleName(/In a list/);
    const html = await (await stranger.request.get("/game/1-ashfall-keep")).text();
    expect(html).not.toContain("My quiet weekend");
    await links.first().press("Enter");
    await shows(stranger, "My quiet weekend");
    await button(stranger, "Edit").click();
    await stranger.locator(".rows li button").last().click();
    await expect(stranger.getByText("Saved in your account", { exact: true })).toBeVisible();
    await expect(stranger).toHaveURL(/\/lists\?edit$/);
    await stranger.goBack();
    await shows(stranger, "My quiet weekend");
    await expect(button(stranger, "Edit")).toBeVisible();
    await stranger.goBack();
    await shows(stranger, /Ashfall Keep/);
    await expect(links).toHaveCount(0);
    await expect(stranger.locator(".page-signs .to-list")).toHaveAccessibleName("Add to a list");
  },
);
