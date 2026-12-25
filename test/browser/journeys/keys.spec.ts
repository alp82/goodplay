import { allWords, farDown, waits } from "../support/planets.ts";
import { expect, journey, open, type Page, still, test } from "../support/test.ts";

// The keys that scroll a page do so on both planets, too. Each of them is pressed once: one that does nothing was swallowed by the page.

test.use({
  planet: true,
  // Chromium glides after a key, and forgets the glide when the first picture of it takes longer than the whole glide: on a busy computer
  // without a graphics card that happens to every second one, with no planet at fault. Without glides a key moves the page at once, or never.
  launchOptions: [
    async ({ browserName, launchOptions }, use) => use(browserName === "chromium" ? { ...launchOptions, args: [...(launchOptions.args ?? []), "--disable-smooth-scrolling"] } : launchOptions),
    { scope: "worker" },
  ],
});
// Who leaves the planet gives the graphics card back at once, and Firefox tells. The other two are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

async function press(page: Page, key: string, moved: (far: number) => boolean): Promise<void> {
  await page.keyboard.press(key);
  await expect.poll(async () => moved(await farDown(page)), { message: `${key} scrolls the page` }).toBe(true);
}

journey("what scrolls a page scrolls below the planet of words, too", ["feel"], async ({ page }) => {
  await open(page, "/");
  await allWords(page).focus();
  for (const key of ["PageDown", "End", "ArrowDown"]) {
    await press(page, key, (far) => far > 20);
    await still(page);
    const before = await farDown(page);
    // The space bar throws no die that nobody sees
    if (key !== "End") await press(page, "Space", (far) => far > before);
    await press(page, "Home", (far) => far === 0);
    await still(page);
  }
  await expect(page).toHaveURL("/");
  await expect(waits(page)).toHaveCount(0);
});

journey("whoever reads in the list below the planet stays there", ["games"], async ({ page }) => {
  await open(page, "/games");
  await page.getByRole("application", { name: "Planet of all games" }).focus();
  await page.evaluate(() => scrollTo({ top: 700, behavior: "instant" }));
  await still(page);
  await press(page, "ArrowDown", (far) => far > 700);
});
