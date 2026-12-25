import { allWords, comeNearer, waits } from "../support/planets.ts";
import { covers, expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Firefox tells of three things that are meant: who leaves the planet gives the graphics card back at once, covers fill
// their room on it one by one, and a cover on its way to a page that somebody has left is given up.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const eye = (page: Page) => page.locator(".spoiler-eye");
const list = (page: Page) => page.getByRole("button", { name: "Show the list" });

/** Opens a word by its address, and waits until the planet is there. */
async function openAt(page: Page, word: string): Promise<void> {
  await open(page, `/feel/${word}`);
  await expect(waits(page)).toHaveText(word);
}
/** Looks at every picture from now on. Gives what has stuck out at the right since then, because a phone makes the page and its planet as wide as that. */
async function watchWidth(page: Page): Promise<() => Promise<string[]>> {
  const found = await page.evaluateHandle(() => {
    const own = document.documentElement.clientWidth;
    const all = new Set<string>();
    const look = () => {
      if (Math.max(innerWidth, document.documentElement.scrollWidth) > own) {
        const { clientWidth } = document.querySelector(".word-planet")!;
        for (const { className, right } of [...document.querySelectorAll<HTMLElement>(".line *")].map((one) => ({ className: one.className, right: one.getBoundingClientRect().right }))) if (right > own + 1) all.add(`"${className}" sticks out, and the planet is ${clientWidth} pixels wide instead of ${own}`);
        if (all.size === 0) all.add(`Something outside of the line makes the page wider than ${own} pixels`);
      }
      requestAnimationFrame(look);
    };
    look();
    return all;
  });
  return () => found.evaluate((all) => [...all].slice(0, 3));
}
/** Presses a key on the planet, and waits until it has gone there. */
async function press(page: Page, ...keys: string[]): Promise<void> {
  await allWords(page).focus();
  for (const key of keys) {
    await page.keyboard.press(key);
    await still(page);
  }
}
journey("with the keyboard somebody comes to a word, its address leads there, and back leads out", ["feel"], async ({ page }) => {
  await open(page, "/");
  await expect(waits(page)).toHaveCount(0);
  const word = await comeNearer(page);
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
  const other = await page.context().newPage();
  await open(other, page.url());
  await expect(waits(other)).toHaveText(word);
  await other.close();

  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(waits(page)).toHaveCount(0);
  await page.goForward();
  await expect(waits(page)).toHaveText(word);
});

journey("another word takes the place of the one before, and Escape leads out step by step", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, "ArrowUp", "Escape", "Escape");
  await expect(waits(page)).toHaveCount(0);
  await press(page, "ArrowRight");
  expect(await comeNearer(page)).not.toBe("farming");
  await expect(page).not.toHaveURL(/farming/);
});

journey("whoever turns to the next word and goes nearer in one go gets the next word", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, "Escape");
  await expect(waits(page)).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowUp");
  await expect(waits(page)).toHaveCount(1);
  await still(page);
  await expect(waits(page)).not.toHaveText("farming");
});

journey("the die leads out of an open word and on to another one", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await press(page, " ");
  await expect(page).toHaveURL("/");
  await expect(page.locator(".word-planet output")).not.toHaveText("farming");
  expect(await comeNearer(page)).not.toBe("farming");
});

/** Before a wall the die brings the wall of another word, and a press on Escape leads to its tower as it does from any wall. */
async function dieGoesFromWallToWall(page: Page, throws: () => Promise<void>): Promise<void> {
  await open(page, "/");
  const first = await comeNearer(page);
  await press(page, "ArrowUp");
  await throws();
  await expect(waits(page), "It stays until another one is there").toHaveText(first);
  await still(page);
  await expect(waits(page)).not.toHaveText(first);
  const word = (await waits(page).textContent())!;
  await expect(page).toHaveURL(new RegExp(`/feel/${word.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-")}$`));
  await press(page, "Escape");
  await expect(waits(page), "It was before a wall").toHaveText(word);
  await page.goBack();
  await expect(page).toHaveURL("/");
  await expect(waits(page)).toHaveCount(0);
}
journey("before a wall the die brings that of another word, also thrown three times at once", ["feel"], async ({ page }) => {
  await dieGoesFromWallToWall(page, async () => {
    for (let k = 0; k < 3; k += 1) await page.keyboard.press(" ");
  });
});

