import { left } from "../support/planets.ts";
import { covers, expect, journey, open, type Page, shows, test } from "../support/test.ts";

// How old the youngest one is: the same choice in the line of both planets and of Top games.

const age = (page: Page) => page.getByRole("button", { name: /^Age/ });
const choice = (page: Page, years: number) => page.getByRole("button", { name: `For ${years}-year-olds` });
const count = async (page: Page) => Number((await left(page).locator("b").textContent())!.replace(/\D/g, ""));
async function choose(page: Page, years: number): Promise<void> {
  await age(page).click();
  await choice(page, years).click();
  await expect(page).toHaveURL(new RegExp(`[?&]age=${years}$`));
  await expect(age(page)).toHaveAccessibleName(`Age: Age ${years}`);
  await expect(age(page)).toHaveText(`Age ${years}`);
}

test.describe("on a planet", () => {
  test.use({ planet: true, deviceScaleFactor: 0.5 });
  test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

  for (const [address, route] of [["/games", "games"], ["/", "feel"]] as const) journey(`${address} keeps to an age, and lets go of it`, [route], async ({ page }) => {
    await open(page, address);
    const all = await count(page);
    await choose(page, 12);
    await expect.poll(() => count(page)).toBeLessThan(all);
    const older = await count(page);
    expect(older).toBeGreaterThan(0);
    await choose(page, 6);
    await expect.poll(() => count(page)).toBeLessThan(older);
    // It holds beside the other choices.
    const company = page.getByRole("button", { name: "With whom", exact: true });
    // The start page doesn't ask with whom.
    if (address === "/") {
      await expect(company).toHaveCount(0);
      await open(page, "/?play=alone&age=6");
    } else {
      await company.click();
      await page.getByRole("button", { name: /^Alone/ }).click();
    }
    await expect(page).toHaveURL(/play=alone&age=6$/);
    await page.getByRole("button", { name: "Without Age 6" }).click();
    await expect(page).toHaveURL(/\?play=alone$/);
    await expect(age(page)).toHaveText("Age");
  });
});

journey("Top games says the age in its title, and has a way back", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await choose(page, 12);
  await shows(page, "The best games for 12-year-olds");
  await page.goBack();
  await shows(page, "The best games");
  await expect(age(page)).toHaveText("Age");
});

test.describe("on a phone", () => {
  test.use({ phone: true });
  journey("the age is a tap away at the end of the row", ["charts"], async ({ page }) => {
    await open(page, "/top-games");
    await choose(page, 6);
    await shows(page, "The best games for 6-year-olds");
  });
});

test.describe("without scripts", () => {
  test.use({ javaScriptEnabled: false });
  test.beforeEach(({ trouble }) => trouble.expect(/\.js doesn't arrive: csp/));
  journey("the age is a list of the browser", ["games", "feel"], async ({ page }) => {
    for (const address of ["/games", "/feel?more=feel.calm"]) {
      await page.goto(address);
      await page.getByRole("combobox", { name: "Age" }).selectOption("12");
      await page.getByRole("button", { name: "Show games" }).first().click();
      await expect(page).toHaveURL(/age=12/);
      await expect(covers(page).first()).toBeVisible();
      await expect(page.getByRole("combobox", { name: "Age" })).toHaveValue("12");
    }
  });
});
