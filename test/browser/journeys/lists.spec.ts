import { chooseDesign } from "../support/lists.ts";
import { make } from "../../../core/lists.ts";
import { anyMailbox, holdBack, signIn, expect, journey, open, still, test } from "../support/test.ts";

journey("changing design preserves order and tiers", ["lists"], async ({ page }) => {
  await open(page, "/lists");
  await page.getByLabel("List title").fill("Weekends");
  const search = page.locator(".lp input[type=search]");
  await search.fill("keep");
  await page.locator(".hits button").first().click();
  await expect(page.locator(".rows input")).toHaveCount(0);
  await page.locator(".rows select").first().selectOption("0");
  for (const [index, name] of ["rankboard", "tiles", "premiere", "dial"].entries()) {
    await chooseDesign(page,index);
    await expect(page.locator("." + name)).toBeVisible();
  }
  await page.locator(".rows button").last().click();
  await page.locator(".lp .undo").click();
  await page.reload();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Plain list" }).click();
  await expect(page.locator(".lp .plain")).toContainText("S");
});

journey("a title typed the moment a new list opens is that list's, and the first one keeps its own", ["lists"], async ({ page }) => {
  await open(page, "/lists");
  await page.getByLabel("List title").fill("First");
  await page.locator(".list-bar > a").click();
  await page.getByRole("link", { name: "+ New list" }).waitFor();
  await page.evaluate(() => {
    const typing = new MutationObserver(() => {
      const field = document.querySelector<HTMLInputElement>("input[aria-label='List title']");
      if (!field) return;
      typing.disconnect();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Second");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    typing.observe(document.body, { childList: true, subtree: true });
  });
  await page.getByRole("link", { name: "+ New list" }).click();
  await expect(page.getByLabel("List title")).toHaveValue("Second");
  await page.locator(".list-bar > a").click();
  await expect(page.locator(".mine")).toContainText("First");
  await expect(page.locator(".mine")).toContainText("Second");
});

journey("a public address shows only the chosen list and stops immediately", ["lists", "shared-list"], async ({ page, stranger }) => {
  await open(page, "/sign-in");
  await signIn(page, anyMailbox());
  await open(page, "/lists");
  const title = "Sky </title><b>open</b>";
  await page.getByLabel("List title").fill(title);
  await page.locator(".lp input[type=search]").fill("keep");
  await page.locator(".hits button").first().click();
  await page.getByRole("button", { name: "Publish", exact:true }).click();
  await page.getByRole("button", { name: "Share", exact: true }).click();

  const field = page.getByRole("dialog").locator("input");
  await expect(field).toBeVisible();
  const url = await field.inputValue();
  await stranger.goto(url);
  await expect(stranger.locator(".lp h1")).toHaveText(title);
  await expect(stranger.locator("meta[name=robots]")).toHaveAttribute("content", "noindex");
  await stranger.getByRole("button", { name: "Plain list" }).click();
  await expect(stranger.locator(".plain li")).toHaveCount(1);
  await expect(stranger.locator(".plain a")).toHaveAttribute("href", /^\/game\/\d+-/);
  await expect(stranger.locator(".plain em a, .plain b, .lp h1 b")).toHaveCount(0);
  await expect(stranger.getByRole("link", { name: "Make your own" })).toBeVisible();
  await page.getByRole("dialog").getByRole("button",{name:"Close"}).click();
  await page.getByRole("button",{name:"Unpublish"}).click();
  const withdrawn = page.waitForResponse((response) =>
    response.url().endsWith("/account/collections") && response.request().postDataJSON()?.action === "revoke",
  );
  await page.getByRole("dialog").getByRole("button", { name: "Unpublish" }).click();
  expect((await withdrawn).ok()).toBe(true);
  expect((await stranger.request.get(url)).status()).toBe(404);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".tools .publish")).toBeVisible();
});

