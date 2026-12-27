import { anyMailbox, expect, fail, journey, open, type Page, signIn, still, test } from "../support/test.ts";

// Who leaves the planet gives the graphics card back at once, and Firefox tells.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/));

/** Everything in the line that can be chosen, in its order. */
const CHOICES = [".pc-open", "line-words", "line-kind", "line-platform", "line-years", "line-play", "line-age", "line-score"].map((one) => (one.startsWith(".") ? `.line-slots ${one}` : `.line-slots [popovertarget="${one}"]`));
const LONG = "/top-games?genre=role-playing-rpg&from=2015&to=2020";

/** The sign before a word is drawn by the styles, so only they know whether it is there. */
const signs = (page: Page, selector: string) => page.locator(selector).evaluateAll((things) => things.map((thing) => {
  const { maskImage, width, height } = getComputedStyle(thing, "::before");
  return { drawing: maskImage, isSeen: maskImage.startsWith("url(") && parseFloat(width) >= 14 && parseFloat(height) >= 14 };
}));

async function haveStrongComputer(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Strong gaming PC" }).click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".line-slot[data-on] > .pc-open")).toBeVisible();
  await still(page);
}

journey("each choice in the line has a sign of its own, and its name stays a word", ["charts", "games", "feel"], async ({ page }) => {
  for (const [address, choices] of [["/top-games", CHOICES], ["/games", CHOICES], ["/feel/farming", CHOICES.filter((one) => /pc-open|platform|years|play|age/.test(one))]] as const) {
    await open(page, address);
    const seen = await signs(page, choices.join());
    expect(seen.filter(({ isSeen }) => isSeen), address).toHaveLength(choices.length);
    expect(new Set(seen.map(({ drawing }) => drawing)).size, `${address}: no two are the same`).toBe(choices.length);
    for (const name of ["Platform", "Year", "With whom"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
});

/** What a window shows of the line on "Top games". */
const lineOf = (page: Page) => page.evaluate(() => {
  const line = document.querySelector(".line")!;
  const [field, slots] = [line.querySelector<HTMLInputElement>("input:not([type=hidden])")!, line.querySelector(".line-slots")!];
  const { font } = getComputedStyle(field);
  const pen = document.createElement("canvas").getContext("2d")!;
  pen.font = font;
  const { left, right, height } = line.getBoundingClientRect();
  return {
    // Browsers round a word by up to a pixel.
    lacks: Math.max(0, Math.floor(pen.measureText(field.placeholder).width - field.clientWidth - 1)),
    glides: slots.scrollWidth - slots.clientWidth,
    isInside: left >= 0 && right <= document.documentElement.clientWidth && document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    height,
  };
});

journey("three long choices leave the field its example, in one row", ["charts"], async ({ page }) => {
  await open(page, LONG);
  await haveStrongComputer(page);
  const faults: string[] = [];
  for (const width of [1000, 1001, 1280, 1440, 1900]) {
    await page.setViewportSize({ width, height: 900 });
    await still(page);
    const { lacks, glides, isInside, height } = await lineOf(page);
    if (lacks > 0) faults.push(`At ${width} pixels the example in the field lacks ${lacks} pixels`);
    if (!isInside) faults.push(`At ${width} pixels the line sticks out of the window`);
    if (width >= 1280 && glides > 1) faults.push(`At ${width} pixels ${glides} pixels of the choices are out of sight`);
    if (width > 1000 && height > 80) faults.push(`At ${width} pixels the line is ${height} pixels high, so it has a second row`);
  }
  fail(faults);
  // What is cut short on the screen is still said, and stands in the panel.
  await expect(page.getByRole("button", { name: "Kind: Role-playing (RPG)" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Change computer, Strong gaming PC" })).toBeVisible();
});

journey("the cross that lets go of everything lies on no choice", ["charts", "games", "feel"], async ({ page }) => {
  for (const [address, cross] of [["/top-games?from=2015", "Let go of everything"], ["/games?from=2015", "Let go of everything"], ["/feel?more=feel.tension&from=2015", "Start over"]] as const) {
    await open(page, address);
    for (const width of [390, 1000, 1001, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      await still(page);
      const all = (await page.locator(".line .line-all").boundingBox())!;
      const choices = (await page.locator(".line-slots").boundingBox())!;
      const isBeside = all.y + all.height <= choices.y + 2 || all.x >= choices.x + choices.width - 2;
      expect(isBeside, `"${cross}" of ${address} at ${width} pixels`).toBe(true);
    }
  }
});

journey("a choice leaves what stands behind it in its place", ["charts"], async ({ page }) => {
  const behind = [CHOICES[5]!, CHOICES[6]!];
  const places = () => Promise.all(behind.map(async (one) => Math.round((await page.locator(one).boundingBox())!.x)));
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, "/top-games");
  const before = await places();
  await page.getByRole("button", { name: "Year", exact: true }).click();
  await page.getByRole("region", { name: "Year" }).getByRole("button").nth(1).click();
  await expect(page).toHaveURL(/from=/);
  await still(page);
  for (const [at, x] of (await places()).entries()) expect(Math.abs(x - before[at]!)).toBeLessThanOrEqual(1);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test.describe(() => {
    test.use({ contextOptions: { reducedMotion } });
    journey(reducedMotion === "reduce" ? "with less motion the line is at once as it will be" : "what a choice moves aside glides there", ["charts"], async ({ page }) => {
      await page.addInitScript(() => {
        const glided: string[] = [];
        Object.assign(window, { glided });
        const { animate } = Element.prototype;
        Element.prototype.animate = function (...how) {
          if (this.matches(".line-slots > *")) glided.push(this.textContent!);
          return animate.apply(this, how);
        };
      });
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page, "/top-games");
      await page.getByRole("button", { name: "Year", exact: true }).click();
      await page.getByRole("region", { name: "Year" }).getByRole("button").nth(1).click();
      await expect(page).toHaveURL(/from=/);
      await still(page);
      const glided = await page.evaluate(() => (window as unknown as { glided: string[] }).glided.length);
      if (reducedMotion === "reduce") expect(glided).toBe(0);
      else expect(glided).toBeGreaterThan(0);
    });
  });
}

/** What is wrong with the places in the header, at a width. */
const faultsOfMenu = (page: Page) => page.evaluate(() => {
  const links = [...document.querySelectorAll(".site-header nav a")];
  const boxes = links.map((link) => ({ name: link.textContent!.trim(), box: link.getBoundingClientRect(), scroll: link.scrollWidth - link.clientWidth }));
  const [first] = boxes;
  return boxes.flatMap(({ name, box, scroll }, at) => [
    box.height < 44 && `${name} is ${box.height} pixels high`,
    Math.abs(box.top - first!.box.top) > 1 && `${name} stands in another row`,
    scroll > 1 && `${name} is wider than its place`,
    at > 0 && box.left < boxes[at - 1]!.box.right - 0.5 && `${name} lies on ${boxes[at - 1]!.name}`,
    (box.left < 0 || box.right > innerWidth) && `${name} is out of the window`,
  ].filter((fault) => fault !== false));
});

async function menuFits(page: Page, widths: number[]): Promise<void> {
  const faults: string[] = [];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 844 });
    await still(page);
    faults.push(...(await faultsOfMenu(page)).map((fault) => `At ${width} pixels: ${fault}`));
  }
  fail(faults);
  const places = page.locator(".site-header nav");
  for (const name of ["By feel", "All games", "Top games", "For you"]) await expect(places.getByRole("link", { name, exact: true })).toBeVisible();
  expect((await signs(page, ".site-header nav a:not(.nav-you)")).every(({ isSeen }) => isSeen), "Each place has its sign").toBe(true);
}

journey("each place in the header has a sign beside its word", ["about"], async ({ page }) => {
  await open(page, "/about");
  await menuFits(page, [930, 1024, 1025, 1280, 1900]);
});

test.describe("on a phone", () => {
  test.use({ phone: true });
  const PHONES = [320, 360, 390, 404];

  journey("on a phone the places are one row, each with its sign and its word, signed in or not", ["about", "sign-in"], async ({ page }) => {
    await open(page, "/about");
    await menuFits(page, PHONES);
    await open(page, "/sign-in");
    await signIn(page, anyMailbox());
    await open(page, "/about");
    await expect(page.getByRole("link", { name: "Your account" })).toBeVisible();
    await menuFits(page, PHONES);
  });

  journey("on a phone the choices go on at the right, and it shows", ["charts"], async ({ page }) => {
    await open(page, LONG);
    for (const width of PHONES) {
      await page.setViewportSize({ width, height: 844 });
      await still(page);
      const { glides, isInside } = await lineOf(page);
      expect(isInside, `At ${width} pixels`).toBe(true);
      expect(glides, `At ${width} pixels`).toBeGreaterThan(0);
      expect(await page.locator(".line-slots").evaluate((slots) => getComputedStyle(slots).maskImage), "They fade where they go on").toContain("linear-gradient");
    }
    for (const box of await page.locator(CHOICES.join()).evaluateAll((all) => all.map((one) => one.getBoundingClientRect().height))) expect(box).toBeGreaterThanOrEqual(44);
  });
});
