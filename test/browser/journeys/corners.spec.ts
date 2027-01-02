import { coverRests, heldCover, openCorners, openSigns, ownWords, pressSign, saidOn, sign, touchSign } from "../support/corners.ts";
import { lets } from "../support/planets.ts";
import { covers, expect, holdBack, journey, type Locator, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true, deviceScaleFactor: 0.5 });
// Who leaves the planet gives the graphics card back at once, and Firefox tells.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/, /incurring lazy initialization/, /NS_BINDING_ABORTED.*juggler|AbortError: Shutdown/));

const globe = (page: Page) => page.getByRole("application", { name: "Planet of all games" });
/** The same game on a wall, once its page has come. Its signs know the whole name, and "Ashfall Keep" is not "Ashfall Keep II". */
const onWall = (page: Page, name: string): Locator => covers(page).or(page.locator(".podium > li")).filter({ has: page.locator(`.corners [aria-label$=${JSON.stringify(` ${name}`)}]`) }).first();
const nameOf = async (page: Page) => (await openSigns(page).getAttribute("aria-label"))!.replace("You and ", "");

/** Comes so near with the wheel that a press on the cover in the middle would open its game. */
async function near(page: Page): Promise<string> {
  const { width, height } = page.viewportSize()!;
  let round = 0;
  await expect(async () => {
    // A planet that only now hears the mouse doesn't know where it was before.
    round += 1;
    await page.mouse.move(width / 2 + (round % 2), height / 2 - 40);
    if ((await openSigns(page).count()) === 0) await page.mouse.wheel(0, -300);
    await expect(openSigns(page)).toBeVisible({ timeout: 700 });
    await still(page);
    await coverRests(page);
  }).toPass();
  return nameOf(page);
}

