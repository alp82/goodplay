import { PAGES } from "../../pages.ts";
import { planetIsThere } from "../support/planets.ts";
import { anyMailbox, expect, fail, journey, nameOfPage, open, type Page, signIn, still, test } from "../support/test.ts";

// Firefox says so when a planet is left, and about its first pictures.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

test.use({
  planet: true,
  // Chromium hides the bar for scrolling from programs. People have one, and only on pages that are long enough.
  launchOptions: [async ({ launchOptions, browserName }, use) => use(browserName === "chromium" ? { ...launchOptions, ignoreDefaultArgs: ["--hide-scrollbars"] } : launchOptions), { scope: "worker" }],
});

/** One way that each page looks is enough: all of them have the same header. Whoever isn't signed in has no account to look at. */
const VISITS = Object.values(PAGES).map(([first]) => first!);
const FOR_ALL = VISITS.filter(({ signedIn }) => !signedIn);
const NAMES = Object.keys(PAGES).map(nameOfPage);

interface Header {
  left: number;
  width: number;
  /** Each thing in it and where it stands. */
  places: Record<string, string>;
  /** Where the page itself begins. Null where it has all of the window, or stands in its middle. */
  begins: number | null;
  /** How wide the bar for scrolling is. */
  bar: number;
}

const lookAt = (page: Page, byEdge = false) => page.evaluate((relative): Header => {
  const main = document.querySelector("main")!;
  const frame = document.querySelector(".site-header")!.getBoundingClientRect();
  const things = [...document.querySelectorAll(".site-header, .site-header :is(.site-name, search, nav a, summary, .door)")];
  const placeOf = (thing: Element) => {
    const { x, y, width, height } = thing.getBoundingClientRect();
    // On wide game pages the two ends follow the cover and the right edge of the page.
    const edge = thing.matches(".site-name") ? frame.left : frame.right;
    const horizontal = thing.matches("header") ? [] : [x - edge, width];
    return [...(relative ? horizontal : [x, width]), y + scrollY, height].map((part) => part.toFixed(1)).join(" ");
  };
  return {
    left: frame.left,
    width: frame.width,
    places: Object.fromEntries(things.filter((thing) => getComputedStyle(thing).display !== "none").map((thing) => [thing.matches("header") ? "The header" : (thing.getAttribute("aria-label") ?? thing.textContent!.trim()), placeOf(thing)])),
    begins: main.matches(".on-planet, .guess") ? null : main.getBoundingClientRect().left + parseFloat(getComputedStyle(main).paddingLeft),
    bar: innerWidth - document.documentElement.clientWidth,
  };
}, byEdge);

/** Goes through all pages and says what stands elsewhere than on the first one. */
async function staysOn(page: Page, windows: { width: number; height: number }[]): Promise<Set<number>> {
  const [before, bars, faults] = [new Map<number, Header>(), new Set<number>(), [] as string[]];
  for (const { address, status } of FOR_ALL) {
    await open(page, address);
    for (const size of windows) {
      await page.setViewportSize(size);
      await still(page);
      const now = await lookAt(page, true);
      const first = before.get(size.width) ?? now;
      before.set(size.width, first);
      bars.add(now.bar);
      const at = `${address}${status ? ` (${status})` : ""} at ${size.width} pixels`;
      for (const thing of new Set([...Object.keys(first.places), ...Object.keys(now.places)])) {
        if (now.places[thing] !== first.places[thing]) faults.push(`${thing} stands at ${now.places[thing]} on ${at}, and at ${first.places[thing]} on ${FOR_ALL[0]!.address}`);
      }
      const wideGame = address.startsWith("/game/") && size.width >= 1200;
      const width = wideGame ? Math.min(size.width * 0.88, 640 + 0.45 * size.width, 1640) : first.width;
      const header = wideGame ? (size.width - width) / 2 : first.left;
      if (Math.abs(now.width - width) > 0.1 || Math.abs(now.left - header) > 0.1) faults.push(`Header on ${at}: expected ${width} px at ${header}, got ${now.width} at ${now.left}`);
      if (now.begins !== null && Math.abs(now.begins - header) > 0.1) faults.push(`${at} begins at ${now.begins}, and the header at ${header}`);
    }
  }
  fail(faults);
  return bars;
}

