import { expect, holdBack, journey, open, type Page, shows, still } from "../support/test.ts";

const ASKS = "What do you feel like playing?";
const field = (page: Page) => page.getByRole("textbox", { name: /a feeling/i });

journey("an idea on the start page begins a sentence at once, and going back leads home", ["feel"], async ({ page }) => {
  await open(page, "/");
  const letGo = await holdBack(page, /\/feel\.data/);
  const idea = page.getByRole("list", { name: "Ideas" }).getByRole("button").first();
  const word = (await idea.innerText()).trim();
  await idea.click();
  // The line says it before the games are there.
  await expect(page.locator(".line-word .line-own")).toHaveText(new RegExp(word, "i"));
  await letGo();
  await expect(page).toHaveURL(/\/feel\?/);
  await still(page);
  await shows(page, new RegExp(word, "i"));
  await page.goBack();
  await shows(page, ASKS);
  await expect(page).toHaveURL(/\/$/);
});

journey("words typed on the start page lead to their games, and the sentence goes on there", ["feel"], async ({ page }) => {
  await open(page, "/");
  await field(page).pressSequentially("like skerry light but tension");
  await expect(page.getByRole("list", { name: "What this could be" }).getByRole("button").first()).toHaveText(/all of it/i);
  await expect(page, "What somebody types stands in no address").toHaveURL(/\/$/);
  await page.keyboard.press("Enter");
  await shows(page, "Like Skerry Light, but more tension");
  await expect(page).toHaveURL(/\/feel\?like=\d+&more=feel\.tension$/);
  await still(page);
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("less fear");
  await page.keyboard.press("Enter");
  await shows(page, "Like Skerry Light, but more tension and less fear");
  await expect(page).toHaveURL(/less=/);
  await still(page);
  await page.keyboard.press("Control+z");
  await shows(page, "Like Skerry Light, but more tension");
  await page.keyboard.press("Control+z");
  await shows(page, ASKS);
  await expect(page).toHaveURL(/\/$/);
});
