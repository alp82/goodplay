import { allWords, filled, hasOnly, height, lets, planetIsThere, rolled, wallRests } from "../support/planets.ts";
import { expect, journey, open, type Page, still, test } from "../support/test.ts";

// The wall of a word goes round: after its last game the first one comes again, and there is never an empty sky.

// In half as many pixels a slow computer draws the planet more than twice as fast, see phone-wheel.spec.ts.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const WALL = 8;
const arrow = (page: Page, side: "left" | "right") => page.getByRole("button", { name: `Games to the ${side}` });
/** Before the wall of a word that has only so many games. */
async function beginsAtWall(page: Page, many: number): Promise<void> {
  await hasOnly(page, "farming", many);
  await open(page, "/feel/farming");
  await planetIsThere(page);
  await allWords(page).focus();
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => height(page, "feel-planet")).toBeCloseTo(WALL, 2);
  // That is where it goes. It takes so long to be there.
  await lets(page, 1500);
  await still(page);
}
/** The hand goes along the wall and lets go while it moves. */
async function flings(page: Page, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]): Promise<void> {
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move(x2, y2, { steps: 5 });
  await page.mouse.up();
}

test.describe("on a phone", () => {
  test.use({ phone: true });

  /** Between the page's head and the ground, left of the marks. */
  const SKY = { x: 14, y: 110, width: 330, height: 260 };
  /** With fifteen games these are five rows. A swipe goes on by almost two, and then it runs out. */
  const [ROWS, SWIPES] = [5, 10];

  journey("fifteen games go round and round under a thumb, both ways, and are always in sight", ["feel"], async ({ page }) => {
    await beginsAtWall(page, 15);
    const far = await page.evaluateHandle(() => {
      const way = { rows: 0 };
      let last = NaN;
      const look = () => {
        dispatchEvent(new PageTransitionEvent("pagehide"));
        const { place: { rolled: at } } = JSON.parse(sessionStorage.getItem("feel-planet")!) as { place: { rolled: number } };
        // Where it stands it counts from the first row again, and hasn't moved for that.
        const by = Number.isNaN(last) ? 0 : (at - last) % 5;
        way.rows += Math.min(Math.abs(by), 5 - Math.abs(by));
        last = at;
        requestAnimationFrame(look);
      };
      look();
      return way;
    });
    for (const [way, from, to] of [["up", 360, 110], ["down", 110, 360]] as const) {
      for (let swipe = 1; swipe <= SWIPES; swipe += 1) {
        await flings(page, [180, from], [184, to]);
        expect(await filled(page, SKY), `Games are in sight after ${swipe} swipes ${way}`).toBeGreaterThan(0.12);
      }
      expect(Math.abs(await wallRests(page)), "It stands at one of its rows, however often it went round").toBeLessThanOrEqual(ROWS / 2);
      expect(await filled(page, SKY), "And there they are when it stands").toBeGreaterThan(0.12);
    }
    expect((await far.jsonValue()).rows, "It went round several times").toBeGreaterThan(3 * ROWS);
  });

  journey("three games lie still in the middle, and a swipe leaves them there", ["feel"], async ({ page }) => {
    await beginsAtWall(page, 3);
    const middle = { x: 14, y: 160, width: 330, height: 180 };
    expect(await filled(page, middle)).toBeGreaterThan(0.12);
    await flings(page, [180, 360], [184, 110]);
    expect(await wallRests(page)).toBe(0);
    expect(await filled(page, middle)).toBeGreaterThan(0.12);
  });
});

test.describe("in a window", () => {
  test.use({ viewport: { width: 1100, height: 900 } });
  const SKY = { x: 60, y: 260, width: 980, height: 360 };

  journey("an arrow that is held leads round to the first games again, and the other one as well", ["feel"], async ({ page }) => {
    await beginsAtWall(page, 33);
    for (const side of ["right", "left"] as const) {
      const start = await wallRests(page);
      const { x, y, width, height: high } = (await arrow(page, side).boundingBox())!;
      await page.mouse.move(x + width / 2, y + high / 2);
      await page.mouse.down();
      // Eleven columns are one round.
      await expect.poll(async () => Math.abs((await rolled(page)) - start), { message: "It goes on past its end", timeout: 40_000 }).toBeGreaterThan(24);
      expect(await filled(page, SKY), "Games are in sight on the way").toBeGreaterThan(0.12);
      await page.mouse.up();
      expect(Math.abs(await wallRests(page))).toBeLessThanOrEqual(6);
      await expect(arrow(page, side), "There is always more to come").toBeVisible();
      expect(await filled(page, SKY)).toBeGreaterThan(0.12);
    }
  });

  journey("a wall that was rolled over its end is still there after a reload", ["feel"], async ({ page }) => {
    await beginsAtWall(page, 33);
    for (let k = 0; k < 13; k += 1) await page.keyboard.press("ArrowRight");
    const at = await wallRests(page);
    expect(at, "Two columns after a whole round").toBe(2);
    await page.reload();
    await planetIsThere(page);
    await expect.poll(() => rolled(page)).toBe(at);
    expect(await filled(page, SKY)).toBeGreaterThan(0.12);
  });

  journey("where all games are in sight there are no arrows, and a drag leaves them in the middle", ["feel"], async ({ page }) => {
    await beginsAtWall(page, 5);
    await expect(arrow(page, "right")).toBeHidden();
    await flings(page, [300, 450], [800, 455]);
    expect(await wallRests(page)).toBe(0);
    expect(await filled(page, { x: 380, y: 380, width: 340, height: 240 })).toBeGreaterThan(0.12);
  });
});
