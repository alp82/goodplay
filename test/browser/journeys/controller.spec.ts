import { covers, expect, journey, open, type Page, shows, still } from "../support/test.ts";

/** The buttons of the layout that browsers map every controller to. */
const BUTTONS = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, up: 12, down: 13, left: 14, right: 15 } as const;

/** Nobody has a controller here, so the page finds one that isn't there. */
async function plugIn(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = { mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
    Object.assign(window, { pad });
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
}

/** Holds a button until the page has read it twice, and lets go of it for as long. */
async function press(page: Page, button: keyof typeof BUTTONS): Promise<void> {
  // What the buttons do comes with the first controller, and says so.
  await expect(page.locator(".controller-note")).not.toBeEmpty();
  await page.evaluate(async (index) => {
    const { pad } = window as unknown as { pad: { buttons: { pressed: boolean }[] } };
    const frames = async (count: number) => {
      for (let frame = 0; frame < count; frame += 1) await new Promise(requestAnimationFrame);
    };
    pad.buttons[index]!.pressed = true;
    await frames(2);
    pad.buttons[index]!.pressed = false;
    await frames(2);
  }, BUTTONS[button]);
}

const stands = (page: Page) => page.evaluate(() => document.activeElement?.closest<HTMLElement>(".brick")?.dataset.game);

journey("a controller walks over the wall, opens a game and goes back to it", ["feel", "game"], async ({ page }) => {
  await plugIn(page);
  await open(page, "/");
  await expect(page.locator(".controller-note")).toContainText("Open");
  await press(page, "down");
  await expect(covers(page).locator(".tile:focus")).toHaveCount(1);
  const first = await stands(page);
  await press(page, "right");
  await expect.poll(() => stands(page)).not.toBe(first);
  const second = await stands(page);
  const name = await covers(page).locator(".tile:focus .game-name").getAttribute("title");
  await press(page, "a");
  await shows(page, name!);
  await still(page);
  await press(page, "b");
  await shows(page, "What do you feel like playing?");
  await expect.poll(() => stands(page)).toBe(second);
});

journey("a controller builds a sentence", ["feel"], async ({ page }) => {
  await plugIn(page);
  await open(page, "/feel?more=feel.tension");
  await press(page, "rb");
  await expect(page.locator(".word-ideas button:focus")).toHaveCount(1);
  await press(page, "a");
  await expect(page.locator("[data-word]")).toHaveCount(2);
  await still(page);
  await page.getByRole("button", { name: "tension", exact: true }).focus();
  await press(page, "rt");
  await expect(page.getByRole("button", { name: "a lot of tension" })).toBeFocused();
  await press(page, "x");
  await expect(page.locator("[data-word]")).toHaveCount(1);
});

journey("a controller picks a card", ["charts", "game"], async ({ page }) => {
  await plugIn(page);
  await open(page, "/top-games");
  await press(page, "y");
  const cards = page.getByRole("dialog", { name: "A game for you" });
  await expect(cards.locator(":focus")).toHaveText(/Stop|See this game/);
  await press(page, "b");
  await expect(cards).toBeHidden();
  await shows(page, "The best games");
});
