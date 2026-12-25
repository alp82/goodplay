import { LANDS, ROUND_OF_WORDS } from "../../../app/word-planet/words.ts";
import { LOOK } from "../../../app/word-planet/groups.ts";
import { allWords, comeNearer, door, waits } from "../support/planets.ts";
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
  await group.click();
  await expect(group).toHaveAttribute("aria-current", "true");
  return ROUND_OF_WORDS[at]!.text;
}
async function choose(page: Page, slug: string): Promise<void> {
  const text = await openGroup(page, slug);
  await inPanel(page, text).click();
  await expect(inPanel(page, text)).toHaveAttribute("aria-pressed", "true");
}

journey("words are chosen by looking and pressing, several at once, and each is gone with one press", ["charts"], async ({ page }) => {
  await open(page, "/charts");
  const all = await countOf(page);
  await slot(page).click();
  await expect(panel(page).getByRole("heading"), "The areas come first, and no word is there yet").toHaveCount(new Set(LANDS.map(({ area }) => area)).size);
  await expect(panel(page).locator(".words-list")).toHaveCount(0);

  await choose(page, "farming");
  await expect(page).toHaveURL(/\/charts\?words=farming$/);
  await shows(page, /farming/i);
  await still(page);
  const some = await countOf(page);
  expect(some).toBeLessThan(all);
  await expect(panel(page), "It stays open for the next one").toBeVisible();

  const calm = await openGroup(page, "calm");
  const left = Number((await inPanel(page, calm).locator("small").textContent())!.replaceAll(/\D/g, ""));
  await inPanel(page, calm).click();
  await expect(page).toHaveURL(/\/charts\?words=farming\+calm$/);
  await expect(chosen(page)).toHaveCount(2);
  await expect.poll(() => countOf(page), "As many as stood behind the word").toBe(left);

  // In the panel, among what is chosen, and in the title.
  await inPanel(page, calm).click();
  await expect(page).toHaveURL(/\/charts\?words=farming$/);
  await inPanel(page, calm).click();
  await expect(chosen(page)).toHaveCount(2);
  await panel(page).getByRole("button", { name: "Without farming", exact: true }).click();
  await expect(page).toHaveURL(/\/charts\?words=calm$/);
  await page.keyboard.press("Escape");
  await expect(panel(page)).toBeHidden();
  const inTitle = page.getByRole("heading", { level: 1 }).getByRole("link");
  await expect(inTitle, "The answer has come").toHaveCount(1);
  await inTitle.click();
  await expect(page).toHaveURL(/\/charts$/);
  await shows(page, "The best games");
  await expect.poll(() => countOf(page)).toBe(all);
});

journey("what is open stays with the line while the page goes by", ["charts"], async ({ page }) => {
  await open(page, "/charts");
  await slot(page).click();
  await still(page);
  const before = await panel(page).boundingBox();
  await page.evaluate(() => scrollTo({ top: 300, behavior: "instant" }));
  await still(page);
  expect(await page.evaluate(() => scrollY)).toBe(300);
  expect(await panel(page).boundingBox()).toEqual(before);
});

journey("the covers go back to the planet from where they hang", ["charts", "games"], async ({ page }) => {
  await open(page, "/games?words=farming");
  await door(page).click();
  await expect(podium(page).first()).toBeVisible();
  await still(page);
  const widest = Math.max(...(await covers(page).or(podium(page)).locator(".cover").evaluateAll((all) => all.map((cover) => cover.getBoundingClientRect().width))));
  // A slow browser draws few of its pictures, and the first one counts.
  await page.evaluate(() => {
    const seen = ((window as { flew?: number[] }).flew = []) as number[];
    new MutationObserver(() => seen.push(...[...document.querySelectorAll(".flock :is(img, canvas)")].map((bird) => bird.getBoundingClientRect().width))).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style"] });
  });
  await page.getByRole("link", { name: "Show these games on the planet" }).click();
  await expect(globe(page)).toBeVisible();
  const flew = () => page.evaluate(() => (window as { flew?: number[] }).flew!);
  await expect.poll(async () => (await flew()).length).toBeGreaterThan(0);
  await still(page);
  // Nearer to the eye it is a little larger on its way.
  expect(Math.max(...(await flew()))).toBeLessThan(widest * 1.35);
});

journey("whoever goes on before the planet is there takes no covers along", ["charts", "games", "for-you"], async ({ page }) => {
  await open(page, "/charts");
  const letGo = await holdBack(page, /\/start-[^/]+\.js/);
  await page.getByRole("link", { name: "All games", exact: true }).first().click();
  await expect(page).toHaveURL(/\/games$/);
  const flying = page.locator(".flock > *");
  await expect(flying).not.toHaveCount(0);
  await page.getByRole("link", { name: "For you" }).first().click();
  await expect(page).toHaveURL(/\/for-you$/);
  await expect(flying).toHaveCount(0);
  await letGo();
});

