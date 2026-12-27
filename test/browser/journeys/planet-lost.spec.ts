import sharp from "sharp";
import { fillsTheWindow, planetIsThere } from "../support/planets.ts";
import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Here it is lost on purpose, and Firefox tells.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

/** Another one than the one that was lost. */
const next = (page: Page) => page.locator(".planet canvas:not([data-lost])");
type Card = Window & { givesBack?: () => void; losses?: number };

/** The browser takes the graphics card away, as it does when a driver breaks. `keeps`: no other canvas gets one either. */
const takesAway = (page: Page, { keeps = false } = {}) => page.evaluate((isKept) => {
  const canvas = document.querySelector<HTMLCanvasElement>(".planet canvas")!;
  canvas.dataset.lost = "";
  const card = canvas.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
  const { getContext } = HTMLCanvasElement.prototype;
  if (isKept) HTMLCanvasElement.prototype.getContext = () => null;
  (window as Card).givesBack = () => {
    HTMLCanvasElement.prototype.getContext = getContext;
    card.restoreContext();
  };
  card.loseContext();
}, keeps);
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
    await givesBack(page);
    await expect(next(page)).toBeVisible();
    await expect.poll(() => isPainted(page)).toBe(true);
    await expect(page).toHaveURL(path);
    await fillsTheWindow(page);
  });

  journey(`where the browser keeps the graphics card, ${name} becomes the list, until it comes back`, [...pages], async ({ page }) => {
    await open(page, path);
    await expect.poll(() => isPainted(page)).toBe(true);
    await takesAway(page, { keeps: true });
    await expect(page.locator(".planet")).toBeHidden();
    await shows(page, title);
    await expect(covers(page).first()).toBeInViewport();
    await expect(page).toHaveURL(path);
    await givesBack(page);
    await expect(next(page)).toBeVisible();
    await expect.poll(() => isPainted(page)).toBe(true);
    await expect(page).toHaveURL(path);
  });

  journey(`${name} comes by itself where the browser has no graphics card for the first who asks`, [...pages], async ({ page }) => {
    await page.addInitScript(() => {
      const { getContext } = HTMLCanvasElement.prototype;
      HTMLCanvasElement.prototype.getContext = () => {
        HTMLCanvasElement.prototype.getContext = getContext;
        (window as Card).losses = 1;
        return null;
      };
    });
    await open(page, path);
    await expect(next(page)).toBeVisible();
    expect(await page.evaluate(() => (window as Card).losses)).toBe(1);
    await expect.poll(() => isPainted(page)).toBe(true);
  });

  // It is gone while the planet still makes its programs, or a moment later. The browser says nothing when there is one again, and has none for the first who asks.
  for (const after of [0, 3]) {
    journey(`${name} comes by itself when the browser takes the graphics card away ${after} pictures into its start, and once more later`, [...pages], async ({ page }) => {
      await page.addInitScript((pictures) => {
        const own = window as Card;
        const { getContext } = HTMLCanvasElement.prototype;
        let isRefused = false;
        HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, wish?: WebGLContextAttributes) {
          // Only the planets wish for the strong one, and whoever looks whether there is any asks for nothing.
          if (kind === "webgl2" && !wish && own.losses === 1 && !isRefused && !this.isConnected && !this.dataset.lost) {
            isRefused = true;
            return null;
          }
          const card = getContext.call(this, kind, wish) as WebGL2RenderingContext | null;
          if (kind === "webgl2" && wish?.powerPreference && !own.losses) {
            own.losses = 1;
            this.dataset.lost = "start";
            const takes = (left: number) => (left > 0 ? void requestAnimationFrame(() => takes(left - 1)) : card?.getExtension("WEBGL_lose_context")?.loseContext());
            takes(pictures);
          }
          return card;
        } as typeof getContext;
      }, after);
      await open(page, path);
      await expect(next(page)).toBeVisible();
      expect(await page.evaluate(() => (window as Card).losses)).toBe(1);
      await expect.poll(() => isPainted(page)).toBe(true);
      await expect(page).toHaveURL(path);
      await fillsTheWindow(page);
      await still(page);
      await takesAway(page);
      await expect(next(page)).toBeVisible();
      await expect.poll(() => isPainted(page)).toBe(true);
      await expect(page).toHaveURL(path);
    });
  }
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
