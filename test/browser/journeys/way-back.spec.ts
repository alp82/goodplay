import { allWords, comeNearer, farDown, planetIsThere, waits } from "../support/planets.ts";
import { covers, expect, holdBack, journey, type Locator, open, type Page, shows, still, test } from "../support/test.ts";

// A game's page leads back to where somebody opened it: by its cover, by the arrow above that, by the round one further down, and with Escape.

// Who leaves a planet gives the graphics card back at once, and Firefox tells. The others are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const here = (page: Page) => page.locator(".page:not([data-lies])");
const arrow = (page: Page) => here(page).locator(".way-back");
const round = (page: Page) => here(page).locator(".way-round");
const row = (page: Page) => here(page).locator(".row-lit img");
/** How much of the first cover beside it is seen. */
const light = (page: Page) => row(page).first().evaluate((one) => Number(getComputedStyle(one).opacity));

/** Opens the page of a game from a wall, and says which it was. */
async function openFrom(page: Page, cover: Locator): Promise<string> {
  const id = (await cover.getAttribute("data-game"))!;
  await cover.locator("a").first().click();
  await expect(page).toHaveURL(/\/game\//);
  await expect(arrow(page)).toBeVisible();
  await still(page);
  return id;
}

for (const { path, name, through } of [
  { path: "/top-games", name: "Top games", through: "charts" },
  { path: "/games?genre=puzzle", name: "Puzzle", through: "games" },
]) {
  journey(`from "${name}" a game's page says so, and its cover leads back to the very same spot`, [through, "game"], async ({ page }) => {
    await open(page, path);
    const cover = here(page).locator("[data-game]:has(a[href^='/game/'])").nth(3);
    await cover.scrollIntoViewIfNeeded();
    const wall = await cover.elementHandle();
    const before = await farDown(page);
    const id = await openFrom(page, cover);
    await expect(arrow(page)).toHaveAccessibleName(`Back to ${name}`);
    await arrow(page).click();
    await expect(page).toHaveURL(path);
    await still(page);
    expect(await farDown(page)).toBe(before);
    expect(await wall!.evaluate((one) => one.isConnected), "It is the page that waited there").toBe(true);
    await expect(here(page).locator("[data-opened]")).toHaveCount(1);
    expect(await wall!.getAttribute("data-game")).toBe(id);
    await expect(page.locator(".page")).toHaveCount(1);
    await expect(page.locator(".flying")).toHaveCount(0);
  });
}

journey("the name stays the same after a reload, and still leads back there", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").nth(2));
  await page.reload();
  await still(page);
  await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
  await arrow(page).click();
  await expect(page).toHaveURL("/top-games");
  await still(page);
  await page.goForward();
  await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
});

journey("in a new tab a game shows its place among all others, and doesn't say that somebody came from anywhere", ["game", "games"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  await expect(arrow(page)).toHaveAccessibleName("To All games");
  await arrow(page).click();
  await expect(page).toHaveURL("/games");
  await shows(page, "All games");
});

journey("a similar game leads back to the game before it, and that one to where it was found", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").first());
  const first = (await here(page).locator("h1").textContent())!;
  await openFrom(page, here(page).locator(".wall .brick:not([inert])").nth(1));
  await expect(arrow(page)).toHaveAccessibleName(`Back to ${first}`);
  await arrow(page).click();
  await expect(here(page).locator("h1")).toHaveText(first);
  await still(page);
  expect(await farDown(page), "At the wall with the similar games").toBeGreaterThan(300);
  await expect(round(page)).toBeVisible();
  await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
  await round(page).click();
  await expect(page).toHaveURL("/top-games");
});

journey("whoever has scrolled down goes back with the round arrow, and at the top it isn't there", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").first());
  await expect(round(page)).toBeHidden();
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
  await expect(round(page)).toHaveAccessibleName("Back to Top games");
  await round(page).click();
  await expect(page).toHaveURL("/top-games");
  await still(page);
  await expect(round(page)).toHaveCount(0);
});

