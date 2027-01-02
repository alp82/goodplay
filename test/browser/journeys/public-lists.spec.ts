import { chooseDesign } from "../support/lists.ts";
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
    await expect(page.getByText("Draft", { exact: true })).toBeVisible();
    const names = async () => (await (await stranger.request.get("/public-lists?game=1")).json()).lists.map((l: { title: string }) => l.title);
    expect(await names()).not.toContain(title);
    await page.locator(".rows select").first().selectOption("0");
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
    await expect(stranger.locator(".plain")).toContainText("S");
    await stranger.getByRole("button", { name: "‹ Back" }).click();
    await expect(link).toBeVisible();
    await still(stranger);
    const top = await stranger.evaluate(() => Number(sessionStorage.getItem("at-press")));
    await expect.poll(() => stranger.evaluate(() => scrollY)).toBeCloseTo(top, 0);
    await page.getByRole("button", { name: "Unpublish" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Unpublish" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(".tools .publish")).toBeVisible();
    await saved(page);
    await expect.poll(names).not.toContain(title);
    expect((await stranger.request.get(url)).status()).toBe(404);
  },
);

async function publish(page: Page) {
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const dialog = page.getByRole("dialog");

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
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await page.locator(".list-bar > a").click();
  await page.getByRole("link", { name: /Browse public lists/ }).click();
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
  await page.locator(".list-bar > a").click();
  await page.getByRole("link", { name: "+ New list" }).click();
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
  await expect(page.locator(".tools .publish")).toBeVisible();
  await old.getByRole("button", { name: "Publish", exact: true }).first().click();
  await expect(old.getByRole("button", { name: "Publish", exact: true })).toHaveCount(1);
  await old.getByRole("button", { name: /Publish all/ }).click();
  await expect(old).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await expect(old).toHaveCount(0);
});

journey(
  "the editor search holds still and a shelf publication follows live edits",
  ["lists", "sign-in", "shared-list"],
  async ({ page, stranger }) => {
    await open(page, "/sign-in");
    await signIn(page, anyMailbox());
    await open(page, "/lists");
    const title = "Together " + Date.now();
    await create(page, title);
    await saved(page);
    const search = page.locator(".finder input");
    const rows = page.locator(".rows");
    const y = () => rows.evaluate((el) => Math.round(el.getBoundingClientRect().top));
    const top = await y();
    await search.fill("keep");
    await expect(page.locator(".hits button").first()).toBeVisible();
    expect(await y()).toBe(top);
    await search.press("Escape");
    await expect(page.locator(".find-panel")).toBeHidden();
    await search.fill("skerry");
    await expect(page.locator(".hits button").first()).toBeEnabled();
    await search.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(rows.locator("li")).toHaveCount(2);
    await saved(page);
    await page.locator(".tools a").first().click();
    const card = page.locator(".mine article").filter({ hasText: title });
    await card.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(card.getByRole("button", { name: "Unpublish" })).toBeVisible();
    await card.getByRole("link", { name: "Edit" }).click();
    const updated = title + " updated";
    await page.getByLabel("List title").fill(updated);
    await saved(page);
    await page.getByRole("button", { name: "Share", exact: true }).click();
    const address = page.getByRole("dialog").locator("input");
    await expect(address).toBeVisible();
    const url = await address.inputValue();
    await stranger.goto(url);
    await expect(stranger.locator(".print h1")).toHaveText(updated);
    await page.keyboard.press("Escape");
    await page.locator(".tools a").first().click();
    await card.getByRole("button", { name: "Unpublish" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Unpublish" }).click();
    await expect(card.locator(".publish")).toBeVisible();
    expect((await stranger.request.get(url)).status()).toBe(404);
  },
);

journey("editor history and incomplete boards keep a guest out of sign-in until ready", ["lists"], async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 752 });
  await open(page, "/lists");
  await expect(page).toHaveURL(/\/lists\?edit$/);
  await expect(page.locator(".discover")).toHaveCount(0);
  const submit = page.locator(".tools .publish");
  await submit.click();
  await expect(page.getByLabel("List title")).toBeFocused();
  await page.getByLabel("List title").pressSequentially("Rank these");
  await expect(page.getByLabel("List title")).toHaveValue("Rank these");
  await submit.click();
  await expect(page.locator(".finder input")).toBeFocused();
  await create(page, "Rank these");
  await chooseDesign(page, 0);
  await submit.click();
  await expect(page.getByRole("alert")).toContainText("Choose a tier for every game");
  await expect(page.locator('.lane[data-drop="-1"] .letter')).toBeFocused();
  await expect(page.getByRole("tooltip")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.locator(".rows select").first().selectOption("1");
  await expect(page.locator(".unfinished")).toHaveCount(0);
  await submit.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page).toHaveURL(/\/lists$/);
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(/\/lists\?edit$/);
  await page.reload();
  await expect(page.getByLabel("List title")).toHaveValue("Rank these");
  await page.goBack();
  await expect(page).toHaveURL(/\/lists$/);
  await expect(page.getByLabel("List title")).toHaveCount(0);
  await page.goForward();
  await expect(page.getByLabel("List title")).toHaveValue("Rank these");
});