journey("a cover starts a list with that game", ["charts", "lists"], async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 962 });
  await open(page, "/top-games");
  await page.locator(".podium > li .cover").first().hover();
  await page.getByRole("button", { name: "Add to a list" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator("h2")).not.toBeEmpty();
  const name = await dialog.locator("h2").innerText();
  await dialog.getByLabel("List title").fill("Weekend");
  await dialog.getByRole("button", { name: /New list/ }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page).toHaveURL("/top-games");
  await open(page, "/lists");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.locator(".lp .rows li")).toHaveCount(1);
  await expect(page.locator(".lp .rows li")).toContainText(name);
});

journey("the plus leaves the middle of every cover to the game, and no word lies on it", ["charts", "lists"], async ({ page }) => {
  for (const width of [1440, 1024]) {
    await page.setViewportSize({ width, height: 962 });
    await open(page, "/top-games");
    const covers = page.locator("[data-game]:has(> .corners) > a.tile");
    const sizes = await covers.evaluateAll((all) => all.map((tile) => Math.round(tile.parentElement!.querySelector(".corners")!.clientWidth)));
    for (const size of [...new Set(sizes)].slice(0, 4)) {
      const cover = covers.nth(sizes.indexOf(size)).locator("..").locator("> .corners");
      await cover.scrollIntoViewIfNeeded();
      const { x, y, width: wide, height } = (await cover.boundingBox())!;
      await page.mouse.move(x + wide / 2, y + height / 2, { steps: 3 });
      const add = cover.locator(".list-add");
      await expect(add).toBeVisible();
      await still(page);
      expect(await page.evaluate(([left, top]) => document.elementFromPoint(left!, top!)?.closest(".own-sign")?.className ?? null, [x + wide / 2, y + height / 2]), `${size} wide`).toBeNull();
      const plus = (await add.boundingBox())!;
      for (const at of ["left", "right"]) {
        const sign = (await cover.locator(`.corners-row[data-at=${at}] .own-sign:not([data-shut])`).first().boundingBox())!;
        await page.mouse.move(sign.x + sign.width / 2, sign.y + sign.height / 2, { steps: 3 });
        await still(page);
        for (const part of await cover.locator(".corners-word, .corners-row:not([data-at=right]), .corners-row[data-open]").all()) {
          const box = (await part.boundingBox())!;
          const isApart = box.x >= plus.x + plus.width || box.x + box.width <= plus.x || box.y >= plus.y + plus.height || box.y + box.height <= plus.y;
          expect(isApart, `${size} wide, the ${at} corner: ${await part.getAttribute("class")}`).toBe(true);
        }
      }
      await page.mouse.move(2, 2);
      await expect(add).toHaveCount(0);
    }
  }
});

test.describe("adding from Your games", () => {
  test.use({ said: { loved: [1, 10, 12] } });

  journey("a changed opinion stays in the same place when adding a cover to a list", ["for-you", "lists"], async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 962 });
    await open(page, "/lists");
    await page.getByLabel("List title").fill("Weekend");
    await open(page, "/for-you?show=rated");
    const loved = page.locator(".said-list").filter({ has: page.getByRole("heading", { name: /You loved/ }) });
    const covers = loved.locator(".tile");
    const first = covers.first();
    await first.focus();
    await page.keyboard.press("2");
    await expect(loved.locator('[data-say="fine"][aria-pressed=true], .said-sign[data-say="fine"]')).toHaveCount(1);
    await still(page);
    await first.evaluate((tile) => tile.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.keyboard.press("Tab");
    const add = loved.getByRole("button", { name: "Add to a list" });
    await expect(add).toBeFocused();
    const order = await covers.evaluateAll((items) => items.map((item) => item.getAttribute("href")));
    const bounds = await first.boundingBox();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: /Weekend/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(first).toBeFocused();
    await still(page);
    expect(await covers.evaluateAll((items) => items.map((item) => item.getAttribute("href")))).toEqual(order);
    expect(await first.boundingBox()).toEqual(bounds);
    await page.mouse.move(10, 10);
    await first.hover({ position: { x: 25, y: 25 } });
    await add.click();
    await expect(dialog.getByRole("button", { name: /Weekend · 1/ })).toBeDisabled();
    await page.keyboard.press("Escape");
    await loved.getByRole("combobox").selectOption({ label: "Name" });
    await expect(covers).toHaveCount(2);
  });
});

