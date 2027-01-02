import { expect, journey, open, still } from "../support/test.ts";

journey("the first screen holds the game, my opinion and the start of Gameplay", ["game"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  for (const [width, height] of [[2387, 1961], [1440, 900], [1920, 1080], [2560, 1440], [3440, 1440]] as const) {
    await page.setViewportSize({ width, height });
    await still(page);
    const box = (selector: string) => page.locator(selector).first().evaluate((element) => {
      const { left, width: across, bottom, top } = element.getBoundingClientRect();
      return { left, width: across, bottom, top };
    });
    // The test catalog puts its own yellow notice above the site.
    const header = await box(".site-header");
    const bottom = header.top + height;
    const cover = await box(".game-cover .cover");
    expect(cover.width, `Cover at ${width} × ${height}`).toBeLessThanOrEqual(474);
    expect(cover.width).toBeLessThan(height / 2);
    for (const selector of [".game-words h1", ".game-score", ".game-words .elsewhere", ".page-signs"]) {
      expect((await box(selector)).bottom, `${selector} at ${width} × ${height}`).toBeLessThanOrEqual(bottom);
    }
    const invitation = await box("#traits .gp-dive");
    expect(invitation.top + 44, `Gameplay at ${width} × ${height}`).toBeLessThanOrEqual(bottom);
    expect(Math.abs(invitation.left - cover.left)).toBeLessThan(1);
    expect(Math.abs(header.left - cover.left)).toBeLessThan(1);
    expect(Math.abs((await box(".own-areas")).left - (await box(".game-words h1")).left)).toBeLessThan(1);
  }
});
