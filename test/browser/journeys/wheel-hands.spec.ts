import sharp from "sharp";
import { allWords, height as nearness, left as count, planetIsThere, waits } from "../support/planets.ts";
import { expect, journey, type Locator, open, type Page, still, test } from "../support/test.ts";

// What a hand gets back from the planet of words: light on the lane under it, and arrows beside a wall of games.

// In half as many pixels a slow computer draws the planet more than twice as fast, see phone-wheel.spec.ts.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const arrow = (page: Page, side: "left" | "right"): Locator => page.getByRole("button", { name: `Games to the ${side}` });
/** How many columns the wall is from where it began. The planet keeps that for whoever comes back. */
const rolled = (page: Page) => page.evaluate(() => {
  dispatchEvent(new PageTransitionEvent("pagehide"));
  return (JSON.parse(sessionStorage.getItem("feel-planet")!) as { place: { rolled: number } }).place.rolled;
});
/** Waits until the wall stands, and gives where. */
async function rests(page: Page): Promise<number> {
  let [before, now] = [NaN, NaN];
  await expect.poll(async () => {
    [before, now] = [now, await rolled(page)];
    return now === before;
  }, { message: "The wall comes to rest", intervals: [300] }).toBe(true);
  return now;
}
/** Before the wall of a word that has many games. */
async function beginsAtWall(page: Page): Promise<void> {
  await open(page, "/feel/farming");
  await planetIsThere(page);
  await allWords(page).focus();
  await page.keyboard.press("ArrowUp");
  await expect(arrow(page, "right")).toBeVisible();
  await expect(arrow(page, "left")).toBeVisible();
  await still(page);
}
/** Puts the mouse on an arrow and keeps it down. */
async function holds(page: Page, side: "left" | "right"): Promise<void> {
  const { x, y, width, height } = (await arrow(page, side).boundingBox())!;
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
}
/** Holds the mouse on the wall itself, where it lies in the middle of the window. */
async function grabs(page: Page): Promise<void> {
  await page.mouse.move(690, 300);
  await page.mouse.down();
}

test.describe("where nothing moves by itself", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("the lane under the mouse gets lighter, and nothing gets darker for that", ["feel"], async ({ page }) => {
    await open(page, "/");
    await planetIsThere(page);
    const [head, line] = [(await page.locator("header").first().boundingBox())!, (await page.locator(".line").boundingBox())!];
    const [top, bottom] = [head.y + head.height, line.y];
    const [cx, cy, r] = [683, (top + bottom) / 2, ((bottom - top) / 2) * 0.8];
    /** How bright each piece of the ring with the covers is. The name in its middle is another one for each lane. */
    const looks = async (): Promise<number[]> => {
      const { data, info } = await sharp(await page.screenshot({ clip: { x: cx - r, y: cy - r, width: 2 * r, height: 2 * r } })).greyscale().raw().toBuffer({ resolveWithObject: true });
      const pieces = Array.from({ length: 72 }, () => ({ sum: 0, many: 0 }));
      for (let y = 0; y < info.height; y += 1) {
        for (let x = 0; x < info.width; x += 1) {
          const [dx, dy] = [x - info.width / 2, y - info.height / 2];
          const far = Math.hypot(dx, dy) / (info.width / 2);
          if (far < 0.6 || far > 0.95) continue;
          const piece = pieces[Math.floor(((Math.atan2(dy, dx) / Math.PI + 1) / 2) * 71.999)]!;
          piece.sum += data[(y * info.width + x) * info.channels]!;
          piece.many += 1;
        }
      }
      return pieces.map(({ sum, many }) => sum / many);
    };
    const away = () => page.mouse.move(8, top + 8);
    /** Covers still come while it looks, and each makes its place lighter or darker for good. So what a hand does is only what is there neither before nor after it. */
    for (const begin of [0.5, 2.6, 4.6]) {
      // Between two areas there is no lane, so the next try is a little further around.
      let turn = begin - 0.15;
      await expect(async () => {
        turn += 0.15;
        await away();
        await still(page);
        const before = await looks();
        await page.mouse.move(cx + Math.cos(turn) * r * 0.8, cy + Math.sin(turn) * r * 0.8, { steps: 3 });
        let now = before;
        await expect.poll(async () => {
          now = await looks();
          return Math.max(...now.map((light, k) => light - before[k]!));
        }, { message: "Its lane has more light", timeout: 4_000 }).toBeGreaterThan(4);
        await away();
        await expect.poll(async () => {
          const after = await looks();
          expect(Math.min(...now.map((light, k) => light - Math.min(before[k]!, after[k]!))), "No other lane has less").toBeGreaterThan(-1.5);
          return Math.max(...now.map((light, k) => light - Math.max(before[k]!, after[k]!)));
        }, { message: "The light goes with the mouse", timeout: 5_000 }).toBeGreaterThan(4);
      }).toPass({ timeout: 28_000 });
    }
  });

  journey("an arrow of the wall leads on in one step", ["feel"], async ({ page }) => {
    await beginsAtWall(page);
    await arrow(page, "right").click();
    expect(await rolled(page)).toBeGreaterThanOrEqual(2);
  });
});