journey("at the end of a game's page the round arrow lies on none of the credits", ["game"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  for (const width of [320, 360, 412, 700, 861, 1024, 1280, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    await expect(round(page)).toHaveAttribute("data-on");
    const { x, y } = (await round(page).boundingBox())!;
    for (const link of await page.locator(".end-words a").all()) {
      const box = (await link.boundingBox())!;
      expect(box.x + box.width <= x || box.y + box.height <= y, `${await link.textContent()} at ${width}`).toBe(true);
    }
  }
});

journey("Escape leads back, and closes first what is open", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").first());
  const search = page.getByRole("searchbox", { name: "Find a game" });
  await search.focus();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/game\//);
  await search.blur();
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/top-games");
});

for (const by of ["a press", "Enter"]) {
  journey(`a game found by its name with ${by} leads back to the place where somebody was, and nothing flies out of the header`, ["charts", "game"], async ({ page }) => {
    await open(page, "/top-games");
    await page.evaluate(() => {
      const flown: string[] = [];
      Object.assign(window, { flown });
      new MutationObserver((all) => all.forEach(({ addedNodes }) => addedNodes.forEach((one) => one instanceof Element && one.matches(".flying") && flown.push("one")))).observe(document.body, { childList: true });
    });
    const [search, offers] = [page.getByRole("searchbox", { name: "Find a game" }), page.getByRole("list", { name: "Games with this name" })];
    const find = async () => {
      await search.click();
      await search.pressSequentially("skerry");
      const game = offers.getByRole("link", { name: /Skerry Light 2020/ });
      await expect(game).toBeVisible();
      if (by === "Enter") await page.keyboard.press("Enter");
      else await game.click();
    };
    await find();
    await expect(page).toHaveURL(/skerry-light$/);
    await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
    await still(page);
    // Whoever looks for it once more is there.
    await find();
    await expect(search).toHaveValue("");
    await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
    // In the list Escape closes that, and leads nowhere.
    await search.click();
    await search.pressSequentially("kart");
    await expect(offers).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(offers).toBeHidden();
    await expect(page).toHaveURL(/skerry-light$/);
    await search.blur();
    await arrow(page).click();
    await expect(page).toHaveURL("/top-games");
    await still(page);
    expect(await page.evaluate(() => (window as unknown as { flown: string[] }).flown)).toEqual([]);
  });
}

journey("an Enter right after the last letter keeps the place where somebody was", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  const search = page.getByRole("searchbox", { name: "Find a game" });
  await search.fill("keep");
  await expect(page.getByRole("list", { name: "Games with this name" })).toBeVisible();
  // Both come before the page has had a moment for the letters, as in search.spec.ts.
  await search.evaluate((field: HTMLInputElement) => {
    field.value = "skerry";
    field.dispatchEvent(new InputEvent("input", { bubbles: true }));
    field.form!.requestSubmit();
  });
  await expect(page).toHaveURL(/skerry-light$/);
  await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
  await still(page);
  await arrow(page).click();
  await expect(page).toHaveURL("/top-games");
});

const LIST = /\/assets\/games-named[^/]*\.js/;
journey("an Enter before the list is there keeps the place where somebody was", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  const letGo = await holdBack(page, LIST);
  const search = page.getByRole("searchbox", { name: "Find a game" });
  await search.fill("skerry");
  await search.press("Enter");
  await expect(page).toHaveURL("/top-games");
  await letGo();
  await expect(page).toHaveURL(/skerry-light$/);
  await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
  await still(page);
  await arrow(page).click();
  await expect(page).toHaveURL("/top-games");
});

journey("an Enter whose list doesn't come leads to all games with that name, and a game from there says so", ["charts", "games", "game"], async ({ page, trouble }) => {
  trouble.expect(/games-named/, /Failed to load resource|dynamically imported module|Importing a module script failed/);
  await open(page, "/top-games");
  await page.route(LIST, (route) => route.abort("connectionreset"));
  const search = page.getByRole("searchbox", { name: "Find a game" });
  await search.fill("skerry");
  await search.press("Enter");
  await shows(page, 'Games for "skerry"');
  await still(page);
  await openFrom(page, here(page).locator("[data-game]").first());
  await expect(arrow(page)).toHaveAccessibleName(/^Back to .*skerry/);
  await arrow(page).click();
  await expect(page).toHaveURL(/\/games\?q=skerry$/);
});

