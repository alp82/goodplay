import type { Request } from "@playwright/test";
import { preset } from "../../../app/computer/parts.ts";
import { left, planetIsThere, waits } from "../support/planets.ts";
import { covers, expect, holdBack, journey, open, type Page, shows, still, test } from "../support/test.ts";

const geometry = (page: Page) => page.getByRole("dialog").evaluate((panel) =>
  [panel, ...panel.querySelectorAll("input, label, button:not([role=option]), svg, h2")].map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height, element.scrollTop];
  }));

journey("changing parts keeps the panel still and the names in this browser", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await page.context().addCookies([{ name: "unrelated", value: "private", url: page.url() }]);
  const posts: Request[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/computer/") && request.method() === "POST") posts.push(request);
  });
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Gaming PC", exact: true }).click();
  const graphics = page.getByRole("combobox", { name: /Graphics card/ });
  await expect(graphics).toBeVisible();
  const before = await geometry(page);
  await graphics.focus();
  await expect(page.getByRole("option", { selected: true })).toBeInViewport();
  expect(await geometry(page)).toEqual(before);
  await graphics.fill("1060");
  await expect(page.getByRole("group", { name: "GeForce GTX 10" })).toBeVisible();
  await graphics.press("ArrowDown");
  await graphics.press("Enter");
  await expect(graphics).toHaveValue(/1060/);
  const row = (name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });
  const isChosen = async (name: string) => {
    await expect(row(name)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("dialog").locator("[aria-pressed=true]")).toHaveCount(1);
  };
  await isChosen("My computer");
  await expect(graphics).toBeFocused();
  expect(await geometry(page)).toEqual(before);
  await row("Old laptop").click();
  await isChosen("Old laptop");
  await expect(graphics).toHaveValue(/UHD.* 620/);
  await row("My computer").click();
  await isChosen("My computer");
  await expect(graphics).toHaveValue(/1060/);
  expect(await geometry(page)).toEqual(before);
  await row("Gaming PC").click();
  await isChosen("Gaming PC");
  await page.reload();
  await page.getByRole("button", { name: "Change computer, Gaming PC", exact: true }).click();
  await row("My computer").click();
  await expect(graphics).toHaveValue(/1060/);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".podium").first()).toBeVisible();
  expect(posts.length).toBeGreaterThan(0);
  for (const request of posts) {
    expect(new URL(request.url()).search).toMatch(/^\?offset=\d+(&rest=1)?$/);
    expect(await request.headerValue("cookie")).toBeNull();
    expect(request.postDataJSON()).toEqual({ graphics: expect.any(Number), processor: expect.any(Number), memory: expect.any(Number) });
  }
  await page.reload();
  await expect(page.getByRole("button", { name: "Without My computer", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Change computer, My computer", exact: true }).click();
  await isChosen("My computer");
  await expect(graphics).toHaveValue(/1060/);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  // The cross and "Let go of everything" only switch the filter off.
  for (const letGo of ["Without My computer", "Let go of everything"]) {
    await page.getByRole("button", { name: letGo, exact: true }).click();
    await page.reload();
    await still(page);
    await page.getByRole("button", { name: "Computer", exact: true }).click();
    await expect(page.getByRole("combobox")).toHaveCount(0);
    await row("My computer").click();
    await isChosen("My computer");
    await expect(graphics).toHaveValue(/1060/);
    await page.getByRole("button", { name: "Done", exact: true }).click();
  }
  // What is only kept can be forgotten, too.
  await page.getByRole("button", { name: "Without My computer", exact: true }).click();
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Forget computer" }).click();
  await expect(page.locator(".line-slot[data-on] > .pc-open")).toHaveCount(0);
  await page.reload();
  await still(page);
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await expect(page.getByRole("button", { name: "Forget computer" })).toHaveCount(0);
  await expect(page.getByRole("combobox")).toHaveCount(0);
  await row("My computer").click();
  await isChosen("My computer");
  await expect(graphics).toHaveValue(/Iris Xe/);
});

journey("the choice of a computer never goes away while the page begins", ["charts", "games", "feel"], async ({ page }) => {
  await page.addInitScript(() => {
    let wasThere = false;
    const look = () => {
      const isThere = document.querySelector(".pc-open") !== null;
      if (wasThere && !isThere) document.documentElement.dataset.lost = "";
      wasThere ||= isThere;
    };
    new MutationObserver(look).observe(document, { childList: true, subtree: true });
  });
  for (const address of ["/top-games", "/games", "/feel/farming"]) {
    await open(page, address);
    await expect(page.locator("html"), address).not.toHaveAttribute("data-lost");
    await page.getByRole("button", { name: "Computer", exact: true }).click();
    await expect(page.getByRole("dialog"), address).toBeVisible();
  }
});

/** Says that this is a gaming computer, as somebody does who comes for the first time. */
async function haveComputer(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Gaming PC", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("button", { name: /Change computer/ })).toBeVisible();
  // The usual list stays until the one for this computer is there.
  await expect(page.locator('.charts-room[data-pc="here"]')).toBeVisible();
  await still(page);
}
const scrolled = (page: Page) => page.evaluate(() => scrollY);
/** "Kart Kobolds" of the made-up catalog. */
const CONSOLE_ONLY = 16;
/** So many games hang there before anybody reads on. The made-up catalog has some more. */
const FIRST = 24;
/** Scrolls until as many games hang there as the page says that it has. */
async function readToTheEnd(page: Page, atLeast: number): Promise<void> {
  const all = Number((await page.locator(".charts-head output").textContent())!.replaceAll(/\D/g, ""));
  expect(all).toBeGreaterThan(atLeast);
  await expect(async () => {
    await covers(page).last().scrollIntoViewIfNeeded();
    expect(await covers(page).or(page.locator(".podium li")).count()).toBe(all);
  }).toPass({ timeout: 20_000 });
  await still(page);
}

journey("whoever forgets their computer after a reload can still read on", ["charts"], async ({ page }) => {
  await open(page, "/top-games?sort=name");
  await haveComputer(page);
  await page.reload();
  await page.getByRole("button", { name: /Change computer/ }).click();
  await page.getByRole("button", { name: "Forget computer" }).click();
  await expect(page.getByRole("button", { name: "Computer", exact: true })).toBeVisible();
  await still(page);
  await readToTheEnd(page, FIRST);
});

journey("with a computer nothing on the page is for consoles only, not even while it opens", ["charts"], async ({ page }) => {
  await open(page, "/top-games?sort=popular");
  const head = page.locator(".charts-head output");
  const games = () => page.locator(".charts [data-game]").evaluateAll((all) => all.map((one) => Number((one as HTMLElement).dataset.game)));
  const years = page.getByRole("navigation", { name: "Years" });
  /** The covers of the years and the picture behind the page. */
  const pictures = () => page.locator(".years img, .behind:not([data-leaves]) img").evaluateAll((all) => all.map((one) => new URL((one as HTMLImageElement).src).pathname));
  const usual = { count: await head.textContent(), games: await games(), pictures: await pictures() };
  expect(usual.games).toContain(CONSOLE_ONLY);
  await haveComputer(page);
  await expect(head).not.toHaveText(usual.count!);
  const own = { count: await head.textContent(), games: await games(), pictures: await pictures() };
  expect(own.games).not.toContain(CONSOLE_ONLY);
  expect(own.games.length).toBeGreaterThan(5);
  expect(own.pictures).not.toEqual(usual.pictures);

  const letGo = await holdBack(page, /\/computer\/top-games/);
  await page.reload();
  const place = await page.locator(".podium").boundingBox();
  await expect(page.getByRole("button", { name: /Change computer/ })).toBeVisible();
  await shows(page, "The most popular games");
  for (const part of [head, years, page.locator(".charts-usual .podium")]) await expect(part).toBeHidden();
  await expect(page.locator(".behind")).toHaveCount(0);
  await letGo();
  await expect(head).toBeVisible();
  await expect(years).toBeVisible();
  await still(page);
  expect({ count: await head.textContent(), games: await games(), pictures: await pictures() }).toEqual(own);
  expect((await page.locator(".podium").boundingBox())!.y).toBe(place!.y);

  await page.getByRole("button", { name: /Change computer/ }).click();
  await page.getByRole("button", { name: "Forget computer" }).click();
  await still(page);
  // On a slow computer the next ones may hang below already.
  expect({ count: await head.textContent(), games: (await games()).slice(0, usual.games.length), pictures: await pictures() }).toEqual(usual);
});

/** Down to the games without a complete score, which come as a batch of their own, and into one there. */
async function openFarDown(page: Page): Promise<{ id: string; down: number; games: number }> {
  await open(page, "/top-games");
  await haveComputer(page);
  await readToTheEnd(page, 1);
  const cover = page.locator(".charts-rest ~ .wall .brick:not([inert])").nth(1);
  await cover.scrollIntoViewIfNeeded();
  await still(page);
  const [id, down, games] = [(await cover.getAttribute("data-game"))!, await scrolled(page), await covers(page).count()];
  await cover.getByRole("link").first().click();
  await expect(page.locator(".page:not([data-lies]) .game-head")).toBeVisible();
  await still(page);
  return { id, down, games };
}
async function isWhereItWas(page: Page, { id, down, games }: { id: string; down: number; games: number }): Promise<void> {
  await expect(page).toHaveURL(/\/top-games$/);
  await expect(page.locator(`.brick[data-game="${id}"]`)).toBeInViewport();
  await expect.poll(async () => Math.abs((await scrolled(page)) - down)).toBeLessThan(40);
  expect(await covers(page).count()).toBe(games);
  expect(await page.evaluate(() => JSON.stringify(history.state)), "Nothing of it is in the history").not.toMatch(/graphics|"games"|computer/i);
}

journey("with a computer the way back over two games leads to the same place in the list", ["charts", "game"], async ({ page }) => {
  const place = await openFarDown(page);
  const first = await page.locator(".page:not([data-lies]) h1").textContent();
  await page.locator(".page:not([data-lies]) .wall .brick:not([inert]) a").first().click();
  await expect(page.locator(".page:not([data-lies]) h1")).not.toHaveText(first!);
  await still(page);
  await page.goBack();
  await expect(page.locator(".page:not([data-lies]) h1")).toHaveText(first!);
  await still(page);
  await page.goBack();
  await isWhereItWas(page, place);
});

journey("with a computer the way back leads to the same place on a phone that keeps one page only", ["charts", "game"], async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "deviceMemory", { value: 2 }));
  const place = await openFarDown(page);
  await expect(page.locator(".page")).toHaveCount(1);
  await page.goBack();
  await isWhereItWas(page, place);
});