journey("Options stays under its button and only acts on the open list", ["lists"], async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 752 });
  await open(page, "/lists");
  await create(page, "First");
  await page.locator(".list-bar > a").click();
  const add = page.getByRole("link", { name: "+ New list" });
  await expect(add).toBeInViewport();
  await add.click();
  await create(page, "Second");
  const trigger = page.locator(".manage summary");
  const menu = page.locator(".manage .list-actions");
  await expect(trigger).toHaveText("Options");
  await trigger.press("Enter");
  await expect(menu.getByRole("button")).toHaveText(["Export this list", "Delete list"]);
  await expect(page.getByRole("button", { name: /Plain list|Picture|New list|Export all/ })).toHaveCount(0);
  const target = (await trigger.boundingBox())!,
    box = (await menu.boundingBox())!;
  expect(box.y - target.y - target.height).toBeGreaterThanOrEqual(0);
  expect(box.y - target.y - target.height).toBeLessThan(14);
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Tab");
  await expect(menu.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByLabel("List title").click({ position: { x: 12, y: 12 } });
  await expect(menu).toBeHidden();
  async function titles(name: string) {
    const waiting = page.waitForEvent("download");
    await page.getByRole("button", { name }).click();
    const file = await waiting;
    const { readFile } = await import("node:fs/promises");
    return JSON.parse(await readFile(await file.path(), "utf8")).map((book: { title: string }) => book.title);
  }
  await trigger.click();
  expect(await titles("Export this list")).toEqual(["Second"]);
  await expect(menu).toBeHidden();
  await page.getByRole("button", { name: "Done" }).click();
  await expect(trigger).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Picture" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Plain list" })).toBeVisible();
  await page.locator(".list-bar > a").click();
  expect((await titles("Export all lists")).sort()).toEqual(["First", "Second"]);
});

journey("an earlier save cannot interrupt typing a list title", ["lists"], async ({ page }) => {
  await open(page, "/lists");
  const title = page.getByLabel("List title");
  await title.fill("Rank");
  // While the next press is waiting, another tab tells us to reread the earlier title.
  await page.evaluate(
    () =>
      new Promise<void>((ready) => {
        void navigator.locks.request(
          "goodplay.taste",
          () =>
            new Promise<void>((release) => {
              window.addEventListener("release-title", () => release(), { once: true });
              ready();
            }),
        );
      }),
  );
  await title.press("End");
  await title.press("s");
  const during = await title.evaluate(async (input: HTMLInputElement) => {
    window.dispatchEvent(new StorageEvent("storage", { key: "goodplay.collections" + document.documentElement.dataset.catalog }));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const value = input.value;
    window.dispatchEvent(new Event("release-title"));
    return value;
  });
  expect(during).toBe("Ranks");
  await title.pressSequentially(" today");
  await page.evaluate(() => navigator.locks.request("goodplay.taste", () => true));
  await page.reload();
  await expect(title).toHaveValue("Ranks today");
});

journey("the heading, design menu and tier squares edit the list in place", ["lists"], async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page, "/lists");
  const title = page.locator("h1").getByRole("textbox", { name: "List title" });
  await expect(title).toHaveAttribute("placeholder", "Give your list a title");
  await create(page, "Night shift");
  await expect(page.getByLabel("List title", { exact: true })).toHaveCount(1);
  await expect(page.locator(".lp h1")).toHaveCount(1);
  await title.fill("After midnight");
  const menu = page.locator(".design-picker");
  const design = menu.locator("summary");
  await design.press("ArrowDown");
  await expect(menu.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(design).toBeFocused();
  await expect(design).toHaveText("Tier board");
  await expect(menu.locator(".list-actions")).toBeHidden();
  const first = page.locator(".groups .editable > input").first();
  await first.click();
  await expect(first).toBeFocused();
  await first.fill("Best ever");
  await first.press("Enter");
  await page.locator(".rows select").selectOption("0");
  await expect(page.locator(".rows option:checked")).toHaveText("Best ever");
  const handles = page.locator(".groups .grip");
  await handles.first().evaluate((el) => el.scrollIntoView({ block: "center", behavior: "instant" }));
  await still(page);
  const a = (await handles.first().boundingBox())!;
  const b = (await handles.nth(1).boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 });
  await expect(first).toHaveValue("A");
  await page.mouse.up();
  await expect(page.locator(".rows select")).toHaveValue("1");
  await handles.nth(1).press("ArrowUp");
  await expect(first).toHaveValue("Best ever");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".print h1")).toHaveText("After midnight");
  await expect(page.locator(".letter").first()).toHaveText("Best ever");
  await expect(page.locator(".add-tier, .tier-tools, .groups .grip")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".letter").first()).toHaveText("Best ever");
});

journey("emptying a public list's title for a while keeps its link and its old title", ["lists", "sign-in", "shared-list"], async ({ page, stranger }) => {
  await open(page, "/sign-in?to=%2Flists");
  await signIn(page, anyMailbox());
  const name = "Kept " + Date.now();
  await create(page, name);
  await saved(page);
  await publish(page);
  await page.getByRole("button", { name: "Share", exact: true }).click();
  const url = await page.getByRole("dialog").locator("input").inputValue();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
  const title = page.getByLabel("List title");
  await title.fill("");
  await expect(title).toHaveValue("");
  // Another change is saved while the title is empty.
  await page.locator(".rows select").first().selectOption("0");
  await saved(page);
  await stranger.goto(url);
  await shows(stranger, name);
  await title.blur();
  await expect(title).toHaveValue(name);
  await title.fill("");
  await title.pressSequentially("New name");
  await saved(page);
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  await stranger.goto(url);
  await shows(stranger, "New name");
});
