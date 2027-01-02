import { expect, type Page } from "./test.ts";

export async function chooseDesign(page: Page, index: number) {
  const name = ["Tier board", "Cover grid", "Top list", "Horizon"][index]!;
  const menu = page.locator(".design-picker");
  const trigger = menu.locator("summary");
  await trigger.click();
  await menu.getByRole("button", { name, exact: true }).click();
  await expect(trigger).toHaveText(name);
  await expect(menu.locator(".list-actions")).toBeHidden();
}
