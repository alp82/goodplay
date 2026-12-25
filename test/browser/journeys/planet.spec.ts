import sharp from "sharp";
import { readMapFile } from "../../../core/planet/address.ts";
import { scrolls } from "../support/planets.ts";
import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Who leaves the planet gives the graphics card back at once, and Firefox tells.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/));

/** The game in the middle of the planet, or below the pointer. */
const looksAt = (page: Page) => page.locator(".planet-plate > strong");
const sky = (page: Page) => page.getByRole("application", { name: "Planet of all games" });
const spot = (page: Page) => page.evaluate(() => (JSON.parse(sessionStorage.getItem("planet") ?? "null") as { view: { lat: number; lon: number; high: number } } | null)?.view);
const search = (page: Page) => page.getByRole("searchbox", { name: "Search for a game" });

/** The planet has the window again, and the list waits below it. */
async function isBack(page: Page): Promise<void> {
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.getByRole("button", { name: "Show the list" })).toBeInViewport();
}

/** Whether covers are on it, and not one color or nothing. */
async function isPainted(page: Page): Promise<boolean> {
  const { channels } = await sharp(await page.screenshot()).stats();
  return Math.max(...channels.map(({ stdev }) => stdev)) > 20;
}

journey("All games is a planet, and its list is one press away", ["feel", "games"], async ({ page }) => {
  await open(page, "/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
  await expect(sky(page)).toBeVisible();
  await expect(page.getByRole("button", { name: "Closer" })).toBeVisible();
  await expect.poll(() => isPainted(page), { message: "Covers are on the planet" }).toBe(true);
  await page.getByRole("button", { name: "Show the list" }).click();
  await expect(covers(page).first()).toBeInViewport();
  // Playwright would scroll by itself to a button that still glides, and press it somewhere else.
  await page.getByRole("button", { name: "Back to the planet" }).click({ scroll: "none" });
  await isBack(page);
});

journey("another press leads back to the planet while the list still comes up", ["games"], async ({ page }) => {
  await open(page, "/games");
  await page.getByRole("button", { name: "Show the list" }).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await still(page);
  await isBack(page);
});

journey("a press leads back to the planet also when the button glides away below it", ["games"], async ({ page }) => {
  await open(page, "/games");
  await page.getByRole("button", { name: "Show the list" }).click();
  await expect(covers(page).first()).toBeInViewport();
  await still(page);
  const { x, y, width, height } = (await page.getByRole("button", { name: "Back to the planet" }).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.evaluate(() => scrollBy({ top: -200, behavior: "instant" }));
  await page.mouse.up();
  await isBack(page);
});

/** Pulls the list up over a part of the planet, as a wheel does. */
const pullUp = (page: Page, by: number) => page.evaluate((top) => scrollTo({ top, behavior: "instant" }), by);

journey("whoever steers the planet gets all of it back from the list", ["games"], async ({ page }) => {
  await open(page, "/games");
  await page.mouse.move(500, 200);

  await pullUp(page, 300);
  // The wheel pushes the list down first.
  await scrolls(page, () => page.mouse.wheel(0, -100), (far) => far < 250);
  await scrolls(page, () => page.mouse.wheel(0, -300), (far) => far === 0);
  await isBack(page);

  await pullUp(page, 300);
  await page.mouse.down();
  await page.mouse.move(560, 200, { steps: 4 });
  await page.mouse.up();
  await isBack(page);

  await pullUp(page, 300);
  await sky(page).focus();
  await page.keyboard.press("ArrowRight");
  await isBack(page);
});

journey("one press on the planet gets all of it back, also when the list has only just gone", ["games"], async ({ page }) => {
  await open(page, "/games");
  for (let time = 0; time < 5; time += 1) {
    await pullUp(page, 300);
    await sky(page).focus();
    await page.keyboard.press("ArrowRight");
    // In the next picture, because a moment later the page has forgotten that it was on its way.
    await page.waitForFunction(() => scrollY === 0);
  }
  await isBack(page);
});

journey("whoever reads in the list below the planet stays there", ["games"], async ({ page }) => {
  await open(page, "/games");
  await sky(page).focus();
  await pullUp(page, 700);
  await still(page);
  await scrolls(page, () => page.keyboard.press("ArrowDown"), (far) => far > 700);
});

journey("every filter opens in sight, wherever the line stands", ["games"], async ({ page }) => {
  await open(page, "/games");
  const opens = async (name: string) => {
    await page.getByRole("button", { name, exact: true }).click();
    const panel = page.getByRole("region", { name, exact: true });
    await expect(panel.getByRole("button").first()).toBeVisible();
    await still(page);
    await expect(panel).toBeInViewport({ ratio: 1 });
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  };
  for (const down of [0, 300]) {
    await pullUp(page, down);
    for (const name of ["Kind", "Platform", "Year", "With whom", "Score"]) await opens(name);
  }
  // In a low window there isn't room for all of it on either side.
  await page.setViewportSize({ width: 1366, height: 400 });
  await pullUp(page, 100);
  await opens("Score");
});

journey("a search from another page flies to what it finds, and going back leads there again", ["about", "games", "game"], async ({ page }) => {
  await open(page, "/about");
  await search(page).fill("skerry light");
  await search(page).press("Enter");
  await shows(page, 'Games for "skerry light"');
  await expect(covers(page).first()).toContainText("Skerry Light");
  await expect(sky(page)).toBeVisible();
  // The best one is in the middle. The first press brings it closer when it is small, and the next one opens it.
  await still(page);
  await sky(page).focus();
  for (let press = 0; press < 6 && !(await looksAt(page).isVisible()); press += 1) {
    await page.keyboard.press("+");
    await still(page);
  }
  const name = (await looksAt(page).textContent())!;
  await page.keyboard.press("Enter");
  await expect(async () => {
    if (new URL(page.url()).pathname === "/games") await page.keyboard.press("Enter");
    // A second press while the game is on its way would open it twice.
    await page.waitForURL(/\/game\//, { timeout: 3_000 });
  }).toPass();
  await shows(page, name);
  const before = await spot(page);
  await page.goBack();
  await shows(page, 'Games for "skerry light"');
  await expect(looksAt(page)).toHaveText(name);
  expect(await spot(page)).toEqual(before);
});

for (const { path, what } of [
  { path: "/games?q=skerry", what: "with what was found" },
  { path: "/games", what: "at the same place" },
]) {
  journey(`after a rebuild a planet that was open goes on with the newest map, ${what}`, ["games"], async ({ page, trouble }) => {
    trouble.expect(/404|409/);
    const NEW = "/planet/map-new.bin";
    const file = /\/planet\/map-[a-z0-9]+\.bin/.exec(await (await page.request.get("/games")).text())![0];
    const nameOf = (address: string) => address.split("/").at(-1)!;
    let now: "before" | "rebuilt" | "taken" = "before";
    const asked: string[] = [];
    let letGo = () => {};
    const isLetGo = new Promise<void>((resolve) => (letGo = resolve));
    // Another name does for another map. After the rebuild nothing is left of the one before.
    await page.route(/\/games\/found/, async (route) => {
      asked.push(new URL(route.request().url()).search);
      const answer = await route.fetch();
      await isLetGo;
      await route.fulfill({ response: answer, json: { ...((await answer.json()) as object), file: NEW } });
    });
    await page.route(NEW, async (route) => {
      now = "taken";
      await route.fulfill({ response: await route.fetch({ url: new URL(file, page.url()).href }) });
    });
    await page.route(/\/planet\/(far|mid)/, (route) => (now === "rebuilt" ? route.fulfill({ status: 404 }) : route.continue()));
    await page.route(/\/planet\/covers$/, (route) => {
      const body = route.request().postData()!;
      if (body.includes(nameOf(NEW))) return route.continue({ postData: body.replace(nameOf(NEW), nameOf(file)) });
      return now === "before" ? route.continue() : route.fulfill({ status: 409 });
    });
    await open(page, path);
    now = "rebuilt";
    const before = await sky(page).elementHandle();
    const at = async () => {
      await page.evaluate(() => dispatchEvent(new PageTransitionEvent("pagehide")));
      return spot(page);
    };
    await sky(page).focus();
    await expect(async () => {
      await page.keyboard.press("+");
      await expect.poll(() => asked, { timeout: 1_000 }).toEqual([new URL(path, page.url()).search]);
    }).toPass();
    // It flies nowhere any more. The page as a whole isn't still, because an answer is held back.
    let last = await at();
    await expect.poll(async () => {
      await page.evaluate(async () => {
        for (let frame = 0; frame < 6; frame += 1) await new Promise(requestAnimationFrame);
      });
      const [one, other] = [last, (last = await at())];
      return one !== undefined && one.high === other!.high && one.lat === other!.lat;
    }).toBe(true);
    letGo();
    await expect.poll(() => page.evaluate((old) => old!.isConnected, before), { message: "The one before has gone" }).toBe(false);
    await expect(sky(page)).toHaveCount(1);
    await expect(sky(page)).toBeFocused();
    const there = await at();
    expect(there!.high).toBeCloseTo(last!.high, 3);
    expect(there!.lat).toBeCloseTo(last!.lat, 2);
    await expect.poll(() => isPainted(page)).toBe(true);
    expect(new URL(page.url()).pathname + new URL(page.url()).search).toBe(path);
    await isBack(page);
  });
}

journey("a game at the very top or bottom of the planet can be looked at like any other", ["games"], async ({ page, request }) => {
  const map = readMapFile(new Uint8Array(await (await request.get(/\/planet\/map-[^"]+/.exec(await (await request.get("/games")).text())![0])).body()).buffer);
  for (const id of [map.games.ids[0]!, map.games.ids.at(-1)!]) {
    const [game] = (await (await request.get(`/planet/games/${id === map.games.ids[0] ? 0 : map.head.sheets[0]!.length - 1}`)).json() as { id: number; name: string }[]).filter((card) => card.id === id);
    await open(page, `/games?at=${id}`);
    await expect(looksAt(page)).toHaveText(game!.name);
  }
});

journey("a game without a place is found as well, and opens at once", ["games", "game"], async ({ page }) => {
  await open(page, "/games?q=brick+drop+40");
  await expect(sky(page)).toBeVisible();
  await covers(page).filter({ has: page.locator('[title="Brick Drop 40"]') }).locator(".tile").click();
  await shows(page, "Brick Drop 40");
  await expect(page.locator(".piece")).toHaveCount(0);
});

journey("whoever comes from a search engine gets from a game to its place among all others", ["game", "games"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  const way = page.locator(".piece:visible");
  await way.scrollIntoViewIfNeeded();
  await expect(way.locator(".piece-ball i").first()).toBeVisible();
  await way.click();
  await expect(page).toHaveURL(/\/games\?at=1$/);
  await expect(looksAt(page)).toHaveText("Ashfall Keep");
  await still(page);
  await page.goBack();
  await shows(page, "Ashfall Keep");
  await page.goForward();
  await expect(looksAt(page)).toHaveText("Ashfall Keep");
});

journey("after the server was away the planet has its room again", ["about", "games"], async ({ page, trouble }) => {
  trouble.expect(/\.data/, /Failed to fetch|NetworkError|Load failed|access control/i);
  await open(page, "/about");
  await page.route(/\/games\.data/, (route) => route.abort("connectionrefused"));
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
  await shows(page, "Something went wrong");
  await page.unroute(/\/games\.data/);
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
  await shows(page, "All games");
  await expect(page.getByRole("button", { name: "Show the list" })).toBeInViewport();
  await expect(sky(page)).toBeVisible();
});

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("with the keyboard alone somebody comes closer, looks around and opens a game", ["games", "game"], async ({ page }) => {
    await open(page, "/games");
    await sky(page).focus();
    for (let press = 0; press < 6 && !(await looksAt(page).isVisible()); press += 1) await page.keyboard.press("+");
    const first = await looksAt(page).textContent();
    await page.keyboard.down("ArrowRight");
    await expect(looksAt(page)).not.toHaveText(first!);
    await page.keyboard.up("ArrowRight");
    // The first one comes closer, and the second one opens.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByRole("heading", { level: 1 })).not.toBeEmpty();
  });
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone what was found lies below the planet, and the way back is close to the score", ["games", "game"], async ({ page }) => {
    await open(page, "/games?q=skerry+light");
    await expect(sky(page)).toBeInViewport();
    await page.getByRole("button", { name: "Show the list" }).tap();
    await expect(covers(page).first()).toBeInViewport({ ratio: 0.5 });
    await expect(covers(page).first()).toContainText("Skerry Light");
    await open(page, "/game/1-ashfall-keep");
    await page.locator(".piece:visible").click();
    await expect(looksAt(page)).toHaveText("Ashfall Keep");
  });
});
