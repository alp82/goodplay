import { expect, journey, open, still } from "../support/test.ts";

for (const width of [1440, 360]) {
  journey(`critics' scores and names line up with or without a link at ${width}px`, ["game"], async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await open(page, "/game/30-hookline");
    const reviews = page.getByRole("region", { name: /Critics one by one/ });
    await reviews.scrollIntoViewIfNeeded();
    await still(page);

    const cells = await reviews.getByRole("listitem").evaluateAll((items) => items.map((item) => {
      // Measure the first line of text, independently of the link's hit area.
      const line = (selector: string) => {
        const range = document.createRange();
        range.selectNodeContents(item.querySelector(selector)!);
        const lines = range.getClientRects();
        return { top: lines[0]!.top - item.getBoundingClientRect().top, wraps: lines.length > 1 };
      };
      return { linked: !!item.querySelector("a"), score: line("strong"), name: line("span") };
    }));
    expect(cells.some((cell) => cell.linked)).toBe(true);
    expect(cells.some((cell) => !cell.linked)).toBe(true);
    if (width === 360) expect(cells.some((cell) => cell.name.wraps)).toBe(true);
    for (const what of ["score", "name"] as const) {
      const tops = cells.map((cell) => cell[what].top);
      expect(Math.max(...tops) - Math.min(...tops), `Every ${what} starts at the same height in its row`).toBeLessThan(1);
    }
  });
}