journey("the die leads from the wall of a moon to that of a word", ["feel"], async ({ page }) => {
  await open(page, "/feel/farming/coziness");
  await expect(waits(page)).toHaveCount(2);
  await press(page, " ");
  await expect(waits(page)).toHaveCount(1);
  await expect(page).toHaveURL(/\/feel\/[a-z0-9-]+$/);
});

journey("what is open on the planet becomes the sentence with one press, and back leads to the word", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await page.locator(".line-offered button").click();
  await expect(page).toHaveURL(/\/feel\?more=make\.farming$/);
  await shows(page, "Farming");
  await expect(covers(page).first()).toBeInViewport();
  await page.goBack();
  await expect(page).toHaveURL(/\/feel\/farming$/);
  await expect(waits(page)).toHaveText("farming");
});

journey("covers that give an ending away stay hidden until somebody lifts the veil, also with the keyboard", ["feel"], async ({ page }) => {
  await open(page, "/feel/twists");
  await expect(eye(page)).toHaveAccessibleName("Show spoilers");
  await allWords(page).focus();
  // The one thing after the planet.
  await page.keyboard.press("Tab");
  await expect(eye(page)).toBeFocused();
  await page.keyboard.press("Space");
  await expect(eye(page)).toHaveAccessibleName("Hide spoilers");
  await still(page);
  await expect(page, "It throws no die").toHaveURL(/\/feel\/twists$/);
  await page.keyboard.press("Enter");
  await expect(eye(page)).toHaveAccessibleName("Show spoilers");
});

/** The eye is there where one can see which word hides something, and what was chosen with it stays chosen. */
async function eyeGoesWithTheWord(page: Page): Promise<void> {
  await openAt(page, "twists");
  await eye(page).click();
  await expect(eye(page)).toHaveAccessibleName("Hide spoilers");
  await press(page, "Escape");
  await expect(eye(page), "Before the words").toBeVisible();
  await press(page, "Escape");
  await expect(eye(page), "Before the groups").toBeHidden();
  await press(page, "Escape");
  await expect(eye(page), "Before the whole planet").toBeHidden();
  await page.keyboard.press("Tab");
  await expect(eye(page)).not.toBeFocused();
  await openAt(page, "twists");
  await expect(eye(page)).toBeVisible();
}
journey("the eye is there only where a single word can be made out", ["feel"], async ({ page }) => {
  await eyeGoesWithTheWord(page);
});

journey("a word without a spoiler has no eye", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await expect(eye(page)).toBeHidden();
});

journey("the words on a game's page lead to their place on the planet", ["game", "feel"], async ({ page }) => {
  await open(page, "/game/1-ashfall-keep");
  const word = page.locator('a[href^="/feel/"]:visible').first();
  const address = (await word.getAttribute("href"))!;
  // A press shows some of its games first.
  await word.click();
  await page.getByRole("link", { name: /^All games with/ }).click();
  await expect(page).toHaveURL(new RegExp(`${address}$`));
  await expect(waits(page)).toHaveCount(1);
  await page.goBack();
  await shows(page, "Ashfall Keep");
});

journey("a group at the end of the list opens on the planet above it", ["feel"], async ({ page }) => {
  await open(page, "/");
  await list(page).click();
  await expect(covers(page).first()).toBeInViewport();
  await still(page);
  await page.getByRole("link", { name: "Creatures", exact: true }).click();
  await expect(page).toHaveURL(/\/feel\/words\/creatures$/);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await shows(page, "Creatures");
});

/** Types a word into the line, and waits until its games are there. */
async function searchFor(page: Page, word: string): Promise<void> {
  await page.getByRole("textbox", { name: /a feeling/i }).fill(word);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/feel\?more=/);
  await shows(page, new RegExp(`^${word}$`, "i"));
  await still(page);
}

journey("whoever had the list of a word up and goes back from a search finds it where it was", ["feel"], async ({ page }) => {
  await openAt(page, "farming");
  await list(page).click();
  await expect(covers(page).first()).toBeInViewport();
  await still(page);
  await searchFor(page, "tension");
  await page.goBack();
  await expect(page).toHaveURL(/\/feel\/farming$/);
  await expect(waits(page)).toHaveText("farming");
  await still(page);
  await shows(page, "Farming");
  await expect(covers(page).first()).toBeInViewport();
});

