import { STAYS } from "../../../app/word-planet/led.ts";
import { comeNearer, height, planetIsThere, waits } from "../support/planets.ts";
import { expect, holdBack, journey, open, type Page, shows, slowToDraw, still, test } from "../support/test.ts";

// The planet says what is open, and the address follows a moment later. By then somebody may have gone elsewhere, and that counts.

test.use({ planet: true });
// See words.spec.ts.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const WORD = /\/feel\/[a-z0-9-]+$/;

/** What the test holds and sees in the page. */
interface Late {
  /** The planet draws nothing, and so it says nothing. */
  noPictures: boolean;
  /** Once the planet has said something that is to count later. */
  hasSaid(): Promise<void>;
  /** Once all of that has counted, or counts no more. */
  hasCounted(): Promise<void>;
  /** The addresses that came one after the other. */
  passed: string[];
}
interface Held {
  late: Late;
  drawing: { isHeld: boolean; letGo: () => void };
}
/** Opens a page where the pictures of the planet can be late, and what React does later, as on a slow computer. */
async function opensLate(page: Page, address: string): Promise<void> {
  await slowToDraw(page);
  await page.addInitScript((stays) => {
    const [next, begin, end] = [window.requestAnimationFrame.bind(window), window.setTimeout.bind(window), window.clearTimeout.bind(window)];
    const said = new Set<number>();
    let hears: { isSo: () => boolean; tell: () => void }[] = [];
    const looks = () => {
      for (const { tell } of hears.filter(({ isSo }) => isSo())) tell();
      hears = hears.filter(({ isSo }) => !isSo());
    };
    const once = (isSo: () => boolean) => new Promise<void>((tell) => {
      hears.push({ isSo, tell });
      looks();
    });
    const late: Late = { noPictures: false, hasSaid: () => once(() => said.size > 0), hasCounted: () => once(() => said.size === 0), passed: [] };
    Object.assign(window, { late });
    window.requestAnimationFrame = (draw) => next(function comes(now) {
      if (late.noPictures) next(comes);
      else draw(now);
    });
    window.setTimeout = ((then: (...all: unknown[]) => void, long?: number, ...rest: unknown[]) => {
      const own = begin(() => {
        then(...rest);
        said.delete(own);
        looks();
      }, long);
      if (long === stays) said.add(own);
      looks();
      return own;
    }) as typeof window.setTimeout;
    window.clearTimeout = (own) => {
      end(own);
      said.delete(own as number);
      looks();
    };
    const notes = () => location.pathname !== late.passed.at(-1) && late.passed.push(location.pathname);
    for (const how of ["pushState", "replaceState"] as const) {
      const own = History.prototype[how];
      History.prototype[how] = function (...to) {
        own.apply(this, to);
        notes();
      };
    }
    addEventListener("popstate", notes);
  }, STAYS);
  await open(page, address);
}
/** The addresses that somebody has come through since the last time that this was asked. */
const passed = (page: Page) => page.evaluate(() => (window as unknown as Held).late.passed.splice(0));
/** Goes to an address as a link does. */
async function follows(page: Page, address: string): Promise<void> {
  await page.evaluate((to) => {
    // oxlint-disable-next-line no-underscore-dangle -- the router calls it so
    void (window as unknown as { __reactRouterDataRouter: { navigate(to: string): Promise<void> } }).__reactRouterDataRouter.navigate(to);
  }, address);
  await expect(page).toHaveURL(address);
}
/** Goes back, and forward again as soon as the word has closed. The moons of two words stay in the sky then, and in the line. The planet draws nothing until what it has said counts, and with `isPageLate` the page shows the word and does what follows from that only then. */
const backAndForward = (page: Page, isPageLate: boolean) => page.evaluate(async (isLate) => {
  const { late, drawing } = window as unknown as Held;
  const until = (isSo: () => boolean) => new Promise<void>((resolve) => {
    const look = () => {
      if (!isSo()) return;
      watch.disconnect();
      resolve();
    };
    const watch = new MutationObserver(look);
    watch.observe(document.body, { subtree: true, childList: true, characterData: true });
    look();
  });
  const title = () => document.querySelector("h1")!.textContent;
  const told = () => document.querySelector(".word-planet output")!.textContent;
  const [own, before, from] = [title(), told(), location.pathname];
  history.back();
  await until(() => location.pathname !== from && title() !== own && (document.querySelector(".line-own") === null || told() !== before));
  await late.hasSaid();
  late.noPictures = true;
  history.forward();
  await until(() => title() === own);
  drawing.isHeld = isLate;
  await late.hasCounted();
  drawing.isHeld = late.noPictures = false;
  drawing.letGo();
}, isPageLate);

/** Goes back as soon as another word is open. The planet draws nothing until what it has said counts. */
const backFromNext = (page: Page) => page.evaluate(async () => {
  const { late } = window as unknown as Held;
  await late.hasSaid();
  late.noPictures = true;
  history.back();
  await late.hasCounted();
  late.noPictures = false;
});

