import { allWords } from "../support/planets.ts";
import { LANDS, ROUND_OF_WORDS } from "../../../app/word-planet/words.ts";
import { LOOK } from "../../../app/word-planet/groups.ts";
import { covers, expect, holdBack, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Who leaves the planet gives the graphics card back at once, and Firefox tells. The other two are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const globe = (page: Page) => page.getByRole("application", { name: "Planet of all games" });
const panel = (page: Page) => page.getByRole("region", { name: "Feel", exact: true });
const slot = (page: Page) => page.getByRole("button", { name: /^Feel(?:: |$)/ });
const chosen = (page: Page) => panel(page).getByRole("list", { name: "Chosen" }).getByRole("button");
const inPanel = (page: Page, text: string) => panel(page).locator(".words-list button").filter({ hasText: new RegExp(`^${text}\\b`) });
const podium = (page: Page) => page.locator(".podium [data-game]");
/** How many games the page says that it has. */
const countOf = async (page: Page) => Number((await page.locator(".charts-head output").textContent())!.replaceAll(/\D/g, ""));

/** Goes from the areas to a group, as somebody does who looks around. */
async function openGroup(page: Page, slug: string): Promise<string> {
  const at = ROUND_OF_WORDS.findIndex((word) => word.slug === slug);
  const land = LANDS.find(({ from, to }) => at >= from && at < to)!;
  if (!(await panel(page).isVisible())) await slot(page).click();
  // An area and one of its groups can have the same name.
  const group = panel(page).locator("ul").getByRole("button", { name: land.name, exact: true });
  if (!(await group.isVisible())) await panel(page).getByRole("heading").getByRole("button", { name: LOOK[land.area].name, exact: true }).click();
  // The groups travel to their place beside the words, and WebKit loses a press on what moves.
  await still(page);
  await group.click();
  await expect(group).toHaveAttribute("aria-current", "true");
  // So do the words.
  await still(page);
  return ROUND_OF_WORDS[at]!.text;
}
async function choose(page: Page, slug: string): Promise<void> {
  const text = await openGroup(page, slug);
  await inPanel(page, text).click();
  await expect(inPanel(page, text)).toHaveAttribute("aria-pressed", "true");
}

journey("words are chosen by looking and pressing, several at once, and each is gone with one press", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  const all = await countOf(page);
  await slot(page).click();
  await expect(panel(page).getByRole("heading"), "The areas come first, and no word is there yet").toHaveCount(new Set(LANDS.map(({ area }) => area)).size);
  await expect(panel(page).locator(".words-list")).toHaveCount(0);

  await choose(page, "farming");
  await expect(page).toHaveURL(/\/top-games\?words=farming$/);
  await shows(page, /farming/i);
  await still(page);
  const some = await countOf(page);
  expect(some).toBeLessThan(all);
  await expect(panel(page), "It stays open for the next one").toBeVisible();

  await panel(page).getByRole("button", { expanded: true }).click();
  const overlap = await panel(page).evaluate((region) => {
    const areas = region.querySelector(".words-areas")!;
    areas.scrollTop = areas.scrollHeight;
    const top = region.querySelector(".words-chosen")!.getBoundingClientRect().top;
    return [...areas.querySelectorAll("button")].filter((button) => button.getBoundingClientRect().bottom > top + 1).map((button) => button.textContent);
  });
  expect(overlap, "Even the last groups fit above the chosen words and game count").toEqual([]);

  const calm = await openGroup(page, "calm");
  const left = Number((await inPanel(page, calm).locator("small").textContent())!.replaceAll(/\D/g, ""));
  await inPanel(page, calm).click();
  await expect(page).toHaveURL(/\/top-games\?words=farming\+calm$/);
  await expect(chosen(page)).toHaveCount(2);
  await expect.poll(() => countOf(page), "As many as stood behind the word").toBe(left);

  // In the panel, among what is chosen, and in the title.
  await inPanel(page, calm).click();
  await expect(page).toHaveURL(/\/top-games\?words=farming$/);
  await inPanel(page, calm).click();
  await expect(chosen(page)).toHaveCount(2);
  await panel(page).getByRole("button", { name: "Without farming", exact: true }).click();
  await expect(page).toHaveURL(/\/top-games\?words=calm$/);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  const inTitle = page.getByRole("heading", { level: 1 }).getByRole("link");
  await expect(inTitle, "The answer has come").toHaveCount(1);
  await inTitle.click();
  await expect(page).toHaveURL(/\/top-games$/);
  await shows(page, "The best games");
  await expect.poll(() => countOf(page)).toBe(all);
});

