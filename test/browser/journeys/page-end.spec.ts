import { expect, journey, open, type Page, shows, test } from "../support/test.ts";

const end = (page: Page) => page.getByRole("contentinfo");
/** Where the two lights meet, from the left and in percent. */
const seam = (page: Page) => page.locator(".two-lights").evaluate((lights) => Math.round(parseFloat(getComputedStyle(lights).getPropertyValue("--seam"))));

async function pointAt(page: Page, part: number): Promise<void> {
  await end(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await end(page).boundingBox())!;
  await page.mouse.move(x + width * part, y + height / 2);
}

journey("the light at the end of a page follows the mouse, and the name leads to the start", ["games", "start"], async ({ page }) => {
  await open(page, "/games?side=critics");
  expect(await seam(page)).toBe(50);
  await pointAt(page, 0.2);
  await expect.poll(() => seam(page), "The seam comes to the mouse").toBe(20);
  await page.mouse.move(5, 5);
  await expect.poll(() => seam(page), "It goes back to the middle").toBe(50);
  await end(page).getByRole("link", { name: "GoodPlay" }).click();
  await shows(page, "What do you feel like playing?");
  await expect(page).toHaveURL(/\/\?side=critics$/);
});

test.describe(() => {
  test.use({ phone: true });

  journey("a phone shows the whole controller at the end of a page, and loads no other picture", ["about"], async ({ page }) => {
    const loaded: string[] = [];
    page.on("request", (request) => loaded.push(...(/(close|whole)[^/]*\.webp/.exec(request.url())?.slice(1) ?? [])));
    await open(page, "/about");
    await end(page).scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator(".two-lights .whole").evaluate((picture: HTMLImageElement) => picture.naturalWidth), "The picture is there").toBeGreaterThan(0);
    expect(loaded).toEqual(["whole"]);
  });
});

test.describe(() => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("whoever wants less motion sees the light at the end of a page stand still", ["about"], async ({ page }) => {
    await open(page, "/about");
    await pointAt(page, 0.2);
    await expect.poll(() => end(page).evaluate((footer) => footer.style.getPropertyValue("--seam")), "The mouse was noticed").not.toBe("");
    expect(await seam(page)).toBe(50);
  });
});