journey("back and forward go through everything that was chosen", ["charts"], async ({ page }) => {
  await open(page, "/charts");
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
  await expect(page).toHaveURL(/\/charts\?words=farming$/);
  await expect(slot(page)).toHaveAccessibleName("Feel: farming");
  await page.goBack();
  await shows(page, "The best games");
  await expect(slot(page)).toHaveAccessibleName("Feel");
  await page.goForward();
  await page.goForward();
  await shows(page, new RegExp(`of ${name}`));
  await expect(podium(page).first()).toHaveAttribute("data-game", winner!);
});

journey("what somebody has chosen goes along to the planet of all games and back", ["games", "charts"], async ({ page }) => {
  await open(page, "/games?genre=puzzle");
  const count = (await page.locator(".way-count b").textContent())!;
  await door(page).click();
  await expect(page).toHaveURL(/\/charts\?genre=puzzle$/);
  await shows(page, "The best puzzle games");
  expect(String(await countOf(page))).toBe(count);
  await still(page);
  await choose(page, "calm");
  await expect(page).toHaveURL(/words=calm/);
  await page.keyboard.press("Escape");
  await door(page).click();
  await expect(page).toHaveURL(/\/games\?genre=puzzle&words=calm$/);
  await expect(globe(page)).toBeVisible();
  await expect(slot(page)).toHaveAccessibleName("Feel: calm");
  await page.goBack();
  await expect(page).toHaveURL(/\/charts\?genre=puzzle&words=calm$/);
});

journey("a word that is open on the planet of words is chosen in Charts, and another one there opens on the planet", ["feel", "charts"], async ({ page }) => {
  await open(page, "/");
  const word = await comeNearer(page);
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
  const slug = new URL(page.url()).pathname.split("/").at(-1)!;
  await expect(door(page)).toHaveAttribute("href", `/charts?words=${slug}`);
  await door(page).click();
  await expect(page).toHaveURL(new RegExp(`/charts\\?words=${slug}$`));
  await expect(slot(page)).toHaveAccessibleName(`Feel: ${word}`);
  await still(page);
  await page.getByRole("button", { name: `Without ${word}`, exact: true }).click();
  await choose(page, "farming");
  await expect(page).toHaveURL(/words=farming$/);
  await page.keyboard.press("Escape");
  await door(page).click();
  await expect(page).toHaveURL(/\/feel\/farming$/);
  await expect(allWords(page)).toBeVisible();
  await expect(waits(page)).toHaveText("farming");
});

journey("whoever chooses faster than the page follows loses nothing", ["charts"], async ({ page }) => {
  await open(page, "/charts");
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

journey("old addresses of the lists lead to the same games in Charts", ["games", "feel", "charts"], async ({ page }) => {
  for (const [old, now] of [
    ["/games?sort=best", "/charts"],
    ["/games?sort=newest&genre=puzzle&side=critics", "/charts?genre=puzzle&side=critics&sort=newest"],
    ["/games?genre=puzzle&page=2", "/charts?genre=puzzle&page=2&sort=popular"],
    ["/feel?more=feel.tension&page=2", "/charts?words=tension"],
    ["/feel/farming?page=2", "/charts?words=farming"],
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
  await expect(globe(page)).toBeVisible();
});

journey("whoever reads on gets the next games, and finds them again after a game's page", ["charts", "game"], async ({ page }) => {
  await open(page, "/charts?sort=newest");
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
  await still(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/charts\?sort=name$/);
  await expect(page.locator(`.brick[data-game="${id}"]`)).toBeInViewport();
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - down)).toBeLessThan(40);
});

journey("a word that gives an ending away hides its covers, also that of a year, until somebody lifts the veil", ["charts"], async ({ page }) => {
  await open(page, "/charts?words=twists");
  const veils = page.locator(".charts [data-game] .unveil");
  const eye = page.locator(".list-eye");
  await expect(eye).toHaveAccessibleName("Show spoilers");
  await expect(veils.first()).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Years" }).locator("img")).toHaveCount(0);
  await eye.click();
  await expect(eye).toHaveAccessibleName("Hide spoilers");
  await expect(page.getByRole("navigation", { name: "Years" }).locator("img").first()).toBeAttached();
});

test.describe("for somebody who has said something", () => {
  test.use({ said: { loved: [1], fine: [2], want: [12] } });

  journey("the games that somebody has played light up, and those that they only want don't", ["charts"], async ({ page }) => {
    await open(page, "/charts");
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
      await open(page, "/charts");
      await slot(page).tap();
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
      await expect(page).toHaveURL(/\/charts$/);
      await page.keyboard.press("Escape");
      await expect(podium(page).first()).toBeInViewport({ ratio: 0.6 });
      await expect(door(page)).toBeInViewport({ ratio: 1 });
    });
  });
}
