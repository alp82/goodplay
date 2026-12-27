import sharp from "sharp";
import { height, lets, planetIsThere } from "../support/planets.ts";
import { expect, holdBack, journey, open, type Page, still, test } from "../support/test.ts";

// In half as many pixels a slow computer draws the planet more than twice as fast, see phone-wheel.spec.ts.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const sign = (page: Page) => page.locator(".nearer-sign");
/** Where the name in the middle of the planet stands. The sign has its place 66 pixels above that where names have 46, and is 42 high. */
async function middle(page: Page): Promise<{ x: number; y: number; high: number }> {
  await expect(sign(page)).toBeVisible();
  const { x, y, width, height: tall } = (await sign(page).boundingBox())!;
  return { x: x + width / 2, y: y + tall / 2 + (tall * 66) / 42, high: tall };
}
/** How light the lightest points of the name's place are, from 0 to 255. */
async function lightOf(page: Page, { x, y, high }: { x: number; y: number; high: number }): Promise<number> {
  const clip = { x: x - 1.6 * high, y: y - 0.45 * high, width: 3.2 * high, height: 0.9 * high };
  const data = await sharp(await page.screenshot({ clip })).greyscale().raw().toBuffer();
  return data.toSorted((a, b) => b - a)[Math.floor(data.length * 0.02)]!;
}

/** How far two pictures of the same place differ in each point, from 0 to 255. */
function differs(a: Buffer, b: Buffer): number {
  return a.reduce((sum, one, at) => sum + Math.abs(one - b[at]!), 0) / a.length;
}
/** Two pictures of a planet that stands never differ by more than 0.05. */
const STANDS = 0.3;
for (const [kind, size] of [["computer", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) journey(`on a ${kind} the whole planet stands still until somebody turns it`, ["feel"], async ({ page }) => {
  await page.setViewportSize(size);
  // Covers come one by one, with pauses that a busy computer makes longer, and each changes the picture. Without them every game is a tile in its own color at the same place.
  await holdBack(page, /\/planet\/covers/);
  await open(page, "/");
  await planetIsThere(page);
  const box = (await sign(page).boundingBox())!;
  // The sign is above the middle. A quarter of the planet above it are games, and neither a name nor the die. The first hint lights only the sign, and without a hand no other one follows.
  const far = size.width > 700 ? 200 : 85;
  const clip = { x: box.x + box.width / 2 - far / 2, y: box.y + box.height / 2 - far, width: far, height: far * 0.6 };
  const looks = async () => sharp(await page.screenshot({ clip })).greyscale().raw().toBuffer();
  // The last light settles.
  let before = await looks();
  await expect(async () => {
    await lets(page, 400);
    const now = await looks();
    const by = differs(before, now);
    before = now;
    expect(by, "It comes to stand").toBeLessThan(STANDS);
  }).toPass({ timeout: 20_000 });
  await lets(page, 3_000);
  expect(differs(before, await looks()), "Nobody has touched it").toBeLessThan(STANDS);
  expect(await sign(page).evaluate((own) => own.getAnimations({ subtree: true }).length), "The sign stands still, too").toBe(0);
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => differs(before, await looks()), "A key turns it").toBeGreaterThan(5);
});

journey("the name in the middle of the whole planet is there while a column has light, and goes with it", ["feel"], async ({ page }) => {
  await open(page, "/");
  await planetIsThere(page);
  const at = await middle(page);
  expect(await lightOf(page, at), "Nobody points at anything").toBeLessThan(60);
  // Between two areas there is no column, so the next try is a little further around.
  let aside = 0;
  await expect(async () => {
    await page.mouse.move(at.x + (aside += 0.6) * at.high, at.y - 4.6 * at.high);
    await expect.poll(() => lightOf(page, at), { timeout: 3_000 }).toBeGreaterThan(110);
  }).toPass();
  await page.mouse.move(at.x + 1.9 * at.high, at.y - 0.6 * at.high);
  await expect.poll(() => lightOf(page, at), "In the middle there is no column").toBeLessThan(60);
  // The keys light an area, and the name belongs to that.
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => lightOf(page, at)).toBeGreaterThan(110);
});

for (const [kind, size] of [["computer", { width: 1280, height: 900 }], ["phone", { width: 390, height: 844 }]] as const) journey(`on a ${kind} a sign shows how one comes nearer, until somebody has done it once`, ["feel"], async ({ page }) => {
  await page.setViewportSize(size);
  await open(page, "/");
  await planetIsThere(page);
  await expect(sign(page)).toBeVisible();
  await expect(sign(page)).toHaveCSS("pointer-events", "none");
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => height(page, "feel-planet")).toBeGreaterThan(1);
  await expect(sign(page)).toBeHidden();
  await page.keyboard.press("ArrowDown");
  await still(page);
  await expect(sign(page)).toBeHidden();
  await open(page, "/");
  await planetIsThere(page);
  await still(page);
  await expect(sign(page), "The browser remembers it").toBeHidden();
});