journey("when nothing is found with a computer, one press lets go of a filter as it does without one", ["charts"], async ({ page }) => {
  await open(page, "/top-games?from=1951&to=1951");
  const results = page.getByRole("region", { name: "Results" });
  const usual = await results.locator(".empty-spot").innerText();
  await haveComputer(page);
  expect(await results.locator(".empty-spot").innerText()).toBe(usual);
  await results.getByRole("link", { name: "Without 1951" }).click();
  await expect(page).toHaveURL(/\/top-games$/);
  await shows(page, "The best games");
  await expect(page.locator(".podium").first()).toBeVisible();
});

test.describe("on the planet", () => {
  test.use({ phone: true, planet: true });
  journey("a computer gathers its games on the same planet and the bottom list opens above the field", ["games"], async ({ page }) => {
    await open(page, "/games?at=1");
    const canvas = page.getByRole("application", { name: "Planet of all games" });
    await expect(canvas).toBeVisible();
    const name = page.locator(".planet-plate > strong");
    await expect(name).toHaveText("Ashfall Keep");
    const layout = () => Promise.all([canvas, page.locator(".line")].map((item) => item.boundingBox()));
    const usual = (await left(page).textContent())!;
    const initial = await layout();
    const planet = await canvas.elementHandle();
    await page.getByRole("button", { name: "Computer", exact: true }).tap();
    await page.getByRole("button", { name: "Strong gaming PC" }).tap();
    const memory = page.getByRole("combobox", { name: "Memory" });
    const before = await geometry(page);
    await memory.tap();
    const list = page.getByRole("listbox");
    await expect(list).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(await memory.evaluate((el) => el.getBoundingClientRect().top));
    expect(await geometry(page)).toEqual(before);
    await page.getByRole("option", { selected: true }).tap();
    await page.getByRole("button", { name: "Done", exact: true }).tap();
    expect(await planet?.evaluate((el) => el.isConnected)).toBe(true);
    await expect(left(page)).not.toHaveText(usual);
    await still(page);
    expect(await layout()).toEqual(initial);
  });
});

