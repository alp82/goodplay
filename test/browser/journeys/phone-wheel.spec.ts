import { allWords, height, planetIsThere, waits } from "../support/planets.ts";
import { expect, journey, open, type Page, still, test } from "../support/test.ts";

// On a phone the planet of words is one wheel that only comes nearer: areas, groups, words, one word, its wall.

test.use({ planet: true });
// Who leaves the planet gives the graphics card back at once, and Firefox tells. The other two are about covers there, see words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

/** How near each step is. */
const [WHOLE, FAN, WORDS, WORD, WALL] = [0, 3, 5, 6, 8];
const WAY_IN = [FAN, WORDS, WORD, WALL];
const WAY_OUT = [WORD, WORDS, FAN, WHOLE];

/** Goes there. On a slow computer the way may begin only a while after the hand has moved. */
const goesTo = (page: Page, step: number, why?: string) => expect.poll(() => height(page, "feel-planet"), why).toBeCloseTo(step, 2);
/** Waits so many milliseconds of the planet's own clock, which stands still while a slow computer draws. */
const lets = (page: Page, long: number) => page.evaluate((all) => new Promise<void>((done) => {
  let [last, left] = [performance.now(), all];
  const next = (now: number) => {
    [left, last] = [left - Math.min(45, now - last), now];
    if (left > 0) requestAnimationFrame(next);
    else done();
  };
  requestAnimationFrame(next);
}), long);
/** Goes there and is there. */
async function restsAt(page: Page, step: number): Promise<void> {
  await goesTo(page, step);
  await lets(page, 2800);
}
const told = async (page: Page) => (await page.locator(".word-planet output").textContent())!;
async function begins(page: Page, path = "/"): Promise<void> {
  await open(page, path);
  await planetIsThere(page);
}
/** Presses the area that lies at the right below. A swipe before the whole planet turns it. */
async function pressesArea(page: Page): Promise<void> {
  const { x, y, width, height: tall } = (await allWords(page).boundingBox())!;
  await page.touchscreen.tap(x + width * 0.56, y + tall * 0.55);
  await restsAt(page, FAN);
}
/** Goes with a thumb from one place to another, in parts of the planet's own window. */
async function goes(page: Page, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], { letsGo = true, steps = 6 } = {}): Promise<void> {
  const { x, y, width, height: tall } = (await allWords(page).boundingBox())!;
  await page.mouse.move(x + x1 * width, y + y1 * tall);
  await page.mouse.down();
  await page.mouse.move(x + x2 * width, y + y2 * tall, { steps });
  if (letsGo) await page.mouse.up();
}
/** Not through the middle: a word may have no game here, and then the page says so there. */
const NEARER = [[0.6, 0.3], [0.15, 0.31]] as const;
const FURTHER = [[0.3, 0.3], [0.75, 0.31]] as const;

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone a thumb goes from the whole planet to a wall step by step, and all the way back", ["feel"], async ({ page }) => {
    await begins(page);
    await restsAt(page, WHOLE);
    await pressesArea(page);
    for (const step of WAY_IN.slice(1)) {
      await goes(page, ...NEARER);
      await restsAt(page, step);
    }
    const word = (await waits(page).textContent())!;
    await expect(page).toHaveURL(new RegExp(`/feel/${word.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}$`));
    for (const step of WAY_OUT) {
      await goes(page, ...FURTHER);
      await restsAt(page, step);
      await expect(waits(page)).toHaveCount(step >= WORD ? 1 : 0);
    }
    await expect(page).toHaveURL("/");
  });

  journey("on a phone two swipes at once are two steps, and one the other way turns round at once", ["feel"], async ({ page }) => {
    await begins(page);
    await pressesArea(page);
    await goes(page, ...NEARER);
    await goes(page, ...NEARER);
    await restsAt(page, WORD);
    const word = (await waits(page).textContent())!;
    await goes(page, ...NEARER);
    await goes(page, ...FURTHER);
    await restsAt(page, WORD);
    await expect(waits(page)).toHaveText(word);
    // Whoever comes back before letting go has gone nowhere.
    await goes(page, NEARER[0], [0.35, 0.3], { letsGo: false });
    await page.mouse.move(NEARER[0][0] * 390, 270, { steps: 6 });
    await page.mouse.up();
    await restsAt(page, WORD);
    await expect(waits(page)).toHaveText(word);
  });

  journey("on a phone a thumb that goes along the marks at the edge comes to the words of another group", ["feel"], async ({ page }) => {
    await begins(page);
    const before = await told(page);
    await goes(page, [0.965, 0.3], [0.965, 0.7], { steps: 20 });
    await restsAt(page, WORDS);
    await expect.poll(() => told(page)).not.toBe(before);
    // On to a group further up, from where one is.
    const group = await told(page);
    await goes(page, [0.965, 0.7], [0.965, 0.35], { steps: 20 });
    await restsAt(page, WORDS);
    await expect.poll(() => told(page)).not.toBe(group);
  });

  journey("on a phone back works also while the page of a game is only just coming", ["feel", "game"], async ({ page }) => {
    await begins(page, "/feel/farming");
    const { x, y, width, height: tall } = (await allWords(page).boundingBox())!;
    await page.touchscreen.tap(x + width * 0.6, y + tall * 0.5);
    // As soon as the address is that of the game, which is before anybody sees it.
    await page.waitForFunction(() => location.pathname.startsWith("/game/") && (history.back(), true), undefined, { polling: 5 });
    await expect(page).toHaveURL(/\/feel\/farming$/);
    await expect(allWords(page)).toBeVisible();
    await planetIsThere(page);
    await expect(waits(page)).toHaveText("farming");
  });

  journey("on a phone back works also while the word has only just become the sentence", ["feel"], async ({ page }) => {
    await begins(page, "/feel/farming");
    await page.locator(".line-offered button").tap();
    await page.waitForFunction(() => location.search.includes("more=") && (history.back(), true), undefined, { polling: 5 });
    await expect(page).toHaveURL(/\/feel\/farming$/);
    await expect(allWords(page)).toBeVisible();
    await planetIsThere(page);
    await expect(waits(page)).toHaveText("farming");
    await restsAt(page, WORD);
  });

  journey("on a phone back leads from a game to the wall and the word where it was opened", ["feel", "game"], async ({ page }) => {
    await begins(page, "/feel/farming");
    await goes(page, ...NEARER);
    await restsAt(page, WALL);
    const { x, y, width, height: tall } = (await allWords(page).boundingBox())!;
    await page.touchscreen.tap(x + width * 0.45, y + tall * 0.45);
    await expect(page).toHaveURL(/\/game\//);
    await still(page);
    await page.goBack();
    await expect(page).toHaveURL(/\/feel\/farming$/);
    await expect(allWords(page)).toBeVisible();
    await planetIsThere(page);
    await restsAt(page, WALL);
    await expect(waits(page)).toHaveText("farming");
    await goes(page, ...FURTHER);
    await expect(waits(page), "It is still the same word").toHaveText("farming");
    await restsAt(page, WORD);
  });
});