for (const [when, rested] of [["are about to come up there", 0], ["are still growing there", 100]] as const) {
  journey(`a quick press on the corner of a cover opens the game, also while its signs ${when}`, ["charts", "game"], async ({ page }) => {
    // High enough for all of the first cover above the line.
    await page.setViewportSize({ width: 1366, height: 1100 });
    await page.clock.install();
    await open(page, "/top-games");
    const cover = (await page.locator(".podium > li .cover").first().boundingBox())!;
    // The heart ends 9 pixels from the edge and is 40 wide, and four fifths of that when it comes. So it is there only once it has grown.
    const pointAtHeart = () => page.mouse.move(cover.x + cover.width - 45, cover.y + cover.height - 29);
    const grow = (state: string) => page.evaluate((to) => {
      const styles = new CSSStyleSheet();
      styles.replaceSync(`.corners * { animation-play-state: ${to} !important }`);
      document.adoptedStyleSheets = [styles];
    }, state);
    await page.clock.pauseAt(Date.now() + 60_000);
    await grow("paused");
    await pointAtHeart();
    await page.clock.runFor(rested);
    await expect(openSigns(page)).toHaveCount(rested ? 1 : 0);
    await page.mouse.down();
    await page.clock.runFor(200);
    await grow("running");
    await expect(sign(page, "loved")).toBeVisible();
    await expect.poll(() => page.locator(".corners-open").evaluate((row) => row.getAnimations({ subtree: true }).length), "The signs are as large as they get").toBe(0);
    await page.mouse.up();
    await page.clock.resume();
    await expect(page).toHaveURL(/\/game\//);
    expect(await ownWords(page)).toEqual([]);
  });
}

journey("what somebody says on the planet stands on that game everywhere, and the same press takes it back", ["games", "charts", "for-you", "game"], async ({ page }) => {
  await open(page, "/games");
  await expect(globe(page)).toBeVisible();
  const name = await near(page);
  await pressSign(page, "playing");
  expect(await ownWords(page)).toEqual(["playing"]);
  // A cover that lies low sends the note to the top, where it has to be as small as below.
  const note = page.locator(".taste-note[data-shown]");
  await expect(note).toBeVisible();
  const heights = await note.evaluate((one) => [false, true].map((isHigh) => {
    const was = one.hasAttribute("data-high");
    one.toggleAttribute("data-high", isHigh);
    const { height } = one.getBoundingClientRect();
    one.toggleAttribute("data-high", was);
    return Math.round(height);
  }));
  expect(heights[1], "The note at the top").toBe(heights[0]);
  await pressSign(page, "finished");
  await expect(openSigns(page), "Nobody has to answer").toContainText("How was it?");
  await pressSign(page, "loved");
  expect(await ownWords(page)).toEqual(["finished", "loved"]);
  expect(await nameOf(page), "The planet has kept still").toBe(name);

  await page.getByRole("link", { name: "For you" }).click();
  await shows(page, "What have you loved?");
  await page.getByRole("button", { name: "You loved 1" }).click();
  const onShelf = page.locator(".opened .brick").first();
  for (const word of ["finished", "loved"]) await expect(saidOn(onShelf, word)).toHaveCount(1);

  await open(page, `/top-games?q=${encodeURIComponent(name)}`);
  const cover = onWall(page, name);
  for (const word of ["finished", "loved"]) await expect(saidOn(cover, word)).toHaveCount(1);
  await cover.locator(".cover").hover({ position: { x: 40, y: 40 } });
  await pressSign(page, "loved");
  await expect.poll(() => ownWords(page)).toEqual(["finished"]);
  await page.keyboard.press("Control+z");
  await expect.poll(() => ownWords(page)).toEqual(["finished", "loved"]);

  // A press beside the signs means the game.
  await cover.locator(".cover").click({ position: { x: 40, y: 40 } });
  await shows(page, name);
  await expect(page.getByRole("button", { name: /^Loved it/ }).first()).toHaveAttribute("aria-pressed", "true");
});

journey("a page that comes up under a mouse opens the signs of the cover there as soon as that moves", ["charts"], async ({ page }) => {
  const letGo = await holdBack(page, /\/assets\/.*\.js/);
  await page.goto("/top-games", { waitUntil: "commit" });
  const cover = page.locator(".podium .cover").first();
  await expect(cover).toBeVisible();
  const { x, y } = (await cover.boundingBox())!;
  await page.mouse.move(x + 60, y + 60);
  await letGo();
  await still(page);
  await expect(openSigns(page)).toHaveCount(0);
  await page.mouse.move(x + 64, y + 64);
  await expect(openSigns(page)).toBeVisible();
});

for (const [address, through] of [["/games", "games"], ["/feel/farming", "feel"]] as const) {
  journey(`on the planet at ${address} a press beside the signs opens the game, and a hand that drags on them turns the planet`, [through, "game"], async ({ page }) => {
    await open(page, address);
    const name = await near(page);
    const { x, y, width, height } = (await sign(page, "want").boundingBox())!;
    const far = (await heldCover(page).boundingBox())!.width * 1.4;
    await page.mouse.move(x + width / 2, y + height / 2, { steps: 5 });
    await page.mouse.down();
    await page.mouse.move(Math.max(8, x - far), y, { steps: 12 });
    // It rests before it lets go, and for a planet that takes 70 milliseconds. Otherwise it glides on, and a wall that goes round stops anywhere, also with nothing below the mouse.
    await lets(page, 150);
    await page.mouse.up();
    await still(page);
    expect(await ownWords(page), "Whoever drags says nothing").toEqual([]);
    const other = await near(page);
    expect(other, "It has turned").not.toBe(name);
    const cover = (await heldCover(page).boundingBox())!;
    const foot = (await openSigns(page).boundingBox())!;
    for (const across of [0.1, 0.5, 0.9]) await page.mouse.move(cover.x + cover.width * across, foot.y + foot.height * 0.4, { steps: 6 });
    await still(page);
    expect(await nameOf(page), "It stays under the hand from one corner to the other").toBe(other);
    // The word above the signs is none of them, also where it takes half of a small cover.
    const heart = (await sign(page, "loved").boundingBox())!;
    await page.mouse.move(heart.x + heart.width / 2, heart.y + heart.height / 2, { steps: 4 });
    await expect(openSigns(page)).toContainText("Loved it");
    const word = (await openSigns(page).locator(".corners-word").boundingBox())!;
    await page.mouse.click(word.x + word.width / 2, word.y + word.height / 2);
    expect(await ownWords(page), "It says nothing").toEqual([]);
    await shows(page, other);
  });
}

journey("a game that somebody only plays has its list, and stays there until they can say how it was", ["for-you"], async ({ page }) => {
  await open(page, "/for-you");
  await page.locator(".table .brick").first().locator(".cover").hover({ position: { x: 40, y: 40 } });
  await pressSign(page, "playing");
  // The way to the lists is there from the next visit on, so that it pushes nothing away now.
  const views = page.getByRole("navigation", { name: "What to show" });
  await expect(views).toHaveCount(0);
  await page.reload();
  await views.getByRole("link", { name: "Your games 1" }).click();
  const lists = page.locator(".said-list h2");
  await expect(lists).toHaveText(["Playing 1"]);
  await still(page);
  await page.locator(".said-list .cover").hover({ position: { x: 40, y: 40 } });
  await pressSign(page, "finished");
  await expect(openSigns(page)).toContainText("How was it?");
  await pressSign(page, "loved");
  await expect(lists, "It keeps its place under the hand").toHaveText(["Playing 1"]);
  await page.mouse.move(640, 20);
  await still(page);
  await expect(lists).toHaveText(["Playing 1"]);
  await page.getByRole("button", { name: "Rate more games" }).click();
  await shows(page, "What have you loved?");
  await page.goBack();
  await expect(lists).toHaveText(["You loved 1"]);
});

journey("the keys say all words on a planet as on a wall", ["games", "charts"], async ({ page }) => {
  await open(page, "/games");
  await globe(page).focus();
  await expect(async () => {
    if ((await openSigns(page).count()) === 0) await page.keyboard.press("+");
    await still(page);
    await expect(openSigns(page)).toHaveAttribute("data-by", "keys", { timeout: 700 });
  }).toPass();
  await page.keyboard.press("5");
  await page.keyboard.press("1");
  expect(await ownWords(page)).toEqual(["playing", "loved"]);
  await page.keyboard.press("5");
  expect(await ownWords(page)).toEqual(["loved"]);
  await page.keyboard.press("8");
  expect(await ownWords(page), "Nobody can say \"Played\" any more").toEqual(["loved"]);
});

journey("a game that was once called played keeps its sign until that is taken back or something else is said", ["for-you", "game"], async ({ page }) => {
  // Here the covers are just wide enough for all five signs beside each other.
  await page.setViewportSize({ width: 1500, height: 900 });
  await open(page, "/for-you");
  const [first, second] = await page.locator(".brick").evaluateAll((all) => all.slice(0, 2).map((at) => Number(at.getAttribute("data-game"))));
  await page.evaluate((ids) => localStorage.setItem("goodplay.states" + document.documentElement.dataset.catalog, JSON.stringify({ goodplay: "states", version: 1, states: ids.map((id, at) => ({ id, name: `Game ${id}`, state: "played", at: 9 - at })) })), [first, second]);
  await page.reload();
  await page.getByRole("link", { name: "Your games 2" }).click();
  const lists = page.locator(".said-list h2");
  await expect(lists).toHaveText(["Played 2"]);
  await still(page);
  const cover = page.locator(".said-list .cover").first();
  await cover.hover({ position: { x: 40, y: 40 } });
  await pressSign(page, "played");
  expect(await ownWords(page)).toEqual(["played"]);
  // On so small a cover the row reaches over the corner with the heart.
  await still(page);
  const [from, to] = [(await sign(page, "played").boundingBox())!, (await sign(page, "stopped").boundingBox())!];
  await page.mouse.move(to.x + to.width / 2, from.y + from.height / 2, { steps: 40 });
  await expect(sign(page, "stopped"), "The row stays under a slow hand").toHaveAttribute("data-over", /./);
  await pressSign(page, "stopped");
  expect((await ownWords(page)).toSorted()).toEqual(["played", "stopped"]);
  await page.mouse.move(640, 20);
  await still(page);
  await expect(lists).toHaveText(["Played 2"]);
  await page.reload();
  await expect(lists).toHaveText(["Played 1", "Stopped 1"]);

  await cover.click({ position: { x: 40, y: 40 } });
  const signs = page.locator(".page-signs [data-say]");
  await expect(signs).toHaveCount(8);
  const played = signs.and(page.locator('[data-say="played"]'));
  await expect(played).toHaveAttribute("aria-pressed", "true");
  await played.click();
  await expect(played, "Nothing moves under the hand").toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(signs).toHaveCount(7);
});

test.describe("with a finger", () => {
  test.use({ phone: true });
  // A game that nobody has described would have a larger cover, and there the signs once lay on each other.
  journey("on a game's page the words fit into the signs beside the cover on every phone, also with large type and without a score", ["game"], async ({ page }) => {
    for (const address of ["/game/35-brick-drop-40", "/game/1-ashfall-keep"]) {
      await open(page, address);
      const signs = page.locator(".page-signs .own-sign");
      await expect(signs).toHaveCount(8);
      for (const type of ["100%", "130%"]) {
        for (const width of [320, 360, 390, 430, 740]) {
          await page.setViewportSize({ width, height: 800 });
          await page.evaluate((size) => void (document.documentElement.style.fontSize = size), type);
          const at = `${address}, ${width} pixels, type at ${type}`;
          const all = await signs.evaluateAll((every) => every.map((one) => {
            const words = document.createRange();
            words.selectNodeContents(one.querySelector("small")!.firstChild!);
            return { sign: one.getBoundingClientRect().toJSON() as DOMRect, words: words.getBoundingClientRect().toJSON() as DOMRect };
          }));
          for (const { sign: box, words } of all) expect(Math.min(words.left - box.left, box.right - words.right, box.width - 44, box.height - 44), `Words in a sign, and room for a thumb: ${at}`).toBeGreaterThanOrEqual(-0.5);
          for (const row of [all.slice(0, 4), all.slice(4)]) expect(row.every(({ sign: box }, k) => (row[k + 1]?.sign.left ?? width) >= box.right), `Beside each other: ${at}`).toBe(true);
          expect(all[4]!.sign.height, `No tall strips: ${at}`).toBeLessThan(180);
          expect(await page.evaluate(() => window.eyes.sideways())).toEqual([]);
        }
      }
    }
  });

  journey("on a phone a touch on the quiet sign opens the signs and says nothing yet", ["games", "for-you", "charts"], async ({ page }) => {
    await open(page, "/games");
    const quiet = page.locator(".corners-room .corners-more[data-quiet]");
    await expect(async () => {
      if ((await quiet.count()) === 0) await page.getByRole("button", { name: "Closer" }).tap();
      await expect(quiet).toHaveCount(1, { timeout: 1_500 });
    }).toPass();
    await still(page);
    await openCorners(page, page.locator(".corners-spot"));
    const name = await nameOf(page);
    expect(await ownWords(page)).toEqual([]);
    await touchSign(page, "finished");
    await touchSign(page, "loved");
    expect(await ownWords(page)).toEqual(["finished", "loved"]);
    await expect(openSigns(page), "It closes by itself").toHaveCount(0);
    for (const word of ["finished", "loved"]) await expect(saidOn(page.locator(".corners-spot").first(), word)).toBeVisible();

    await open(page, "/for-you");
    await page.getByRole("button", { name: "You loved 1" }).tap();
    for (const word of ["finished", "loved"]) await expect(saidOn(page.locator(".opened .brick").first(), word)).toHaveCount(1);
    await open(page, `/top-games?q=${encodeURIComponent(name)}`);
    const cover = onWall(page, name);
    await openCorners(page, cover);
    // The rows are wider than the cover, and all of them can be touched.
    for (const word of ["loved", "want"]) await expect.poll(async () => (await sign(page, word).boundingBox())!.x, "It stays in the window").toBeGreaterThanOrEqual(0);
    await touchSign(page, "loved");
    expect(await ownWords(page)).toEqual(["finished"]);
  });
});