/** Whoever goes back and forward at once is where they were. */
async function comesBack(page: Page, behind: string): Promise<void> {
  const [words, address] = [await waits(page).allTextContents(), new URL(page.url()).pathname];
  expect(words.length).toBeGreaterThan(0);
  for (const isPageLate of [true, false]) {
    await passed(page);
    await backAndForward(page, isPageLate);
    // It may show for a moment and close again.
    await still(page);
    await expect(waits(page), "What was open is open again").toHaveText(words);
    expect(await passed(page), "Nothing leads away again").toEqual([behind, address]);
  }
}

for (const phone of [false, true]) {
  test.describe(() => {
    test.use({ phone, ...(phone && { deviceScaleFactor: 0.5 }) });
    const on = phone ? "on a phone " : "";

    journey(`${on}whoever goes back from a word and at once forward again is there, also where everything comes late`, ["feel"], async ({ page }) => {
      await opensLate(page, "/");
      await comeNearer(page);
      await expect(page).toHaveURL(WORD);
      await comesBack(page, "/");
      await page.goBack();
      await expect(page, "The way back is still there").toHaveURL("/");
      await expect(waits(page)).toHaveCount(0);
    });

    journey(`${on}the same is so with what two words have in common`, ["feel"], async ({ page }) => {
      await opensLate(page, "/");
      await planetIsThere(page);
      await follows(page, "/feel/farming/coziness");
      await expect(waits(page)).toHaveCount(2);
      await still(page);
      await comesBack(page, "/");
    });

    journey(`${on}the same is so with a word that somebody has opened in a group`, ["feel"], async ({ page }) => {
      await opensLate(page, "/feel/words/feelings");
      await comeNearer(page);
      await expect(page).toHaveURL(WORD);
      await comesBack(page, "/feel/words/feelings");
      await page.goBack();
      await expect(page).toHaveURL("/feel/words/feelings");
      await expect(waits(page)).toHaveCount(0);
    });

    journey(`${on}whoever goes out of a word and forward again before the address has followed is at the word`, ["feel"], async ({ page }) => {
      await open(page, "/");
      const word = await comeNearer(page);
      await expect(page).toHaveURL(WORD);
      const address = page.url();
      const letGo = await holdBack(page, /\/_\.data/);
      await page.keyboard.press("Escape");
      await expect(waits(page)).toHaveCount(0);
      await expect(page, "The browser is there, and the answer isn't").toHaveURL("/");
      await page.evaluate(() => history.forward());
      await expect(page).toHaveURL(address);
      await letGo();
      await expect(waits(page)).toHaveText(word);
      await still(page);
      await expect(page).toHaveURL(address);
      await page.goBack();
      await expect(page).toHaveURL("/");
      await expect(waits(page), "And back leads out of it").toHaveCount(0);
    });

    journey(`${on}whoever goes back right after another word has come is back, also where the planet draws late`, ["feel"], async ({ page }) => {
      await opensLate(page, "/");
      await comeNearer(page);
      await expect(page).toHaveURL(WORD);
      if (!phone) {
        await page.keyboard.press("ArrowUp");
        await still(page);
      }
      await passed(page);
      // On a phone the wheel goes on from one open word to the next, and on a computer the die brings the wall of another one.
      await page.keyboard.press(phone ? "ArrowRight" : " ");
      await backFromNext(page);
      await expect(waits(page)).toHaveCount(0);
      await still(page);
      expect(await passed(page), "Nothing leads forward again").toEqual(["/"]);
      await expect(page).toHaveURL("/");
    });
  });
}

journey("whoever goes to a word before the planet is there finds it open when it comes", ["feel"], async ({ page }) => {
  const letGo = await holdBack(page, /\/planet\/words\/[^/?]+$/);
  await page.goto("/");
  // oxlint-disable-next-line no-underscore-dangle -- the router calls it so
  await page.waitForFunction(() => window.__reactRouterDataRouter?.state.initialized);
  await follows(page, "/feel/farming");
  await shows(page, "Farming");
  await letGo();
  await expect(waits(page)).toHaveText("farming");
  await still(page);
  await expect(page).toHaveURL("/feel/farming");
});

test.describe("where nothing moves by itself", () => {
  // Escape on the way to a word leads back to where that way began, and on a slow computer it takes seconds. Without movement whoever has opened it is there.
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("whoever leaves a word that they have opened in a group stays as near as they are", ["feel"], async ({ page }) => {
    await open(page, "/feel/words/feelings");
    await comeNearer(page);
    await expect(page).toHaveURL(WORD);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL("/feel/words/feelings");
    await shows(page, "Feelings");
    await still(page);
    expect(await height(page, "feel-planet")).toBe(5);
  });
});