journey("an arrow of the wall leads on to more games, and the other one back, also with the keyboard", ["feel"], async ({ page }) => {
  await beginsAtWall(page);
  const start = await rests(page);
  await arrow(page, "right").click();
  const further = await rests(page);
  expect(further - start, "As far as a flick").toBeGreaterThanOrEqual(2);
  await arrow(page, "left").click();
  expect(await rests(page)).toBe(start);
  await arrow(page, "right").focus();
  await page.keyboard.press("Enter");
  expect(await rests(page)).toBe(further);
});

journey("an arrow that is held rolls the wall faster and faster, and lets it run out", ["feel"], async ({ page }) => {
  await beginsAtWall(page);
  const start = await rests(page);
  const seen = await page.evaluateHandle(() => {
    const all: { now: number; at: number }[] = [];
    let [last, passed] = [performance.now(), 0];
    const look = (now: number) => {
      // The wheel's own clock goes on by this much for each picture at most, however long a slow computer draws it.
      passed += Math.min(60, now - last);
      last = now;
      dispatchEvent(new PageTransitionEvent("pagehide"));
      const { place } = JSON.parse(sessionStorage.getItem("feel-planet")!) as { place: { rolled: number } };
      all.push({ now: passed, at: place.rolled });
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    return all;
  });
  await holds(page, "right");
  await expect.poll(() => rolled(page), { message: "It rolls for as long as it is held", timeout: 30_000 }).toBeGreaterThan(start + 15);
  const all = await seen.jsonValue();
  await page.mouse.up();
  /** How long it took from one place to another. */
  const takes = (from: number, to: number) => all.find(({ at }) => at >= start + to)!.now - all.findLast(({ at }) => at <= start + from)!.now;
  expect(takes(0.5, 6), "The first games take longer than as many later ones").toBeGreaterThan(1.5 * takes(9.5, 15));
  expect(await rests(page), "It doesn't stop dead").toBeGreaterThan(start + 16);
});

journey("a hand on the wall takes it over from an arrow at once", ["feel"], async ({ page }) => {
  await beginsAtWall(page);
  await holds(page, "right");
  await expect.poll(() => rolled(page), { timeout: 20_000 }).toBeGreaterThan(5);
  await page.mouse.up();
  await grabs(page);
  const held = await rolled(page);
  await still(page);
  expect(Math.abs((await rolled(page)) - held), "It stays under the hand").toBeLessThan(0.05);
  await page.mouse.move(890, 300, { steps: 8 });
  expect(await rolled(page), "And goes where the hand goes").toBeLessThan(held - 0.5);
  await page.mouse.up();
});

journey("a key takes the wall over from an arrow that is still held", ["feel"], async ({ page }) => {
  await beginsAtWall(page);
  await holds(page, "right");
  await expect.poll(() => rolled(page), { timeout: 20_000 }).toBeGreaterThan(3);
  await page.keyboard.press("ArrowLeft");
  await rests(page);
  await page.mouse.up();
});

test.describe("before a short list", () => {
  test.use({ viewport: { width: 1100, height: 900 } });

  journey("where the games end the arrow there goes quiet, and the other one leads to the other end", ["feel"], async ({ page }) => {
    // Eleven columns, of which the window shows fewer.
    await page.route("**/planet/words/wall/**", async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: ((await response.json()) as unknown[]).slice(0, 33) });
    });
    await open(page, "/feel/farming/coziness");
    await planetIsThere(page);
    const isQuiet = (side: "left" | "right", is: boolean) => expect(arrow(page, side)).toHaveAttribute("aria-disabled", String(is), { timeout: 30_000 });
    await isQuiet("right", false);
    await holds(page, "right");
    await isQuiet("right", true);
    await isQuiet("left", false);
    await page.mouse.up();
    await holds(page, "left");
    await isQuiet("left", true);
    await isQuiet("right", false);
    await page.mouse.up();
  });

  journey("where the sentence needs two rows, no arrow lies half below it", ["feel"], async ({ page }) => {
    // In a higher window both have room.
    await page.setViewportSize({ width: 1100, height: 560 });
    // They have few games in common, and an arrow is only where there are more than one sees.
    await page.route("**/planet/words/wall/**", async (route) => {
      const response = await route.fetch();
      const games = (await response.json()) as { id: number }[];
      await route.fulfill({ response, json: Array.from({ length: 60 }, (_, at) => ({ ...games[at % games.length]!, id: 900_000 + at, place: null })) });
    });
    await open(page, "/feel/a-second-game-inside/knowledge-that-opens-doors");
    await planetIsThere(page);
    await expect(waits(page)).toHaveCount(2);
    const high = async () => (await page.locator(".line").boundingBox())!.height;
    const two = await high();
    await expect(arrow(page, "right")).toBeHidden();
    await expect(arrow(page, "left")).toBeHidden();
    await page.setViewportSize({ width: 1700, height: 560 });
    await expect(arrow(page, "right")).toBeVisible();
    await expect(arrow(page, "left")).toBeVisible();
    expect(await high(), "It has one row there").toBeLessThan(two);
  });
});