journey("an offline tier and a rename on another device both survive", ["lists", "sign-in"], async ({ page, stranger }) => {
  const email = anyMailbox();
  await open(page, "/sign-in");
  await signIn(page, email);
  await open(page, "/lists");
  await page.getByLabel("List title").fill("Weekend");
  await page.locator(".lp input[type=search]").fill("keep");
  await page.locator(".hits button").first().click();
  await expect(page.getByText("Saved in your account", { exact: true })).toBeVisible();

  await open(stranger, "/sign-in");
  await signIn(stranger, email);
  await open(stranger, "/lists");
  await expect(stranger.locator(".lp h1")).toHaveAccessibleName("Weekend");
  const release = await holdBack(page, /account\/collections/);
  const local = page.locator(".rows select").first();
  await local.selectOption("2");
  await expect(page.getByText("Waiting to sync")).toBeVisible();
  await stranger.getByLabel("List title").fill("Sunday");
  await expect(stranger.getByText("Saved in your account", { exact: true })).toBeVisible();
  await release();
  await expect(page.locator(".lp h1")).toHaveAccessibleName("Sunday");
  await expect(page.getByText("Saved in your account", { exact: true })).toBeVisible();
  await expect(local).toHaveValue("2");

  const tab = await page.context().newPage();
  await open(tab, "/lists");
  await expect(tab.locator(".lp h1")).toHaveAccessibleName("Sunday");
  await page.getByLabel("List title").fill("Next weekend");
  await expect(tab.locator(".lp h1")).toHaveAccessibleName("Next weekend");
  await tab.close();
});