for (const [width, moves] of [[1100, false], [1280, true]] as const) {
  journey(moves ? "on a wide window only the two ends of the header follow the cover" : "the header stands still while everything else flies", ["charts", "game"], async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, "/top-games");
    await still(page);
    await page.evaluate(() => {
      const seen: { left: number; places: number[] }[] = [];
      Object.assign(window, { seen });
      const look = () => {
        const { left, right, y } = document.querySelector(".site-header")!.getBoundingClientRect();
        const places = [...document.querySelectorAll(".site-header :is(.site-name, search, nav a, .door)")].flatMap((thing) => {
          const place = thing.getBoundingClientRect();
          // The name belongs to the left end, and all else to the right one.
          return [place.x - (thing.matches(".site-name") ? left : right), place.y, place.width];
        });
        if (document.querySelector(".flying")) seen.push({ left, places: [y, ...places] });
        requestAnimationFrame(look);
      };
      look();
    });
    // Not `click()`, because that scrolls first, and the header with it.
    const { x, y } = (await here(page).locator("[data-game] .cover").first().boundingBox())!;
    await page.mouse.click(x + 40, y + 40);
    await expect(arrow(page)).toBeVisible();
    await still(page);
    await arrow(page).click();
    await expect(page).toHaveURL("/top-games");
    await still(page);
    const seen = await page.evaluate(() => (window as unknown as { seen: { left: number; places: number[] }[] }).seen);
    const spread = (values: number[]) => Math.max(...values) - Math.min(...values);
    expect(seen.length).toBeGreaterThan(0);
    expect(Math.max(...seen[0]!.places.map((_, at) => spread(seen.map(({ places }) => places[at]!)))), "How far anything in it moves from its end").toBeLessThan(0.2);
    if (!moves) expect(spread(seen.map(({ left }) => left)), "How far the header moves").toBeLessThan(0.2);
  });
}

journey("the footer stays at the end of the page that comes back, and never lies above its covers", ["games", "game"], async ({ page }) => {
  await open(page, "/games?genre=puzzle");
  const comesBack = async () => {
    await page.evaluate(() => {
      const off = new Set<number>();
      Object.assign(window, { off });
      const look = () => {
        const { bottom } = document.querySelector(".site-footer")!.getBoundingClientRect();
        off.add(Math.round(document.documentElement.scrollHeight - scrollY - bottom));
        requestAnimationFrame(look);
      };
      look();
    });
    await arrow(page).click();
    await expect(page).toHaveURL(/\/games/);
    await still(page);
    expect(await page.evaluate(() => [...(window as unknown as { off: Set<number> }).off]), "How far it was from the end").toEqual([0]);
  };
  await openFrom(page, covers(page).first());
  await comesBack();
  // After a reload the page before is a new one.
  await openFrom(page, covers(page).first());
  await page.reload();
  await expect(arrow(page)).toBeVisible();
  await still(page);
  await comesBack();
});

journey("under a hand the covers beside it light up after a short pause, and nothing moves for it", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").nth(3));
  await expect(row(page).first()).toBeAttached();
  await still(page);
  expect(await light(page)).toBe(0);
  const cover = here(page).locator(".game-cover .cover");
  const [title, before] = [await here(page).locator("h1").boundingBox(), await cover.boundingBox()];
  await arrow(page).hover();
  await expect.poll(() => light(page)).toBe(1);
  expect([await here(page).locator("h1").boundingBox(), await cover.boundingBox()]).toEqual([title, before]);
  await page.mouse.move(5, 5);
  await expect.poll(() => light(page)).toBe(0);
  // The keyboard gets the same light.
  await arrow(page).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(arrow(page)).toBeFocused();
  await expect.poll(() => light(page)).toBe(1);
});

journey("a press while something flies counts: back at once, and on again", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games");
  const link = here(page).locator("[data-game] a[href^='/game/']").nth(2);
  const address = (await link.getAttribute("href"))!;
  await link.click();
  // The page is there as soon as the server has answered, and the flight has only begun.
  await arrow(page).dispatchEvent("click");
  await expect(page).toHaveURL("/top-games");
  await here(page).locator(`[data-game] a[href="${address}"]`).first().dispatchEvent("click");
  await expect(page).toHaveURL(address);
  await still(page);
  await expect(page.locator(".flying")).toHaveCount(0);
  await expect(page.locator(".page")).toHaveCount(2);
  await expect(here(page).locator(".game-cover .cover")).toBeVisible();
});