journey("after a page that didn't come the planet of words is there again", ["games", "feel"], async ({ page, trouble }) => {
  trouble.expect(/\.data/, /Failed to fetch|NetworkError|Load failed|access control/i);
  await open(page, "/");
  await page.route(/\/games\.data/, (route) => route.abort("connectionrefused"));
  const main = page.getByRole("navigation", { name: "Main" });
  await main.getByRole("link", { name: "All games" }).click();
  await shows(page, "Something went wrong");
  await main.getByRole("link", { name: "By feel" }).click();
  await shows(page, "What do you feel like playing?");
  await expect(list(page)).toBeInViewport();
  await comeNearer(page);
});

journey("when the games get other numbers a tab that stayed open takes the new planet, at the same word", ["feel"], async ({ page, trouble }) => {
  trouble.expect(/409/);
  await openAt(page, "farming");
  await press(page, "ArrowRight");
  await expect(page).toHaveURL("/");
  const old = (await (await page.request.get("/planet/words/now")).json()) as { file: string; map: string };
  const named: string[] = [];
  // Another name does for another planet, because the numbers behind it don't show.
  await page.route(/\/planet\/words\/now$/, (route) => route.fulfill({ json: { ...old, map: "map-new.bin" } }));
  await page.route(/\/planet\/words\/wall\//, (route) => {
    const address = new URL(route.request().url());
    if (address.searchParams.get("map") !== "map-new.bin") return route.fulfill({ status: 409 });
    named.push(address.pathname);
    address.searchParams.set("map", old.map);
    return route.continue({ url: address.href });
  });
  await page.route(/\/planet\/covers$/, (route) => route.continue({ postData: route.request().postData()!.replace("map-new.bin", old.map) }));
  const passed: string[] = [];
  page.on("framenavigated", () => passed.push(new URL(page.url()).pathname));
  await page.keyboard.press("ArrowUp");
  await expect.poll(() => named).toContain("/planet/words/wall/any.fishing");
  await expect(waits(page)).toHaveText("fishing");
  await still(page);
  await expect(waits(page)).toHaveText("fishing");
  await expect(page).toHaveURL(/\/feel\/fishing$/);
  // WebKit tells of it twice.
  expect(new Set(passed)).toEqual(new Set(["/feel/fishing"]));
});

journey("where nothing can draw a planet the words themselves are the way in", ["feel"], async ({ page }) => {
  await page.addInitScript(() => void Reflect.deleteProperty(window, "WebGL2RenderingContext"));
  await open(page, "/");
  await expect(allWords(page)).toBeHidden();
  await page.getByRole("navigation", { name: "Words", exact: true }).getByText("Mood", { exact: true }).click();
  await page.getByRole("link", { name: "melancholy", exact: true }).click();
  await expect(page).toHaveURL(/\/feel\/melancholy$/);
  await shows(page, "Melancholy");
});