test.describe("in a narrow window", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  /** One turn of a wheel, over the planet, but not where a word without games says so. */
  async function turns(page: Page, by: 1 | -1): Promise<void> {
    await page.mouse.move(200, 300);
    await page.mouse.wheel(0, by * -120);
  }

  journey("in a narrow window each turn of the wheel is one step, in and out again to where it began", ["feel"], async ({ page }) => {
    await begins(page);
    for (const step of WAY_IN) {
      await turns(page, 1);
      await restsAt(page, step);
    }
    const word = await waits(page).textContent();
    await turns(page, -1);
    await restsAt(page, WORD);
    await expect(waits(page)).toHaveText(word!);
    for (const step of WAY_OUT.slice(1)) {
      await turns(page, -1);
      await restsAt(page, step);
    }
  });

  journey("in a narrow window somebody can turn round on every way, and is where they were", ["feel"], async ({ page }) => {
    // A hint shows other groups for a moment, and this one reads their names.
    await page.addInitScript(() => localStorage.setItem("goodplay.hands", JSON.stringify({ did: ["words", "marks", "nearer", "further"], shown: {} })));
    await begins(page);
    for (const step of [WHOLE, ...WAY_IN.slice(0, -1)]) {
      await restsAt(page, step);
      const before = await told(page);
      await turns(page, 1);
      await lets(page, 400);
      await turns(page, -1);
      await goesTo(page, step, `Turned round on the way in from ${step}`);
      // Nobody can say which group the whole planet shows, because it turns by itself.
      if (step !== WHOLE) await expect.poll(() => told(page)).toBe(before);
      await turns(page, 1);
    }
  });

  journey("in a narrow window Shift and the wheel turn to other words, and nobody comes nearer", ["feel"], async ({ page }) => {
    await begins(page, "/feel/farming");
    await page.keyboard.down("Shift");
    for (let k = 0; k < 4; k += 1) await turns(page, -1);
    await page.keyboard.up("Shift");
    await restsAt(page, WORD);
    await expect(waits(page)).not.toHaveText("farming");
  });
});
