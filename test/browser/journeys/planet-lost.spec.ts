import sharp from "sharp";
import { planetIsThere } from "../support/planets.ts";
import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Here it is lost on purpose, and Firefox tells.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

/** Another one than the one that was lost. */
const next = (page: Page) => page.locator(".planet canvas:not([data-lost])");
type Card = Window & { givesBack?: () => void };

/** The browser takes the graphics card away, as it does when a driver breaks. */
const takesAway = (page: Page) => page.evaluate(() => {
  const canvas = document.querySelector<HTMLCanvasElement>(".planet canvas")!;
  canvas.dataset.lost = "";
  const card = canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
  (window as Card).givesBack = () => card.restoreContext();
  card.loseContext();
});
const givesBack = (page: Page) => page.evaluate(() => (window as Card).givesBack!());

/** Whether something is drawn where nothing else than the planet is, and not one color or nothing. */
async function isPainted(page: Page): Promise<boolean> {
  const { channels } = await sharp(await page.screenshot({ clip: { x: 100, y: 130, width: 1100, height: 330 } })).stats();
  return Math.max(...channels.map(({ stdev }) => stdev)) > 12;
}

for (const { path, title, name, pages } of [
  { path: "/feel/farming", title: "Farming", name: "the planet of words", pages: ["feel"] },
  { path: "/games?q=skerry", title: /./, name: "the planet of all games", pages: ["games"] },
] as const) {
  journey(`${name} is there again when the browser gives the graphics card back`, [...pages], async ({ page }) => {
    await open(page, path);
    await expect.poll(() => isPainted(page)).toBe(true);
    await still(page);
    await takesAway(page);
    // It comes back within moments, and never while the browser still tells of the loss.
    await still(page);
    await givesBack(page);
    await expect(next(page)).toBeVisible();
    await expect.poll(() => isPainted(page)).toBe(true);
    await expect(page).toHaveURL(path);
    await expect(page.getByRole("button", { name: "Show the list" })).toBeInViewport();
  });

  journey(`where the browser keeps the graphics card, ${name} becomes the list, until it comes back`, [...pages], async ({ page }) => {
    await open(page, path);
    await expect.poll(() => isPainted(page)).toBe(true);
    await takesAway(page);
    await expect(page.locator(".planet")).toBeHidden();
    await shows(page, title);
    await expect(covers(page).first()).toBeInViewport();
    await expect(page).toHaveURL(path);
    await givesBack(page);
    await expect(next(page)).toBeVisible();
    await expect.poll(() => isPainted(page)).toBe(true);
    await expect(page).toHaveURL(path);
  });
}

for (const { path, name, pages } of [
  { path: "/feel/farming", name: "the planet of words", pages: ["feel"] },
  { path: "/games", name: "the planet of all games", pages: ["games"] },
] as const) {
  journey(`whoever leaves ${name} breaks nothing when the browser tells its size only then`, [...pages, "for-you"], async ({ page }) => {
    // The browser may tell a size after the page is gone and before the planet has heard of that. Here it always does.
    await page.addInitScript(() => {
      const tell = new Set<() => void>();
      window.ResizeObserver = class extends ResizeObserver {
        private readonly again: () => void;
        constructor(hears: ResizeObserverCallback) {
          super(hears);
          this.again = () => hears([], this);
          tell.add(this.again);
        }
        override disconnect() {
          super.disconnect();
          tell.delete(this.again);
        }
      };
      const remove = Node.prototype.removeChild;
      Node.prototype.removeChild = function <T extends Node>(this: Node, gone: T): T {
        remove.call(this, gone);
        if (gone instanceof Element && (gone.matches(".planet") || gone.querySelector(".planet"))) for (const again of tell) again();
        return gone;
      };
    });
    await open(page, path);
    await planetIsThere(page);
    await page.getByRole("banner").getByRole("link", { name: "For you" }).click();
    await expect(page).toHaveURL("/for-you");
    await still(page);
  });
}
