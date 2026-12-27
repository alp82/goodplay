import { height, planetIsThere } from "../support/planets.ts";
import { expect, journey, open, test } from "../support/test.ts";

// In half as many pixels a computer without a graphics card draws a planet much faster.
test.use({ planet: true, deviceScaleFactor: 0.5 });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/));

for (const { path, name, pages, planet, nearer } of [
  { path: "/", name: "the planet of words", pages: ["feel"], planet: "feel-planet", nearer: 1 },
  { path: "/games", name: "the planet of all games", pages: ["games"], planet: "planet", nearer: -1 },
] as const) {
  journey(`"+", "=" and "-" lead nearer to ${name} and away from it as soon as it is there, on every keyboard`, [...pages], async ({ page }) => {
    await open(page, path);
    await planetIsThere(page);
    expect(await page.evaluate(() => document.activeElement === document.body), "Nobody has gone anywhere yet").toBe(true);
    let before = await height(page, planet);
    // The first one is "+" where that needs Shift.
    for (const [key, way] of [["Shift+Equal", 1], ["Minus", -1], ["Equal", 1], ["NumpadSubtract", -1], ["NumpadAdd", 1]] as const) {
      await page.keyboard.press(key);
      await expect.poll(async () => ((await height(page, planet)) - before) * way * nearer, key).toBeGreaterThan(0.05);
      before = await height(page, planet);
    }
  });
}