/** The same on a planet, whose page has no list to wait for. */
async function chooseThere(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Strong gaming PC", exact: true }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.getByRole("button", { name: /Change computer/ })).toBeVisible();
  await still(page);
}

test.describe("on a planet", () => {
  // In half as many pixels a slow computer draws the planet more than twice as fast, see phone-wheel.spec.ts.
  test.use({ planet: true, deviceScaleFactor: 0.5 });
  // See words.spec.ts.
  test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

  journey("a computer chosen by feel leaves the wheels where they are, counts in All games as well, and can be let go of", ["feel", "games"], async ({ page }) => {
    const posts: Request[] = [];
    page.on("request", (request) => void (request.url().includes("/computer/") && posts.push(request)));
    await open(page, "/feel/farming");
    await planetIsThere(page);
    const usual = (await left(page).textContent())!;
    await chooseThere(page);
    await expect(left(page)).not.toHaveText(usual);
    await expect(waits(page)).toHaveText("farming");
    await expect(page).toHaveURL(/\/feel\/farming$/);
    const own = (await left(page).textContent())!;

    await page.reload();
    await planetIsThere(page);
    await expect(left(page)).toHaveText(own);
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "All games" }).click();
    await expect(page.getByRole("button", { name: "Closer" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Change computer, Strong gaming PC/ })).toBeVisible();
    await still(page);
    const chosen = (await left(page).textContent())!;
    await page.getByRole("button", { name: "Let go of everything" }).click();
    await expect(page.getByRole("button", { name: "Computer", exact: true })).toBeVisible();
    await expect(left(page)).not.toHaveText(chosen);

    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "By feel" }).click();
    await expect(page.getByRole("button", { name: "Computer", exact: true })).toBeVisible();
    expect(posts.length).toBeGreaterThan(3);
    for (const request of posts) {
      expect(request.url()).not.toMatch(/graphics|processor|memory/);
      expect(request.postDataJSON()).toEqual({ graphics: expect.any(Number), processor: expect.any(Number), memory: expect.any(Number) });
    }
  });

  journey("the cross in the line lets go of the computer alone", ["games"], async ({ page }) => {
    await open(page, "/games?genre=puzzle");
    await planetIsThere(page);
    const usual = (await left(page).textContent())!;
    await chooseThere(page);
    await expect(left(page)).not.toHaveText(usual);
    await page.getByRole("button", { name: "Without Strong gaming PC" }).click();
    await expect(left(page)).toHaveText(usual);
    await expect(page).toHaveURL(/genre=puzzle$/);
  });
});

