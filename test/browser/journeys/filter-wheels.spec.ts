import { LANDS, ROUND_OF_WORDS } from "../../../app/word-planet/words.ts";
import { readWordFile } from "../../../core/word-planet/address.ts";
import { allWords, comeNearer, height, left, planetIsThere, waits } from "../support/planets.ts";
import { expect, journey, open, type Page, type Route, shows, still, test } from "../support/test.ts";

// The line at the bottom of By feel leaves only the games that fit on the planet of words, and only the words that still have any.

// In half as many pixels a slow computer draws the planet more than twice as fast, see phone-wheel.spec.ts.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const GROUPS = 3;
const told = (page: Page) => page.locator(".word-planet output");
/** Nothing stands there, and nobody comes to it. */
const isGone = (page: Page) => expect(page.locator(".word-planet[data-none]"));
/** Types a word and takes the first that fits. Gives how many games each word of the planet has then. */
async function say(page: Page, word: string): Promise<Uint16Array> {
  const answer = page.waitForResponse(/\/planet\/words\/only\?/);
  await page.getByRole("textbox", { name: /a feeling/i }).fill(word);
  await page.keyboard.press("Enter");
  return readWordFile(new Uint8Array(await (await answer).body()).buffer).counts;
}
const landsOf = (counts: Uint16Array) => LANDS.filter(({ from, to }) => counts.subarray(from, to).some((count) => count > 0)).map(({ name }) => name);

journey("a word typed before the groups leaves only those that have games, on the same level, and taking it back brings all", ["feel"], async ({ page }) => {
  await open(page, "/");
  await planetIsThere(page);
  await allWords(page).focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => height(page, "feel-planet")).toBe(GROUPS);
  const counts = await say(page, "farming");
  await expect(page).toHaveURL(/\/feel\?more=make\.farming$/);
  await shows(page, "Farming");
  const lands = landsOf(counts);
  expect(lands.length).toBeLessThan(LANDS.length);
  expect(await height(page, "feel-planet"), "It stays where it was").toBe(GROUPS);

  // Once around it, group by group.
  await allWords(page).focus();
  const seen = new Set<string>();
  for (let k = 0; k <= lands.length; k += 1) {
    const before = await told(page).textContent();
    seen.add(before!);
    await page.keyboard.press("ArrowRight");
    if (lands.length > 1) await expect(told(page)).not.toHaveText(before!);
  }
  const names = new Set(LANDS.map(({ name }) => name));
  if ([...seen].every((name) => names.has(name))) expect([...seen].toSorted()).toEqual(lands.toSorted());
  else expect([...seen].filter((text) => !ROUND_OF_WORDS.some((word) => word.text === text && counts[word.at]! > 0))).toEqual([]);

  await page.goBack();
  await expect(page).toHaveURL("/");
  expect(await height(page, "feel-planet")).toBe(GROUPS);
});

journey("a choice that empties the open word opens the closest one that still has games, and its address opens the same", ["feel"], async ({ page }) => {
  await open(page, "/feel/farming");
  await planetIsThere(page);
  const counts = await say(page, "fear");
  await expect(page).toHaveURL(/\?more=/);
  await expect(waits(page)).toHaveCount(1);
  expect(counts[ROUND_OF_WORDS.find(({ text }) => text === "farming")!.at], "None of these games has any farming").toBe(0);
  await expect(waits(page)).not.toHaveText("farming");
  const word = (await waits(page).textContent())!;
  const { at, slug } = ROUND_OF_WORDS.find(({ text }) => text === word)!;
  expect(counts[at]).toBeGreaterThan(0);
  await expect(page).toHaveURL(new RegExp(`/feel/${slug}\\?more=`));
  await expect(left(page), "The line counts what stands there").toHaveText(new RegExp(`^${counts[at]!.toLocaleString("en")}\\s*games?`));

  const [address, count] = [page.url(), (await left(page).textContent())!];
  await page.goBack();
  await expect(page).toHaveURL(/\/feel\/farming$/);
  await expect(waits(page)).toHaveText("farming");

  await open(page, address);
  await expect(waits(page)).toHaveText(word);
  await expect(left(page)).toHaveText(count);
});

journey("where nothing fits the planet goes, and is there again with one press on what was said last", ["feel"], async ({ page }) => {
  await open(page, "/feel?more=make.farming&more=feel.fear");
  await shows(page, "Farming and fear");
  await expect(left(page)).toHaveText(/^0\s*games/);
  await isGone(page).toHaveCount(1);
  await page.locator(".nothing").getByRole("button").click();
  await expect(page).toHaveURL(/\/feel\?more=make\.farming$/);
  await isGone(page).toHaveCount(0);
  await expect(allWords(page)).toBeVisible();
  await expect(left(page)).not.toHaveText(/^0\s*games/);
});

for (const [how, fails] of [["with an error", (route: Route) => route.fulfill({ status: 503 })], ["because nobody hears it", (route: Route) => route.abort("connectionrefused")]] as const) journey(`when the games of a choice don't come ${how}, those of before don't stay, and the choice is asked for again`, ["feel"], async ({ page, trouble }) => {
  trouble.expect(/planet\/words\/only|503|Failed to load|ERR_CONNECTION|NetworkError|access control|Failed to fetch|Load failed/i);
  await open(page, "/feel?more=make.farming");
  await planetIsThere(page);
  await isGone(page).toHaveCount(0);
  const ofTriumph = /\/planet\/words\/only\?.*triumph/;
  await page.route(ofTriumph, fails);
  await page.getByRole("textbox", { name: /a feeling/i }).fill("triumph");
  await page.keyboard.press("Enter");
  await shows(page, "Farming and triumph");
  await isGone(page).toHaveCount(1);

  await page.unroute(ofTriumph);
  const answer = page.waitForResponse(ofTriumph);
  await page.evaluate(() => dispatchEvent(new Event("online")));
  expect((await answer).status()).toBe(200);
  await isGone(page).toHaveCount(0);
  await expect(left(page)).toHaveText(/^\d+\s*games/);
  await still(page);
  // The wall of a word belongs to it as well.
  const wall = page.waitForResponse(/\/planet\/words\/wall\//);
  await comeNearer(page);
  expect(new URL((await wall).url()).searchParams.getAll("more")).toEqual(["make.farming", "feel.triumph"]);
});

journey("whoever wants less motion has the same words left", ["feel"], async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/feel/farming");
  await planetIsThere(page);
  const counts = await say(page, "calm");
  const { at } = ROUND_OF_WORDS.find(({ text }) => text === "farming")!;
  expect(counts[at]).toBeGreaterThan(0);
  await expect(waits(page)).toHaveText("farming");
  await expect(left(page)).toHaveText(new RegExp(`^${counts[at]!}\\s*games?`));
});

test.describe("with a finger", () => {
  test.use({ phone: true });
  journey("on a phone a word typed before an open one leaves that open, with fewer games", ["feel"], async ({ page }) => {
    await open(page, "/feel/farming");
    await planetIsThere(page);
    const before = await left(page).textContent();
    await say(page, "triumph");
    await expect(page).toHaveURL(/\/feel\/farming\?more=feel\.triumph$/);
    await expect(waits(page)).toHaveText("farming");
    await expect(left(page)).not.toHaveText(before!);
  });
});