journey("the header follows the page edges, with a bar for scrolling and without one", NAMES, async ({ page, trouble, browserName }) => {
  trouble.expect(/404/);
  const bars = await staysOn(page, [{ width: 2450, height: 1350 }, { width: 1366, height: 900 }, { width: 700, height: 900 }]);
  if (browserName === "chromium") expect(bars.size, "Some of these pages have a bar for scrolling, and others don't").toBe(2);
});

journey("the header is the same for somebody who is signed in", ["sign-in", "account", "about"], async ({ page }) => {
  await open(page, "/sign-in");
  const { "Sign in": door, ...out } = (await lookAt(page)).places;
  await signIn(page, anyMailbox());
  for (const address of ["/account", "/about"]) {
    await open(page, address);
    const { "Your account": own, ...places } = (await lookAt(page)).places;
    expect({ own, ...places }, address).toEqual({ own: door, ...out });
  }
});

test.describe(() => {
  test.use({ phone: true });

  journey("the header stays where it is on every page of a phone", NAMES, async ({ page, trouble }) => {
    trouble.expect(/404/);
    await staysOn(page, [{ width: 390, height: 664 }, { width: 360, height: 640 }]);
  });
});

const field = (page: Page) => page.getByRole("searchbox", { name: "Find a game" });
const offers = (page: Page) => page.getByRole("list", { name: "Games with this name" });

for (const address of ["/", "/games"]) {
  journey(`from the planet at ${address} the header leads to one game, and the planet notices nothing`, ["feel", "games", "game"], async ({ page }) => {
    await open(page, address);
    await planetIsThere(page);
    const before = (await lookAt(page)).places;
    const brought = page.waitForRequest(/games-named/);
    await page.keyboard.press("/");
    await expect(field(page)).toBeFocused();
    await brought;
    // Whatever is below the list would hear these.
    await page.evaluate(() => {
      const heard: string[] = [];
      Object.assign(window, { heard });
      for (const what of ["pointermove", "pointerdown", "wheel", "keydown"]) document.querySelector(".planet, .word-planet")!.addEventListener(what, () => heard.push(what), true);
    });
    await page.keyboard.type("skerry");
    const game = offers(page).getByRole("link", { name: /Skerry Light 2020/ });
    await expect(game).toBeVisible();
    expect((await lookAt(page)).places, "Nothing in the header moves").toEqual(before);
    await game.hover();
    await page.mouse.wheel(0, 300);
    await expect(page).toHaveURL(address);
    expect(await page.evaluate(() => (window as unknown as { heard: string[] }).heard)).toEqual([]);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/game\/.*skerry-light$/);
    await expect(field(page)).toHaveValue("");
    await expect(field(page)).not.toBeFocused();
  });
}

test.describe(() => {
  test.use({ phone: true });

  journey("on a phone a sign opens the field over the header, and a cross closes it", ["charts", "game"], async ({ page }) => {
    await open(page, "/top-games");
    const before = (await lookAt(page)).places;
    await field(page).tap();
    await expect(field(page)).toBeFocused();
    const [header, field_] = await Promise.all([page.locator(".site-header").boundingBox(), page.locator(".search-form").boundingBox()]);
    expect([field_!.x, field_!.width], "It covers all of the row").toEqual([header!.x, header!.width]);
    // With smaller letters Safari enlarges the page.
    expect(await field(page).evaluate((input) => parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
    await page.getByRole("button", { name: "Close the search" }).tap();
    await expect(field(page)).not.toBeFocused();
    expect((await lookAt(page)).places).toEqual(before);
    await field(page).tap();
    await field(page).pressSequentially("skerry");
    await offers(page).getByRole("link", { name: /Skerry Light 2020/ }).tap();
    await expect(page).toHaveURL(/skerry-light$/);
    await expect(page.getByRole("button", { name: "Close the search" })).toBeHidden();
  });
});