journey("two presses at once go back once", ["about", "charts", "game"], async ({ page }) => {
  await open(page, "/about");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Top games" }).click();
  await still(page);
  await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").first());
  await arrow(page).evaluate((one: HTMLElement) => {
    one.click();
    one.click();
  });
  await expect(page).toHaveURL("/top-games");
  await still(page);
  await expect(page).toHaveURL("/top-games");
});

journey("the wall below a game can be scrolled as soon as it is back, and nothing jumps when the server has answered", ["games", "game"], async ({ page }) => {
  await open(page, "/games");
  await openFrom(page, covers(page).nth(6));
  let letGo = () => {};
  const held = new Promise<void>((resolve) => (letGo = resolve));
  await page.route(/\/games\.data/, async (route) => {
    await held;
    await route.continue();
  });
  await arrow(page).click();
  await expect(covers(page).first()).toBeVisible();
  await page.evaluate(() => scrollTo({ top: 400, behavior: "instant" }));
  await expect.poll(() => farDown(page)).toBe(400);
  letGo();
  await still(page);
  expect(await farDown(page)).toBe(400);
});

test.describe("without its pictures", () => {
  journey("a page whose neighbours don't arrive is simply the page with its arrow", ["charts", "game"], async ({ page, trouble }) => {
    trouble.expect(/pictures/, /404/);
    await open(page, "/top-games");
    await page.route(/\/pictures\/cover_big\//, (route) => route.fulfill({ status: 404 }));
    await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").nth(3));
    await arrow(page).hover();
    await expect(arrow(page)).toHaveAccessibleName("Back to Top games");
    await arrow(page).click();
    await expect(page).toHaveURL("/top-games");
  });
});

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("one page fades into the other, and nothing flies", ["charts", "game"], async ({ page }) => {
    await open(page, "/top-games");
    await still(page);
    await page.evaluate(() => window.eyes.moved());
    await openFrom(page, here(page).locator("[data-game]:has(a[href^='/game/'])").nth(3));
    await arrow(page).click();
    await expect(page).toHaveURL("/top-games");
    await still(page);
    await expect(page.locator(".flying")).toHaveCount(0);
  });
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("the name of a game is on the first screen, and the arrow above its cover leads back", ["charts", "game"], async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await open(page, "/top-games");
    await here(page).locator("[data-game] a[href^='/game/']").nth(1).tap();
    await expect(arrow(page)).toBeVisible();
    await still(page);
    await expect(here(page).locator("h1")).toBeInViewport({ ratio: 1 });
    await arrow(page).tap();
    await expect(page).toHaveURL("/top-games");
  });
});

