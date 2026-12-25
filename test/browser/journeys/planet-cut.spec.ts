import sharp from "sharp";
import { planetIsThere } from "../support/planets.ts";
import { expect, journey, open, type Page, test } from "../support/test.ts";

// The planet goes on down to the line. Chromium has cut it off there, and pieces of the list stood below the cut.

test.use({
  planet: true,
  viewport: { width: 1440, height: 900 },
  // It happened only where Chromium paints the page through ANGLE and Vulkan. This does so without a graphics card.
  launchOptions: [
    async ({ browserName, launchOptions }, use) =>
      use(browserName === "chromium" ? { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--enable-gpu", "--enable-gpu-rasterization", "--ignore-gpu-blocklist"] } : launchOptions),
    { scope: "worker" },
  ],
});
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const PAGES = [["/", "feel"], ["/games", "games"]] as const;
/** So much does a row differ from the one above it where something cuts the window. The sky, the wheel and its names stay below 4, and a cut was 9 and more. */
const CUT = 6;

/** The row that differs most from the one above it over the whole window, between the header and the line. */
async function edgeAbove(page: Page): Promise<{ row: number; differs: number }> {
  const line = (await page.locator(".on-planet > .line").boundingBox())!;
  const top = 90;
  const { data, info } = await sharp(await page.screenshot({ clip: { x: 0, y: top, width: 1440, height: Math.floor(line.y) - top - 2 } })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const wide = info.width * 3;
  const differs = (row: number) => {
    const all = Array.from({ length: info.width }, (_, x) => {
      const at = row * wide + x * 3;
      return [0, 1, 2].reduce((sum, color) => sum + Math.abs(data[at + color]! - data[at + color - wide]!), 0);
    });
    // A straight edge is one in nearly every column.
    return all.sort((a, b) => a - b)[Math.floor(all.length * 0.08)]!;
  };
  return Array.from({ length: info.height - 1 }, (_, n) => ({ row: top + n + 1, differs: differs(n + 1) })).reduce((most, one) => (one.differs > most.differs ? one : most));
}

/** How high the layers are that Chromium paints the page in. */
async function layersOf(page: Page): Promise<number[]> {
  const session = await page.context().newCDPSession(page);
  const layers = new Promise<number[]>((resolve) => session.on("LayerTree.layerTreeDidChange", (now) => now.layers && resolve(now.layers.filter((layer) => layer.drawsContent).map((layer) => layer.height))));
  await session.send("DOM.enable");
  await session.send("LayerTree.enable");
  const found = await layers;
  await session.detach();
  return found;
}

for (const [path, name] of PAGES) {
  journey(`the planet of ${path} goes on down to the line without an edge across the window`, [name], async ({ page, browserName }) => {
    await open(page, path);
    await planetIsThere(page);
    const { row, differs } = await edgeAbove(page);
    expect(differs, `A straight edge runs across the planet at ${row} pixels`).toBeLessThan(CUT);
    if (browserName !== "chromium") return;
    // The picture shows it only where the time is just right. It could happen because the list and its shadow on the planet were one layer.
    const [list, all] = await page.evaluate(() => [document.querySelector(".planet-list")!.getBoundingClientRect().height, document.documentElement.scrollHeight]);
    const heights = await layersOf(page);
    expect(heights.filter((height) => height > list! + 40 && height < all!), "What is painted with the list reaches out of it over the planet").toEqual([]);
  });
}
