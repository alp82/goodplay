import { expect, journey, type Locator, open, type Page, shows, still, test } from "../support/test.ts";

const end = (page: Page) => page.getByRole("contentinfo");
/** Where the two lights meet, from the left and in percent. */
const seam = (page: Page) => page.locator(".two-lights").evaluate((lights) => Math.round(parseFloat(getComputedStyle(lights).getPropertyValue("--seam"))));

/** Our two links, by the name that a screen reader says. No test opens them. */
const OURS = [["Made by alperortac on X", "https://x.com/alperortac"], ["For films and series GoodWatch", "https://goodwatch.app/"]] as const;
/** How much of the ring around its sign is there, from 0 to 1. */
const ring = (link: Locator) => link.evaluate((element) => Number(getComputedStyle(element, "::after").opacity));
/** The script that moves the light comes when the end of the page is near. */
const lightIsThere = (page: Page) => expect.poll(() => ring(end(page).getByRole("link", { name: OURS[0][0] })), "The light has come").toBe(0);

async function pointAt(page: Page, part: number): Promise<void> {
  await end(page).scrollIntoViewIfNeeded();
  const { x, y, width, height } = (await end(page).boundingBox())!;
  await page.mouse.move(x + width * part, y + height / 2);
}

journey("the light at the end of a page follows the mouse, and the name leads to the start", ["games", "feel"], async ({ page }) => {
  await open(page, "/games?side=critics");
  expect(await seam(page)).toBe(50);
  await end(page).scrollIntoViewIfNeeded();
  await lightIsThere(page);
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
    await end(page).scrollIntoViewIfNeeded();
    await lightIsThere(page);
    await pointAt(page, 0.2);
    await expect.poll(() => end(page).evaluate((footer) => footer.style.getPropertyValue("--seam")), "The mouse was noticed").not.toBe("");
    expect(await seam(page)).toBe(50);
    const link = end(page).getByRole("link", { name: "GoodWatch" });
    await link.hover();
    expect(await ring(link), "The ring is there at once").toBe(1);
  });
});

journey("the end of a page leads to who made it and to GoodWatch, and each has a ring under a hand or with the focus", ["about"], async ({ page }) => {
  await open(page, "/about");
  await end(page).scrollIntoViewIfNeeded();
  await lightIsThere(page);
  for (const [name, address] of OURS) {
    const link = end(page).getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", address);
    const { width, height } = (await link.boundingBox())!;
    expect(Math.min(width, height), `${name} takes a thumb`).toBeGreaterThanOrEqual(44);
    await link.hover();
    await expect.poll(() => ring(link), `${name} under the mouse`).toBe(1);
    await page.mouse.move(5, 5);
    await expect.poll(() => ring(link), `${name} without it`).toBe(0);
    await link.focus();
    await page.keyboard.press("Shift");
    await expect.poll(() => ring(link), `${name} with the focus`).toBe(1);
  }
});

journey("the links at the end of a page are there when its light doesn't come", ["about"], async ({ page, trouble }) => {
  // Only that it doesn't arrive. A script that breaks over it is a fault.
  trouble.expect(/^(?!A script breaks).*\/assets\/light-/, /^The console says: Failed to load resource/);
  let asked = 0;
  await page.route(/\/assets\/light-[^/]*\.(js|css)/, (route) => ((asked += 1), route.abort("connectionreset")));
  await open(page, "/about");
  await end(page).scrollIntoViewIfNeeded();
  await expect.poll(() => asked, "The page wanted the light").toBeGreaterThan(0);
  for (const [name, address] of OURS) await expect(end(page).getByRole("link", { name, exact: true })).toHaveAttribute("href", address);
  await still(page);
});

for (const [address, other] of [["/top-games", "Deutsch"], ["/de/top-games", "English"]] as const) {
  journey(`the row below a planet at ${address} has "${other}", and our two links where they fit beside the credits`, ["charts"], async ({ page }) => {
    await open(page, address);
    const row = page.locator(".credits");
    for (const width of [320, 390, 479, 480, 561, 760, 761, 960, 961, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await still(page);
      await expect(row.getByRole("link", { name: other, exact: true })).toBeVisible();
      const boxes = await Promise.all((await row.locator("a:visible").all()).map(async (link) => (await link.boundingBox())!));
      expect(boxes.length, `Links at ${width}`).toBe(width < 480 ? 7 : 9);
      expect(boxes[0]!.x, `The first at ${width}`).toBeGreaterThanOrEqual(0);
      expect(boxes.at(-1)!.x + boxes.at(-1)!.width, `The last at ${width}`).toBeLessThanOrEqual(width);
      for (const [i, box] of boxes.slice(1).entries()) expect(box.x - boxes[i]!.x - boxes[i]!.width, `Between two at ${width}`).toBeGreaterThanOrEqual(-0.1);
    }
  });
}

journey("the row below a planet leads to the other language with what was just chosen, and back", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  const row = page.locator(".credits");
  await page.getByRole("link", { name: "Newest", exact: true }).click();
  await expect(page).toHaveURL(/\/top-games\?sort=newest$/);
  await row.getByRole("link", { name: "Deutsch", exact: true }).click();
  await expect(page).toHaveURL(/\/de\/top-games\?sort=newest$/);
  await row.getByRole("link", { name: "English", exact: true }).click();
  await expect(page).toHaveURL(/[^e]\/top-games\?sort=newest$/);
});

journey("our two links below a planet open a new tab", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  const row = page.locator(".credits");
  await expect(row.getByRole("link", { name: "alperortac on X", exact: true })).toHaveAttribute("href", OURS[0][1]);
  await expect(row.getByRole("link", { name: "GoodWatch", exact: true })).toHaveAttribute("href", OURS[1][1]);
  for (const [, address] of OURS) {
    for (const link of await page.locator(`a[href="${address}"]`).all()) await expect(link, "It opens a new tab").toHaveAttribute("target", "_blank");
  }
});
