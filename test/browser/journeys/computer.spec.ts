import type { Request } from "@playwright/test";
import { expect, journey, open, type Page, test } from "../support/test.ts";

const geometry = (page: Page) => page.getByRole("dialog").evaluate((panel) =>
  [panel, ...panel.querySelectorAll("input, label, button:not([role=option]), svg, h2")].map((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return [x, y, width, height, element.scrollTop];
  }));

journey("changing parts keeps the panel still and the names in this browser", ["charts"], async ({ page }) => {
  await open(page, "/top-games");
  await page.context().addCookies([{ name: "unrelated", value: "private", url: page.url() }]);
  const posts: Request[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/computer/") && request.method() === "POST") posts.push(request);
  });
  await page.getByRole("button", { name: "Computer", exact: true }).click();
  await page.getByRole("button", { name: "Gaming PC", exact: true }).click();
  const graphics = page.getByRole("combobox", { name: /Graphics card/ });
  await expect(graphics).toBeVisible();
  const before = await geometry(page);
  await graphics.focus();
  await expect(page.getByRole("option", { selected: true })).toBeInViewport();
  expect(await geometry(page)).toEqual(before);
  await graphics.fill("1060");
  await expect(page.getByRole("group", { name: "GeForce GTX 10" })).toBeVisible();
  await graphics.press("ArrowDown");
  await graphics.press("Enter");
  await expect(graphics).toHaveValue(/1060/);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator(".podium").first()).toBeVisible();
  expect(posts.length).toBeGreaterThan(0);
  for (const request of posts) {
    expect(new URL(request.url()).search).toMatch(/^\?offset=\d+(&rest=1)?$/);
    expect(await request.headerValue("cookie")).toBeNull();
    expect(request.postDataJSON()).toEqual({ graphics: expect.any(Number), processor: expect.any(Number), memory: expect.any(Number) });
  }
  await page.reload();
  await page.getByRole("button", { name: /Change computer/ }).click();
  await expect(graphics).toHaveValue(/1060/);
  await page.getByRole("button", { name: "Forget computer" }).click();
  await expect(page.locator(".pc-open[data-picked]")).toHaveCount(0);
});

test.describe("on the planet", () => {
  test.use({ phone: true, planet: true });
  journey("a computer keeps the same planet and the bottom list opens above the field", ["games"], async ({ page }) => {
    await open(page, "/games?at=1");
    const canvas = page.getByRole("application", { name: "Planet of all games" });
    await expect(canvas).toBeVisible();
    const name = page.locator(".planet-plate > strong");
    await expect(name).toHaveText("Ashfall Keep");
    const layout = () => Promise.all([canvas, name, page.locator(".planet-plate .score"), page.locator(".line")].map((item) => item.boundingBox()));
    const initial = await layout();
    const planet = await canvas.elementHandle();
    await page.getByRole("button", { name: "Computer", exact: true }).tap();
    const answer = page.waitForResponse(/computer\/game\?id=1$/);
    await page.getByRole("button", { name: "Strong gaming PC" }).tap();
    const memory = page.getByRole("combobox", { name: "Memory" });
    const before = await geometry(page);
    await memory.tap();
    const list = page.getByRole("listbox");
    await expect(list).toBeInViewport({ ratio: 1 });
    expect(await list.evaluate((el) => el.getBoundingClientRect().bottom)).toBeLessThan(await memory.evaluate((el) => el.getBoundingClientRect().top));
    expect(await geometry(page)).toEqual(before);
    await page.getByRole("option", { selected: true }).tap();
    await page.getByRole("button", { name: "Done", exact: true }).tap();
    expect(await planet?.evaluate((el) => el.isConnected)).toBe(true);
    expect(await (await answer).json()).toBeNull();
    await expect(page.locator(".planet-plate > small")).toHaveCount(0);
    expect(await layout()).toEqual(initial);
  });
});