journey("when the files for the computer don't come, the page is the one without", ["feel", "games", "charts"], async ({ page, trouble }) => {
  trouble.expect(/Failed to load resource|Failed to fetch dynamically|error loading dynamically|Importing a module script failed|Loading failed for the module|Blocked by Web Inspector|net::ERR_FAILED|NS_ERROR|Load cannot follow|due to access control/i);
  // Before the first page, because a browser asks for none that it has.
  await page.route(/\/assets\/(on-game|estimate|results|panel)-[^/]+\.js/, (route) => route.abort());
  await open(page, "/top-games");
  const count = await page.locator(".charts-head output").textContent();
  const { kind, parts } = preset(3);
  await page.evaluate((stored) => localStorage.setItem("goodplay.computer", stored), JSON.stringify({ kind, parts }));
  for (const [address, there] of [["/top-games", ".podium"], ["/games", ".line-count"], ["/feel/farming", "[data-game]"]] as const) {
    await page.goto(address);
    await expect(page.locator(there).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Platform", exact: true })).toBeVisible();
    await expect(page.locator(".pc-open")).toBeVisible();
  }
  await page.goto("/top-games");
  await expect(page.getByRole("button", { name: "Computer", exact: true })).toBeVisible();
  await expect(page.locator(".charts-head output")).toHaveText(count!);
});