test.describe("with less motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  journey("whoever wants less motion comes to the same words", ["feel"], async ({ page }) => {
    await open(page, "/");
    const first = await comeNearer(page);
    await press(page, "ArrowRight");
    // The word before goes first, or it would be taken for the next one
    await expect(waits(page)).toHaveCount(0);
    // Its address may come only now, and doesn't open it again
    expect(await comeNearer(page)).not.toBe(first);
    // While the page is slow it came one step nearer than the open word
    await expect(async () => {
      await press(page, "Escape");
      await expect(waits(page)).toHaveCount(0, { timeout: 1_500 });
    }).toPass();
  });
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone the eye is there only where a single word can be made out", ["feel"], async ({ page }) => {
    await eyeGoesWithTheWord(page);
  });

  journey("on a phone the eye takes a press also while the word flies over it into the line", ["feel"], async ({ page }) => {
    // The word stops where it covers the eye.
    await page.addInitScript(() => {
      const { animate } = Element.prototype;
      Element.prototype.animate = function (...how) {
        const flight = animate.apply(this, how);
        if (!this.matches(".line-offered .line-own")) return flight;
        flight.pause();
        return Object.assign(window, { flight: Object.assign(flight, { word: this }) }).flight;
      };
    });
    await openAt(page, "twists");
    await still(page);
    const isOverIt = await page.evaluate(() => {
      const { flight } = window as unknown as { flight: Animation & { word: Element } };
      const { left, top, width, height } = document.querySelector(".spoiler-eye")!.getBoundingClientRect();
      const [x, y] = [left + width / 2, top + height / 2];
      for (let at = 0; at < 640; at += 5) {
        flight.currentTime = at;
        const word = flight.word.getBoundingClientRect();
        if (word.left < x && x < word.right && word.top < y && y < word.bottom) return true;
      }
      return false;
    });
    expect(isOverIt, "The word flies over the eye").toBe(true);
    const { x, y, width, height } = (await eye(page).boundingBox())!;
    await page.touchscreen.tap(x + width / 2, y + height / 2);
    await expect(eye(page)).toHaveAccessibleName("Hide spoilers");
  });

  journey("on a phone the die brings the wall of another word", ["feel"], async ({ page }) => {
    await openAt(page, "farming");
    await press(page, "ArrowUp", " ");
    await expect(waits(page)).toHaveCount(1);
    await expect(waits(page)).not.toHaveText("farming");
    await expect(page).not.toHaveURL(/farming|\/$/);
  });

  journey("on a phone going back from a search leads to the planet before it", ["feel"], async ({ page }) => {
    await open(page, "/");
    await searchFor(page, "tension");
    await page.goBack();
    await expect(page).toHaveURL("/");
    await shows(page, "What do you feel like playing?");
    await expect(page.locator(".line-word")).toHaveCount(0);
  });

  journey("on a phone whoever had the list up and goes back from a search finds that list again", ["feel"], async ({ page }) => {
    await open(page, "/");
    await expect(list(page), "Otherwise the browser scrolls to it, and the press leads back").toBeInViewport({ ratio: 1 });
    await list(page).click();
    await expect(covers(page).first()).toBeInViewport();
    await still(page);
    await searchFor(page, "tension");
    await page.goBack();
    await expect(page).toHaveURL("/");
    await shows(page, "What do you feel like playing?");
  });

  for (const [width, height] of [[390, 664], [412, 915]] as const) {
    journey(`on a phone of ${width} by ${height} nothing makes the page wider while a word opens and closes`, ["feel"], async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, "/");
      const stuckOut = await watchWidth(page);
      await comeNearer(page);
      await press(page, "ArrowUp", "Escape", "Escape");
      await expect(waits(page)).toHaveCount(0);
      expect(await stuckOut()).toEqual([]);
    });

    // Not in the same tab as the word: the browser may still be on its way back from that one, and would leave the moon's address again.
    journey(`on a phone of ${width} by ${height} nothing makes the page wider while a moon goes`, ["feel"], async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, "/feel/farming/coziness");
      await expect(waits(page)).toHaveCount(2);
      const stuckOut = await watchWidth(page);
      await press(page, " ");
      await expect(waits(page), "The die leads from the moon to a word").toHaveCount(1);
      await press(page, "Escape", "Escape");
      expect(await stuckOut(), "A moon goes, and then the word").toEqual([]);
    });
  }

  journey("on a phone a press takes a word also while the field still moves out of its way", ["feel"], async ({ page }) => {
    // The field stops where it sets off, over the word.
    await page.addInitScript(() => {
      const { animate } = Element.prototype;
      Element.prototype.animate = function (...how) {
        const moves = animate.apply(this, how);
        if (this.matches(".field")) moves.pause();
        return moves;
      };
    });
    await openAt(page, "farming");
    await still(page);
    const { x, y, height } = (await waits(page).boundingBox())!;
    await page.touchscreen.tap(x + 10, y + height / 2);
    await expect(page).toHaveURL(/\/feel\?more=make\.farming$/);
  });

  journey("on a phone a word becomes the sentence, and back leads out of it", ["feel"], async ({ page }) => {
    await open(page, "/");
    await openAt(page, "farming");
    await expect(waits(page)).toHaveText("farming");
    await page.locator(".line-offered button").tap();
    await expect(page, "The word has the same heading as its search").toHaveURL(/\/feel\?more=make\.farming$/);
    await shows(page, "Farming");
    await expect(covers(page).first()).toBeInViewport();
    await page.goBack();
    await expect(waits(page)).toHaveText("farming");
    await page.goBack();
    await expect(page).toHaveURL("/");
    await expect(waits(page)).toHaveCount(0);
  });
});
