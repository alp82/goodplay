import { anyMailbox, signIn, expect, journey, open, still, shows, type Page } from "../support/test.ts";

async function create(page: Page, title: string) {
  await page.getByLabel("List title").fill(title);
  await page.locator(".lp input[type=search]").fill("ashfall");
  await page.locator(".hits button").filter({ hasText: "Ashfall Keep ·" }).first().click();
  await expect(page.locator(".rows li")).toHaveCount(1);
}
const saved = (page: Page) => expect(page.getByText("Saved in your account", { exact: true })).toBeVisible();

journey(
  "privacy survives sign-in and only an explicit public list is on the game's page",
  ["lists", "game", "shared-list", "sign-in"],
  async ({ page, stranger }) => {
    await page.setViewportSize({ width: 320, height: 752 });
    const title = "Fireside " + Date.now();
    await open(page, "/lists");
    await expect(page.getByRole("switch", { name: "Only for me" })).toHaveCount(0);
    await create(page, title);
    await open(page, "/sign-in?to=%2Flists");
    await signIn(page, anyMailbox());
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await saved(page);
    await expect(page.getByText("Draft until you publish.")).toBeVisible();
    const names = async () => (await (await stranger.request.get("/public-lists?game=1")).json()).lists.map((l: { title: string }) => l.title);
    expect(await names()).not.toContain(title);
    await page.locator(".rows input[placeholder]").fill("Available to all");
    await saved(page);
    await publish(page);
    await expect.poll(names).toContain(title);
    await open(stranger, "/game/1-ashfall-keep");
    const section = stranger.locator(".public-books");
    await stranger.locator(".game-about").scrollIntoViewIfNeeded();
    await expect(section).toBeVisible();
    await section.locator(".public-book").first().waitFor();
    const card = section.locator(".public-book").filter({ hasText: title });
    if (!(await card.count())) await section.getByText(/See all/).click();
    const link = stranger.locator(".public-book").filter({ hasText: title });
    await link.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
    await still(stranger);
    await link.evaluate((element) => element.addEventListener("click", () => sessionStorage.setItem("at-press", String(scrollY)), { once: true }));
    await link.click();
    await shows(stranger, title);
    const url = stranger.url();
    await stranger.getByRole("button", { name: "Plain list" }).click();
    await expect(stranger.locator(".plain")).toContainText("Available to all");
    await stranger.getByRole("button", { name: "‹ Back" }).click();
    await expect(link).toBeVisible();
    await still(stranger);
    const top = await stranger.evaluate(() => Number(sessionStorage.getItem("at-press")));
    await expect.poll(() => stranger.evaluate(() => scrollY)).toBeCloseTo(top, 0);
    await page.getByRole("button", { name: "Link active" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Move to drafts" }).click();
    await expect(page.getByRole("dialog").locator("input")).toHaveCount(0);
    await saved(page);
    await expect.poll(names).not.toContain(title);
    expect((await stranger.request.get(url)).status()).toBe(404);
  },
);

async function publish(page: Page) {
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(dialog.locator("input")).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
}

journey("a guest draft requires publication after ordinary sign-in, and shows its owner mark", ["lists", "sign-in"], async ({ page }) => {
  const title = "Launch " + Date.now();
  await open(page, "/lists");
  await create(page, title);
  await open(page, "/sign-in?to=%2Flists");
  await signIn(page, anyMailbox());
  await publish(page);
  await expect(page.getByRole("button", { name: "Link active" })).toBeVisible();
  await page.getByRole("link", { name: "Browse public lists" }).click();
  const card = page.locator(".public-book").filter({ hasText: title });
  await page.locator(".public-book").first().waitFor();
  while (!(await card.count()) && (await page.getByRole("link", { name: "Next", exact: true }).isVisible())) {
    const first = await page.locator(".public-book").first().getAttribute("href");
    await page.getByRole("link", { name: "Next", exact: true }).click();
    await expect(page.locator(".public-book").first()).not.toHaveAttribute("href", first!);
    await page.locator(".public-book").first().waitFor();
  }
  await expect(card).toContainText("Yours");
});

journey("an earlier library waits for a decision, supports one or all, and remembers it", ["lists", "sign-in"], async ({ page }) => {
  await open(page, "/lists");
  await create(page, "Before");
  await page.getByRole("button", { name: "+ New list" }).click();
  await create(page, "Earlier still");
  await expect
    .poll(() =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith("goodplay.collections"));
        return key ? JSON.parse(localStorage.getItem(key)!).rows.filter((row: { book: { items: unknown[] } }) => row.book.items.length).length : 0;
      }),
    )
    .toBe(2);
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("goodplay.collections"))!;
    const shelf = JSON.parse(localStorage.getItem(key)!);
    for (const row of shelf.rows) delete row.book.audience;
    localStorage.setItem(key, JSON.stringify(shelf));
  });
  await open(page, "/sign-in?to=%2Flists");
  await signIn(page, anyMailbox());
  const old = page.locator(".prior");
  await expect(old.getByRole("button", { name: "Publish", exact: true })).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Share", exact: true })).toBeVisible();
  await old.getByRole("button", { name: "Publish", exact: true }).first().click();
  await expect(old.getByRole("button", { name: "Publish", exact: true })).toHaveCount(1);
  await old.getByRole("button", { name: /Publish all/ }).click();
  await expect(old).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Link active" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Link active" })).toBeVisible();
  await expect(old).toHaveCount(0);
});