journey("what is open stays with the line while the page goes by", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await slot(page).click();
  await still(page);
  const before = await panel(page).boundingBox();
  await page.evaluate(() => scrollTo({ top: 300, behavior: "instant" }));
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(300);
  expect(await panel(page).boundingBox()).toEqual(before);
});

journey("back and forward go through everything that was chosen", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await choose(page, "farming");
  await expect(page).toHaveURL(/words=farming$/);
  await page.keyboard.press("Escape");
  const year = page.getByRole("navigation", { name: "Years" }).getByRole("link").nth(1);
  const name = (await year.innerText()).trim();
  await year.click();
  await expect(page).toHaveURL(new RegExp(`from=${name}&to=${name}`));
  await shows(page, new RegExp(`of ${name}`));
  await expect(year).toHaveAttribute("aria-current", "true");
  const winner = await podium(page).first().getAttribute("data-game");
  await page.goBack();
  await expect(page).toHaveURL(/\/top-games\?words=farming$/);
  await expect(slot(page)).toHaveAccessibleName("Feel: farming");
  await page.goBack();
  await shows(page, "The best games");
  await expect(slot(page)).toHaveAccessibleName("Feel");
  await page.goForward();
  await page.goForward();
  await shows(page, new RegExp(`of ${name}`));
  await expect(podium(page).first()).toHaveAttribute("data-game", winner!);
});

journey("whoever chooses faster than the page follows loses nothing", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await openGroup(page, "calm");
  const words = panel(page).locator(".words-list button");
  await expect(words.first().locator("small")).toBeVisible();
  // One picture lies between them at most, and no answer.
  await words.evaluateAll((all) => {
    for (const word of all.slice(0, 2)) (word as HTMLElement).click();
  });
  await expect(chosen(page)).toHaveCount(2);
  await still(page);
  await expect(chosen(page)).toHaveCount(2);
  expect(new URL(page.url()).searchParams.get("words")!.split(" ")).toHaveLength(2);
});

journey("old addresses of the lists lead to the same games in Top games", ["games", "feel", "charts"], async ({ page }) => {
  for (const [old, now] of [
    ["/games?sort=best", "/top-games"],
    ["/games?sort=newest&genre=puzzle&side=critics", "/top-games?genre=puzzle&side=critics&sort=newest"],
    ["/games?genre=puzzle&page=2", "/top-games?genre=puzzle&page=2&sort=popular"],
    ["/feel?more=feel.tension&page=2", "/top-games?words=tension"],
    ["/feel/farming?page=2", "/top-games?words=farming"],
  ] as const) {
    await open(page, old);
    expect(new URL(page.url()).pathname + new URL(page.url()).search, old).toBe(now);
  }
  // What a planet shows stays there.
  await open(page, "/games?q=skerry");
  await expect(globe(page)).toBeVisible();
  await expect(page).toHaveURL(/\/games\?q=skerry$/);
  await open(page, "/feel?like=1&less=feel.fear");
  await shows(page, "Like Ashfall Keep, but less fear");
  await expect(allWords(page)).toBeVisible();
});