test.describe("on the planets", () => {
  // In half as many pixels a computer without a graphics card draws a planet much faster.
  test.use({ planet: true, deviceScaleFactor: 0.5 });

  journey("from an open word a game says that word, and leads back into the same tower on the same planet", ["feel", "game"], async ({ page }) => {
    await open(page, "/");
    const word = await comeNearer(page);
    const canvas = await allWords(page).locator("canvas").elementHandle();
    await expect(page).toHaveURL(/\/feel\//);
    await page.keyboard.press("Enter");
    await expect(async () => {
      if (!page.url().includes("/game/")) await page.keyboard.press("Enter");
      await page.waitForURL(/\/game\//, { timeout: 3_000 });
    }).toPass();
    await expect(arrow(page)).toHaveAccessibleName(`Back to ${word}`);
    await still(page);
    await arrow(page).click();
    await expect(page).toHaveURL(/\/feel\//);
    await still(page);
    await expect(waits(page)).toHaveText(word);
    expect(await canvas!.evaluate((one) => one.isConnected)).toBe(true);
    // It hears the keys again: the first press leaves the cover that somebody was at, and the next one the word.
    await page.keyboard.press("Escape");
    await still(page);
    await page.keyboard.press("Escape");
    await expect(waits(page)).toHaveCount(0);
  });

  journey("a game found by its name says the open word as the planet writes it, and leads back to that", ["feel", "game"], async ({ page }) => {
    await open(page, "/");
    const word = await comeNearer(page);
    await expect(page).toHaveURL(/\/feel\//);
    await still(page);
    const at = page.url();
    await page.keyboard.press("/");
    await page.keyboard.type("skerry");
    await page.getByRole("list", { name: "Games with this name" }).getByRole("link", { name: /Skerry Light 2020/ }).click();
    await expect(arrow(page)).toHaveAccessibleName(`Back to ${word}`);
    await still(page);
    await arrow(page).click();
    await expect(page).toHaveURL(at);
    await expect(waits(page)).toHaveText(word);
  });

  journey("the piece of the planet and the arrow of a game from outside say the same place, and both lead there", ["game", "games"], async ({ page }) => {
    await open(page, "/game/1-ashfall-keep");
    const piece = here(page).locator(".piece:visible");
    const name = (await piece.locator("strong").textContent())!;
    await expect(arrow(page)).toHaveAccessibleName(`To ${name}`);
    await arrow(page).click();
    await expect(page).toHaveURL(/\/games\?at=1$/);
    await expect(page.locator(".planet-plate > strong")).toHaveText("Ashfall Keep");
    await page.goBack();
    await shows(page, "Ashfall Keep");
    await still(page);
    await piece.click();
    await expect(page).toHaveURL(/\/games\?at=1$/);
    await expect(page.locator(".planet-plate > strong")).toHaveText("Ashfall Keep");
  });
});

const plate = (page: Page) => page.locator(".word-plate div > strong");
const title = (page: Page) => here(page).locator("h1");
/** Before the wall of a word that has many games. */
async function beginsAtWall(page: Page): Promise<void> {
  await open(page, "/feel/farming");
  await planetIsThere(page);
  await allWords(page).focus();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("button", { name: "Games to the right" })).toBeVisible();
  // Until the browser had time for that, one page takes the place of the other, and no wall waits below.
  await expect(page.locator(".page-stands")).toBeAttached();
  await still(page);
}
/** Opens a game of the wall that hangs near that place, and gives its name. */
async function opensAt(page: Page, x: number, y: number): Promise<string> {
  await page.mouse.move(x, y);
  await expect(plate(page)).toBeVisible();
  await still(page);
  const name = (await plate(page).textContent())!;
  await page.mouse.click(x, y);
  await expect(title(page)).toHaveText(name);
  // Whoever goes back before the page is there turns round on the way, and finds the wall as it was.
  await still(page);
  return name;
}
/** Where the page has its cover, by the middle of it. */
async function ownCover(page: Page): Promise<{ x: number; y: number }> {
  const { x, y, width, height } = (await here(page).locator(".game-cover .cover").first().boundingBox())!;
  return { x: x + width / 2, y: y + height / 2 };
}
/** Of the games of the wall that hang above and below each other there, one is that. A mouse goes from one to the next, and each says its name a moment later. */
async function hangsThere(page: Page, name: string, x: number): Promise<void> {
  const names = new Set<string>();
  const { height } = page.viewportSize()!;
  await expect(async () => {
    for (let y = height * 0.15; y < height * 0.7; y += height * 0.08) {
      await page.mouse.move(x, y);
      await still(page);
      for (const one of await plate(page).allTextContents()) names.add(one);
    }
    expect([...names]).toContain(name);
  }).toPass();
}
/** Nothing that flew is left, and only one page lies there. */
async function hasLanded(page: Page): Promise<void> {
  await still(page);
  await expect(page.locator(".page")).toHaveCount(1);
  await expect(page.locator(".flying")).toHaveCount(0);
}

test.describe("before the wall of a planet", () => {
  test.use({ planet: true, deviceScaleFactor: 0.5 });

  journey("a game's page leads back to a wall that has turned, so that its cover hangs right below the place where the page had it", ["feel", "game"], async ({ page }) => {
    await beginsAtWall(page);
    const { width, height } = page.viewportSize()!;
    const name = await opensAt(page, width * 0.7, height * 0.4);
    const { x, y } = await ownCover(page);
    expect(Math.abs(x - width * 0.7), "The page has it elsewhere").toBeGreaterThan(100);
    await page.mouse.click(x, y);
    await expect(page).toHaveURL("/feel/farming");
    await hasLanded(page);
    await hangsThere(page, name, x);
    // The browser's own way leads there, too.
    await page.goForward();
    await expect(title(page)).toHaveText(name);
    await still(page);
    await page.goBack();
    await expect(page).toHaveURL("/feel/farming");
    await hasLanded(page);
    await hangsThere(page, name, x);
  });

  journey("whoever turns round on the way, or presses another cover there, gets that at once", ["feel", "game"], async ({ page }) => {
    await beginsAtWall(page);
    const { width, height } = page.viewportSize()!;
    const name = await opensAt(page, width * 0.5, height * 0.4);
    await page.goBack();
    await expect(page).toHaveURL("/feel/farming");
    await page.goForward();
    await expect(page).toHaveURL(/\/game\//);
    await expect(title(page)).toHaveText(name);
    await still(page);
    await expect(page.locator(".flying")).toHaveCount(0);
    await expect(here(page).locator(".game-cover .cover").first()).toBeVisible();
    const { x, y } = await ownCover(page);
    await page.mouse.click(x, y);
    await expect(page).toHaveURL("/feel/farming");
    // Nothing waits until the wall stands: a press where the covers come opens one of them.
    await expect(async () => {
      if (!page.url().includes("/game/")) await page.mouse.click(x, height * 0.4);
      await page.waitForURL(/\/game\//, { timeout: 3_000 });
    }).toPass();
    await expect(title(page)).toBeVisible();
    await still(page);
    await arrow(page).click();
    await expect(page).toHaveURL("/feel/farming");
    await hasLanded(page);
  });

  test.describe("with less movement", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });

    journey("the page only fades, and the wall below it has turned by then", ["feel", "game"], async ({ page }) => {
      await beginsAtWall(page);
      const { width, height } = page.viewportSize()!;
      const name = await opensAt(page, width * 0.7, height * 0.4);
      const { x, y } = await ownCover(page);
      await page.mouse.click(x, y);
      await expect(page).toHaveURL("/feel/farming");
      await hasLanded(page);
      await hangsThere(page, name, x);
    });
  });
});

test.describe("on the planet of words, where no birds fly", () => {
  // Without movement a veil is off at once. A computer that draws without a graphics card takes many seconds for the birds.
  test.use({ planet: true, contextOptions: { reducedMotion: "reduce" }, deviceScaleFactor: 0.5 });

  journey("a cover that gives an ending away isn't shown beside another one, unless somebody has lifted the veil", ["feel", "game"], async ({ page }) => {
    const name = page.locator(".word-plate div > strong");
    const all = page.getByRole("button", { name: /^(?:Show|Hide) spoilers$/ });
    const { width, height } = page.viewportSize()!;
    let up = 40;
    const beside = async () => {
      await expect(async () => {
        if (page.url().includes("/game/")) return;
        // Between two covers there is a gap. Before the tower a press only comes nearer.
        if ((await name.count()) === 0) up = up === 40 ? 75 : 40;
        await page.mouse.click(width / 2, height / 2 - up);
        await page.waitForURL(/\/game\//, { timeout: 3_000 });
      }).toPass();
      await still(page);
      const there = await page.evaluate(() => (history.state as { usr: { from: { beside: { x: number; y: number }[] } } }).usr.from.beside);
      // Those right beside it belong to the same word. Further away hang those of others, which hide nothing.
      return there.filter(({ x, y }) => Math.hypot(x, y) < 1.6).length;
    };
    await open(page, "/feel/twists");
    await all.click();
    await expect(all).toHaveAccessibleName("Hide spoilers");
    expect(await beside()).toBeGreaterThan(1);
    await arrow(page).click();
    await expect(page).toHaveURL("/feel/twists");
    await still(page);
    await all.click();
    await expect(all).toHaveAccessibleName("Show spoilers");
    await page.mouse.move(width / 2, height / 2 - up);
    await still(page);
    await expect(name, "What is veiled has no name").toHaveCount(0);
    // This lifts the veil off one of them, and the next press opens its game.
    await page.mouse.click(width / 2, height / 2 - up);
    await expect(name).toBeVisible();
    expect(await beside()).toBe(0);
  });
});