test.describe("in a narrow window, where the sentence needs two rows", () => {
  test.use({ viewport: { width: 1024, height: 768 } });
  /** What the planet says is in its middle. */
  const middle = (page: Page) => page.locator(".word-planet output");
  /** Where the line begins, which has two rows. */
  async function lineAt(page: Page): Promise<number> {
    const { y, height: high } = (await page.locator(".line").boundingBox())!;
    expect(high, "It has two rows").toBeGreaterThan(80);
    return y;
  }

  journey("the die and the eye lie above it before a wall, and both can be pressed", ["feel"], async ({ page }) => {
    await open(page, "/feel/twists/knowledge-that-opens-doors");
    await planetIsThere(page);
    await expect(waits(page)).toHaveCount(2);
    const eye = page.getByRole("button", { name: /spoilers$/ });
    await expect(eye).toBeVisible();
    await still(page);
    const [line, { x, y, width, height: high }] = [await lineAt(page), (await eye.boundingBox())!];
    expect(y + high).toBeLessThanOrEqual(line + 1);
    await eye.click();
    await expect(eye).toHaveAccessibleName("Hide spoilers");
    // The die is the next thing to the left.
    await page.mouse.click(x + width / 2 - 40, y + high / 2);
    await expect(waits(page), "It brings the wall of one other word").toHaveCount(1);
  });

  journey("the die lies above it before the columns, and turns them", ["feel"], async ({ page }) => {
    await open(page, "/feel/twists/knowledge-that-opens-doors");
    await planetIsThere(page);
    await allWords(page).focus();
    await page.keyboard.press("ArrowDown");
    expect(await nearness(page, "feel-planet")).toBe(3);
    await expect(page).toHaveURL("/");
    const [line, before] = [await lineAt(page), await middle(page).textContent()];
    // It is on its way to the middle for as long as the wall goes back into its moon, and words come past there.
    let times = 0;
    await expect.poll(async () => {
      await page.mouse.move(511, line - 26);
      await page.mouse.move(512, line - 26);
      times = (await allWords(page).evaluate((planet) => planet.style.cursor)) === "pointer" ? times + 1 : 0;
      return times;
    }, { message: "The die is there", intervals: [300] }).toBeGreaterThan(4);
    await page.mouse.down();
    await page.mouse.up();
    await expect(middle(page)).not.toHaveText(before!);
    expect(await nearness(page, "feel-planet"), "A word there would have led nearer").toBe(3);
  });
});

journey("the line counts the covers on the wall, for two words and with a year", ["feel"], async ({ page }) => {
  const games: number[] = [];
  page.on("response", async (response) => {
    if (response.url().includes("/planet/words/wall/") && response.url().includes(",")) games.push(((await response.json()) as unknown[]).length);
  });
  for (const search of ["", "?from=2015"]) {
    await open(page, `/feel/farming/coziness${search}`);
    await planetIsThere(page);
    await expect.poll(() => games.length).toBeGreaterThan(0);
    await expect(count(page)).toHaveText(new RegExp(`^${games.at(-1)} games?$`));
    games.length = 0;
  }
});