journey("whoever reads on gets the next games, and finds them again after a game's page", ["charts", "game"], async ({ page }) => {
  await open(page, "/top-games?sort=newest");
  const before = await covers(page).count();
  await page.getByRole("navigation", { name: "Order" }).getByRole("link", { name: "A to Z" }).press("Enter");
  await shows(page, "All games from A to Z");
  await still(page);
  await expect(async () => {
    await covers(page).last().scrollIntoViewIfNeeded();
    expect(await covers(page).count()).toBeGreaterThan(before);
  }).toPass();
  await still(page);
  const ids = await covers(page).evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.game));
  expect(new Set(ids).size, "None comes twice").toBe(ids.length);
  const last = covers(page).nth(before + 1);
  await last.scrollIntoViewIfNeeded();
  await still(page);
  const [id, down] = [await last.getAttribute("data-game"), await page.evaluate(() => scrollY)];
  await last.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/game\//);
  // The address changes before the page does.
  await expect(page.locator(".game-head")).toBeVisible();
  await still(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/top-games\?sort=name$/);
  await expect(page.locator(`.brick[data-game="${id}"]`)).toBeInViewport();
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - down)).toBeLessThan(40);
});

journey("a word that gives an ending away hides its covers, also that of a year, until somebody lifts the veil", ["charts"], async ({ page }) => {
  await open(page, "/top-games?words=twists");
  const veils = page.locator(".charts [data-game] .unveil");
  const eye = page.locator(".list-eye");
  await expect(eye).toHaveAccessibleName("Show spoilers");
  await expect(veils.first()).toBeVisible();
  const picker = page.getByRole("button", { name: "Pick one for me" });
  await expect(picker).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Years" }).locator("img")).toHaveCount(0);
  await eye.click();
  await expect(eye).toHaveAccessibleName("Hide spoilers");
  await expect(picker).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Years" }).locator("img").first()).toBeAttached();
});

test.describe("for somebody who has said something", () => {
  test.use({ said: { loved: [1], fine: [2], want: [12] } });

  journey("the games that somebody has played light up, and those that they only want don't", ["charts"], async ({ page }) => {
    await open(page, "/top-games");
    const lit = (id: number) => page.locator(`.charts [data-game="${id}"] > .corners[data-played]`);
    for (const id of [1, 2]) await expect(lit(id), `Game ${id}`).toBeAttached();
    await expect(page.locator('.charts [data-game="12"]')).toHaveCount(1);
    await expect(lit(12)).toHaveCount(0);
  });
});

for (const [width, height] of [[390, 844], [412, 915]] as const) {
  test.describe(`on a phone of ${width} by ${height}`, () => {
    test.use({ phone: true, viewport: { width, height } });

    journey(`on a phone of ${width} by ${height} words are chosen with a thumb, and nothing makes the page wider`, ["charts"], async ({ page }) => {
      await open(page, "/top-games");
      await slot(page).tap();
      // It opens empty and out of sight, and what it holds comes later. Without that there is nothing to measure.
      await expect(panel(page).getByRole("heading").first()).toBeVisible();
      await still(page);
      const { y, height: tall } = (await panel(page).boundingBox())!;
      expect(Math.round(y + tall), "It comes from below").toBe(height);
      const text = await openGroup(page, "farming");
      await inPanel(page, text).tap();
      await expect(page).toHaveURL(/words=farming$/);
      await expect(chosen(page)).toBeInViewport({ ratio: 1 });
      await still(page);
      expect(await page.evaluate(() => window.eyes.sideways())).toEqual([]);
      await chosen(page).tap();
      await expect(page).toHaveURL(/\/top-games$/);
      await page.keyboard.press("Escape");
      await expect(podium(page).first()).toBeInViewport({ ratio: 0.6 });
      await expect(page.getByRole("search", { name: "Filter the games" })).toBeInViewport({ ratio: 1 });
    });
  });
}

journey("opening a game takes precedence over an unfinished filter", ["charts", "game"], async ({ page }) => {
  await page.clock.install();
  const words = page.waitForResponse(/\/games\/words/);
  await open(page, "/top-games");
  const field = page.locator(".line-field input");
  await field.focus();
  await (await words).finished();
  await still(page);
  const release = await holdBack(page, /\/game\/.*\.data/);
  const leaving = page.waitForRequest(/\/game\/.*\.data/);
  await page.clock.pauseAt(Date.now() + 60_000);
  await field.fill("horror");
  await covers(page).first().getByRole("link").first().press("Enter");
  await leaving;
  await page.clock.runFor(1000);
  await release();
  await page.clock.resume();
  await expect(page).toHaveURL(/\/game\//);
});
