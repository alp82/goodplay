import { expect, fail, heading, journey, open, type Page, shows, still, test } from "../support/test.ts";

/** What people do with the languages of the site. test/language-choice.test.ts asks the server for everything else about it. */
const switcher = (page: Page) => page.locator(".languages summary");
const menu = (page: Page) => page.locator(".languages ul");
const language = (page: Page, name: string) => menu(page).getByRole("link", { name, exact: true });

/** Every language of a page that was shown, also for a moment. */
async function noteLanguages(page: Page): Promise<string[]> {
  const seen: string[] = [];
  page.on("response", (response) => {
    if (response.request().isNavigationRequest() && response.status() === 200) seen.push(new URL(response.url()).pathname.startsWith("/de") ? "de" : "en");
  });
  return seen;
}

test.describe("with a German browser", () => {
  test.use({ locale: "de-DE" });

  journey("the first visit is in German at once, and who chooses English keeps it", ["games", "charts"], async ({ page, context }) => {
    const seen = await noteLanguages(page);
    await open(page, "/top-games?q=skerry&sort=newest");
    await expect(page).toHaveURL(/\/de\/top-games\?q=skerry&sort=newest$/);
    await shows(page, "Die neuesten Spiele zu „skerry“");
    expect(seen, "No English page came before").toEqual(["de"]);

    await switcher(page).click();
    await language(page, "English").click();
    await expect(page).toHaveURL(/[^e]\/top-games\?q=skerry&sort=newest$/);
    await shows(page, "The newest games for “skerry”");
    // It stays with them on the next page, after a reload and on another day.
    await page.reload();
    await shows(page, "The newest games for “skerry”");
    const another = await context.newPage();
    await open(another, "/top-games");
    await shows(another, "The best games");
  });

  journey("the way back leads to what was there before", ["games", "about"], async ({ page }) => {
    await open(page, "/about");
    await expect(page).toHaveURL(/\/de\/about$/);
    await switcher(page).click();
    await language(page, "English").click();
    await shows(page, "How the score works");
    // Firefox complains when a test leaves a page that is still on its way in.
    await still(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/de\/about$/);
    await still(page);
    await page.goForward();
    await shows(page, "How the score works");
  });
});

journey("an English browser stays in English, reads German where a link leads there, and keeps it once it is chosen", ["games", "about"], async ({ page }) => {
  await open(page, "/games");
  await shows(page, "All games");
  await open(page, "/de/games");
  await shows(page, "Alle Spiele");
  await open(page, "/games");
  await shows(page, "All games");
  // The one that is there already can be chosen too.
  await open(page, "/de/about");
  await switcher(page).click();
  await language(page, "Deutsch").click();
  await expect(menu(page)).toBeHidden();
  await expect(switcher(page)).toBeFocused();
  await open(page, "/games");
  await expect(page).toHaveURL(/\/de\/games$/);
});

for (const [root, start, games, back] of [["", "What do you feel like playing?", "The best games", "All games"], ["/de", "Worauf hast du Lust?", "Die besten Spiele", "Alle Spiele"]] as const) {
  journey(`the start page opens from other pages, and by back and forward, on ${root || "English"} pages`, ["feel", "charts", "games"], async ({ page }) => {
    const byFeel = page.locator(".site-header nav a").first();
    await open(page, `${root}/top-games`);
    await byFeel.click();
    await shows(page, start);
    await still(page);
    await page.goBack();
    await shows(page, games);
    await still(page);
    await page.goForward();
    await shows(page, start);
    // The name of the site leads there too.
    await open(page, `${root}/games`);
    await shows(page, back);
    await page.locator(".site-header .site-name").click();
    await shows(page, start);
  });
}

journey("the switcher follows what was just chosen on the page", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await page.getByRole("link", { name: "Newest", exact: true }).click();
  await expect(page).toHaveURL(/\/top-games\?sort=newest$/);
  // The address comes a moment before the page, and the page shuts the menu that was about the one before.
  await shows(page, "The newest games");
  await switcher(page).click();
  await language(page, "Deutsch").click();
  await expect(page).toHaveURL(/\/de\/top-games\?sort=newest$/);
});

journey("the switcher opens and closes by keyboard, and closes when somebody goes elsewhere", ["about"], async ({ page }) => {
  await open(page, "/about");
  await switcher(page).focus();
  await page.keyboard.press("Enter");
  await expect(language(page, "English")).toHaveAttribute("aria-current", "true");
  await language(page, "Deutsch").focus();
  await page.keyboard.press("Escape");
  await expect(menu(page)).toBeHidden();
  await expect(switcher(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu(page)).toBeVisible();
  await heading(page).click();
  await expect(menu(page)).toBeHidden();
  await switcher(page).click();
  await language(page, "Deutsch").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/de\/about$/);
});

test.describe(() => {
  test.use({ javaScriptEnabled: false, locale: "de-DE" });

  journey("without scripts the first visit is in German, and who chooses English keeps it", ["about", "games"], async ({ page, trouble }) => {
    // A browser says so of every script that it leaves out.
    trouble.expect(/\.js doesn't arrive/);
    await page.goto("/about");
    await expect(page).toHaveURL(/\/de\/about$/);
    await switcher(page).click();
    await language(page, "English").click();
    await shows(page, "How the score works");
    await page.goto("/games");
    await shows(page, "All games");
  });
});

for (const root of ["", "/de"]) {
  journey(`the switcher has its place at every width on ${root || "English"} pages`, ["about", "feel"], async ({ page }) => {
    const faults: string[] = [];
    for (const address of [`${root}/about`, root || "/"]) {
      await open(page, address);
      for (const width of [320, 360, 390, 412, 768, 769, 1024, 1152, 1153, 1440]) {
        await page.setViewportSize({ width, height: 700 });
        await still(page);
        await switcher(page).click();
        faults.push(...(await page.evaluate(() => {
          const said: string[] = [];
          const things = [...document.querySelectorAll<HTMLElement>(".site-header :is(.site-name, search, nav a, summary, .door)")].filter((one) => one.checkVisibility());
          const boxes = things.map((one) => one.getBoundingClientRect());
          for (const [i, { left }] of boxes.entries()) if (i > 0 && left < boxes[i - 1]!.right - 0.5) said.push(`${things[i]!.textContent || things[i]!.ariaLabel} lies on what stands before it`);
          const wide = document.documentElement.clientWidth;
          for (const one of document.querySelectorAll(".languages summary, .languages a")) {
            const { left, right, top, bottom } = one.getBoundingClientRect();
            if (getComputedStyle(one, "::before").backgroundImage === "none") said.push(`${one.textContent || "The switcher"} has no flag`);
            if (left < 0 || right > wide || top < 0 || bottom > innerHeight) said.push(`${one.textContent || "The switcher"} isn't in sight`);
            if (right - left < 40 || bottom - top < 40) said.push(`${one.textContent || "The switcher"} is too small for a thumb`);
            const above = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
            if (!above || !one.contains(above)) said.push(`${one.textContent || "The switcher"} lies below ${above?.className}`);
          }
          return said;
        })).map((fault) => `At ${width} pixels on ${address}: ${fault}`));
        await switcher(page).click();
      }
    }
    fail(faults);
  });
}