journey("an oversized list stays editable while another saves and sign out explains why", ["lists", "account"], async ({ page, trouble }) => {
  await open(page, "/sign-in");
  await signIn(page, anyMailbox());
  await open(page, "/lists");
  trouble.expect(/413/);
  await page.route("**/account/collections", async (route) => {
    const data = route.request().postDataJSON();
    if (data.edit?.book?.title === "Oversized") return route.fulfill({ status: 413 });
    return route.continue();
  });
  const title = page.getByLabel("List title");
  await title.fill("Oversized");
  await expect(page.getByRole("alert")).toContainText("1 MB");
  await page.locator(".list-bar > a").click();
  await page.getByRole("link", { name: "+ New list" }).click();
  await title.fill("Weekend");
  await expect(page.getByText("Saved in your account", { exact: true })).toBeVisible();
  await open(page, "/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("1 MB");
  await expect(page.getByRole("alert")).toContainText("Oversized");
  await open(page, "/lists");
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(title).toHaveValue("Oversized");
  await title.fill("Shorter");
  await expect(page.getByText("Saved in your account", { exact: true })).toBeVisible();
  await open(page, "/account");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL("/");
});

journey("a lost first save reply cannot wipe edits on the phone", ["lists", "sign-in"], async ({ page, stranger, trouble }) => {
  const email = anyMailbox();
  await open(page, "/sign-in");
  await signIn(page, email);
  await open(page, "/lists");
  trouble.expect(/503/);
  let committed = false;
  await page.route("**/account/collections", async (route) => {
    if (!route.request().postDataJSON().edit) return route.continue();
    if (!committed) {
      const result = await route.fetch();
      expect(result.ok()).toBe(true);
      committed = true;
    }
    await route.fulfill({ status: 503 });
  });
  await page.getByLabel("List title").fill("Saturday");
  await expect.poll(() => committed).toBe(true);
  await open(stranger, "/sign-in");
  await signIn(stranger, email);
  await open(stranger, "/lists");
  await expect(stranger.locator(".lp h1")).toHaveAccessibleName("Saturday");
  await stranger.getByLabel("List title").fill("Weekend");
  await stranger.locator(".lp input[type=search]").fill("keep");
  await stranger.locator(".hits button").first().click();
  await stranger.locator(".rows select").first().selectOption("2");
  await expect(stranger.getByText("Saved in your account", { exact: true })).toBeVisible();

  await page.unroute("**/account/collections");
  await page.reload();
  await expect(page.locator(".lp h1")).toHaveAccessibleName("Weekend");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Plain list" }).click();
  await expect(page.locator(".plain")).toContainText("B");
});

journey("tiers, rank changes, previewing a drag and returning from a picture", ["lists"], async ({ page }) => {
  await open(page, "/lists");
  const search = page.locator(".lp input[type=search]");
  for (const name of ["keep", "skerry"]) {
    await search.fill(name);
    await page.locator(".hits button").first().click();
  }
  await search.clear();
  const view = page.locator(".design-picker summary");
  await expect(page.locator(".design-picker button")).toHaveText(["Tier board", "Top list", "Cover grid", "Horizon"]);
  const rows = page.locator(".rows li");
  const original = await rows.first().locator("strong").innerText();
  await rows.first().locator("select").selectOption("0");
  await expect(view).toHaveText("Tier board");
  await page.getByRole("button", { name: "Add tier above" }).click();
  await expect(page.getByLabel("Tier 1", {exact:true})).toHaveValue("S+");
  await expect(rows.first().locator("select")).toHaveValue("1");
  await page.getByLabel("Tier 2", {exact:true}).click();
  await page.getByRole("button", { name: "Remove Tier S", exact: true }).click();
  await expect(rows.first().locator("select")).toHaveValue("-1");
  await page.locator(".lp .undo").click();
  await expect(rows.first().locator("select")).toHaveValue("1");
  const add = page.getByRole("button", { name: "Add tier below" });
  await add.click();
  const names = page.locator('.groups input[maxlength="24"]');
  await expect(names.last()).toHaveValue("F−");
  await page.locator(".groups .grip").nth(1).press("ArrowUp");
  await expect(names.first()).toHaveValue("S");
  await expect(rows.first().locator("select")).toHaveValue("0");
  await add.click();
  await add.click();
  await expect(add).toHaveCount(0);
  await expect(names).toHaveCount(10);
  await expect(rows.getByRole("spinbutton")).toHaveCount(0);
  await chooseDesign(page,2);
  const strip = page.locator(".ranks button");
  await expect(strip.locator("img,.blank")).toHaveCount(2);
  await expect(strip.locator("span:last-child")).toHaveText(["#2", "#1"]);
  await still(page);
  await strip.last().hover();
  const target = (await strip.first().boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(target.x + target.width / 2, target.y + 20, { steps: 5 });
  await expect(page.locator(".stage > b")).toHaveText("2");
  await expect(page.locator(".stage .lp-caption")).toContainText(original);
  await expect(rows.first().locator("strong")).toHaveText(original);
  await page.mouse.up();
  await expect(rows.last().locator("strong")).toHaveText(original);
  await page.locator(".stage .primary").click();
  await expect(page.locator(".stage > b")).toHaveText("1");
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Picture", exact: true }).click();
  await expect(view).toBeHidden();
  await expect(page.locator(".print footer")).toHaveText("goodplay.gg");
  await page.locator(".tools").getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await chooseDesign(page,1);
  const grip = rows.last().locator(".grip");
  await grip.scrollIntoViewIfNeeded();
  await grip.hover();
  await page.mouse.down();
  const first = (await rows.first().boundingBox())!;
  await page.mouse.move(first.x + 10, first.y + 24, { steps: 5 });
  await expect(rows.first().locator("strong")).toHaveText(original);
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(rows.last().locator("strong")).toHaveText(original);
  // Hovering a moving grip makes Playwright scroll it into view mid-animation.
  await still(page);
  await grip.hover();
  const destination = (await rows.first().boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(destination.x + 10, destination.y + 28, { steps: 5 });
  await page.mouse.up();
  await expect(rows.first().locator("strong")).toHaveText(original);
  await rows.first().locator(".grip").press("ArrowDown");
  await expect(rows.last().locator("strong")).toHaveText(original);
});

journey("an active link prevents another addition and holds Undo until there is room", ["lists", "sign-in"], async ({ page }) => {
  await open(page, "/sign-in");
  await signIn(page, anyMailbox());

  const book = make(
    "Full",
    Array.from({ length: 1000 }, (_, i) => 100000 + i),
  );
  const other = { ...make("Private", []), items: [...book.items, { id: 200000, tier: -1, note: "" }] };
  let revision = 1;
  let largest = 0;
  await page.route("**/account/collections", async (route) => {
    const { edit, known } = route.request().postDataJSON();
    if (edit) {
      largest = Math.max(largest, edit.book.items.length);
      book.items = edit.book.items;
      revision++;
    }
    const rows = [book, other]
      .map((b) => ({
        book: b,
        revision: b === book ? revision : 1,
        link: b === book ? "a".repeat(48) : null,
        key: b.key,
        blocked: false,
        changed: Date.now(),
      }))
      .filter((r) => r.revision !== known[r.key]);
    await route.fulfill({ json: { rows, accepted: true, gone: {}, now: Date.now() } });
  });
  await open(page, "/lists");
  const warning = "Unpublish before adding more";
  await expect(page.locator(".studio > output")).toContainText(warning);
  await page.getByRole("button", { name: "Share" }).click();
  await expect(page.getByRole("dialog")).toContainText(warning);
  await page.getByRole("button", { name: "Close", exact: true }).click();
  if (!(await page.locator(".lp aside").isVisible())) await page.getByRole("button", { name: "Edit", exact: true }).click();
  const search = page.locator(".lp input[type=search]");
  await search.fill("keep");
  await expect(page.locator(".hits button").first()).toBeDisabled();
  await search.press("Enter");
  await search.clear();
  await page.locator(".rows li").first().locator("button").last().click();
  await search.fill("keep");
  await page.locator(".hits button").first().click();
  await page.locator(".lp .undo").click();
  await expect(page.locator(".lp .undo")).toBeVisible();
  await expect(page.locator(".lp .status strong")).toHaveText("1000 games");
  await expect(page.locator(".lp .status small")).toHaveText("Saved in your account");
  expect(largest).toBe(1000);
  await page.locator(".tools a").first().click();
  await page.locator(".mine article").filter({hasText:"Private"}).getByRole("link",{name:"Edit"}).click();
  await expect(page.locator(".studio > output")).toHaveCount(0);
  await page.locator(".tools .publish").click();
  await expect(page.getByRole("dialog")).toContainText("Lists of up to 1,000 games can be shared.");
});

journey("an accepted update with a lost reply preserves the phone's later title and design", ["lists", "sign-in"], async ({ page, stranger, trouble }) => {
  const email = anyMailbox();
  await open(page, "/sign-in");
  await signIn(page, email);
  await open(page, "/lists");
  const title = page.getByLabel("List title");
  await title.fill("First");
  const saved = page.getByText("Saved in your account", { exact: true });
  await expect(saved).toBeVisible();

  trouble.expect(/503/);
  let committed = false;
  await page.route("**/account/collections", async (route) => {
    const edit = route.request().postDataJSON().edit;
    if (!edit || !edit.book.items.length) return route.continue();
    if (!committed) {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      committed = true;
    }
    await route.fulfill({ status: 503 });
  });
  await title.fill("Laptop");
  await page.locator(".lp input[type=search]").fill("keep");
  await page.locator(".hits button").first().click();
  await expect.poll(() => committed).toBe(true);
  await open(stranger, "/sign-in");
  await signIn(stranger, email);
  await open(stranger, "/lists");
  await expect(stranger.locator(".lp h1")).toHaveAccessibleName("Laptop");
  if (await stranger.getByRole("button", { name: "Edit", exact: true }).isVisible()) {
    await stranger.getByRole("button", { name: "Edit", exact: true }).click();
  }
  await expect(stranger).toHaveURL(/\/lists\?edit$/);
  await stranger.getByLabel("List title").fill("Phone");
  await chooseDesign(stranger, 3);
  await expect(stranger.getByText("Saved in your account", { exact: true })).toBeVisible();

  await page.unroute("**/account/collections");
  await page.locator(".rows select").first().selectOption("1");
  await expect(saved).toBeVisible();
  await expect(title).toHaveValue("Phone");
  await stranger.reload();
  await stranger.getByRole("button", { name: "Done" }).click();
  await stranger.getByRole("button", { name: "Plain list" }).click();
  await expect(stranger.locator(".plain")).toContainText("A");
  await expect(stranger.locator(".lp h1")).toHaveAccessibleName("Phone");
});

journey("a visitor finds lists from the header and footer and starts with a design", ["lists", "about"], async ({ page }) => {
  await open(page, "/about");
  const door = page.locator(".door");
  const mine = page.locator(".site-header").getByRole("link", { name: "My lists" });
  await door.press("Enter");
  await expect(mine).toBeVisible();
  await expect(page.locator(".site-header").getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/sign-in?to=%2Fabout");
  await mine.press("Escape");
  await expect(door).toBeFocused();
  await expect(mine).toBeHidden();
  await door.click();
  await mine.click();
  await expect(mine).toBeHidden();
  await expect(page.locator(".site-footer").getByRole("link", { name: "My lists" })).toHaveAttribute("href", "/lists");
  for (const name of ["Tier board", "Top list", "Cover grid", "Horizon"]) {
    await expect(page.locator(".formats").getByRole("button", { name })).toBeVisible();
  }
  await page.getByRole("button", { name: "Top list", exact: true }).click();
  const search = page.locator(".lp input[type=search]");
  await expect(search).toBeFocused();
  await expect(page.locator(".starting aside"), "Nothing cuts off the ring around the field").toHaveCSS("overflow", "visible");
  await search.fill("keep");
  await page.locator(".hits button").first().click();
  await expect(page.locator(".premiere")).toBeVisible();
  await expect(page.locator(".design-picker summary")).toHaveText("Top list");
});

journey("the game page opens the cover picker and returns focus", ["game", "lists"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  const add = page.locator(".page-signs").getByRole("button", { name: "Add to a list" });
  await add.press("Enter");
  const dialog = page.getByRole("dialog", { name: /Ashfall Keep/i });
  await dialog.getByLabel("List title").fill("Weekend");
  await dialog.getByRole("button", { name: "New list" }).click();
  await expect(add).toBeFocused();
  await page.locator(".site-footer").getByRole("link", { name: "My lists" }).click();
  await page.locator(".mine article").getByRole("link", {name:/Weekend/}).click();
  await expect(page.locator(".lp h1")).toHaveAccessibleName("Weekend");
  await expect(page.locator(".tiles img, .tiles .blank")).toHaveCount(1);
});

test.describe("opening lists on a phone", () => {
  test.use({ phone: true });
  journey("the person menu works before and after signing in without rating a game", ["about", "sign-in", "lists"], async ({ page }) => {
    await open(page, "/about");
    const header = page.locator(".site-header");
    const lists = header.getByRole("link", { name: "My lists" });
    await header.locator(".door").tap();
    await expect(lists).toBeVisible();
    await header.getByRole("link", { name: "Sign in" }).tap();
    await signIn(page, anyMailbox());
    await expect(page).toHaveURL(/\/about$/);
    await header.locator(".door").tap();
    await expect(header.getByRole("link", { name: "Your account" })).toHaveAttribute("href", "/account");
    await lists.tap();
    await expect(page.locator(".formats button")).toHaveCount(4);
  });
});

journey("a title stays when the game's name arrives during the key press", ["lists"], async ({ page }) => {
  // It comes between the browser's change of the field and the page's own look at it.
  await page.addInitScript(() => {
    const ask = window.fetch;
    let arrives = () => {};
    window.fetch = async (...asked) => {
      const answer = await ask(...asked);
      if (!String(asked[0]).includes("/taste/cards")) return answer;
      const text = await answer.text();
      await new Promise<void>((done) => {
        arrives = done;
        document.documentElement.dataset.held = "";
      });
      return Object.assign(new Response(text, answer), { json: async () => JSON.parse(text) });
    };
    addEventListener("input", ({ target }) => target instanceof Element && target.matches(".title") && arrives(), true);
  });
  await open(page, "/lists");
  await page.locator(".lp input[type=search]").fill("keep");
  await page.locator(".hits button").first().click();
  await expect(page.locator("html[data-held]")).toBeAttached();
  const note = page.getByLabel("List title");
  await note.fill("On the phone");
  await expect(page.locator(".rows strong")).toContainText("Ashfall");
  await expect(note).toHaveValue("On the phone");
});
