import { expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

const back = (page: Page, pile: string) => page.getByRole("link", { name: `Turn over ${pile}` });
const faces = (page: Page) => page.getByRole("link", { name: /Draw another card$/ });
const drawn = (page: Page) => page.locator(".drawn-games a");

/** Turns over all three, whatever `press` does it with. */
async function turnAll(page: Page, press: (card: ReturnType<typeof back>) => Promise<void>): Promise<void> {
  await open(page, "/draw");
  await press(back(page, "a feeling"));
  await shows(page, "Two more");
  await press(back(page, "something to do"));
  await shows(page, "One more");
  await press(back(page, "a place"));
  await shows(page, "Play one of these games");
  await expect(faces(page)).toHaveCount(3);
  await expect(drawn(page).first()).toBeVisible();
}

journey("three cards lead to a game, and back from it the same cards lie there", ["draw", "game"], async ({ page }) => {
  await turnAll(page, (card) => card.click());
  await still(page);
  const names = await faces(page).evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label")));
  const game = await drawn(page).first().locator("bdi").innerText();
  await drawn(page).first().click();
  await shows(page, game);
  await page.goBack();
  await shows(page, "Play one of these games");
  expect(await faces(page).evaluateAll((cards) => cards.map((card) => card.getAttribute("aria-label")))).toEqual(names);
  await page.getByRole("link", { name: "New cards" }).click();
  await shows(page, "Turn over your next game");
});

journey("one card is drawn again, and the other two stay", ["draw"], async ({ page }) => {
  await open(page, "/draw?feeling=feel.tension&deed=move.exploring&place=world.places.farm");
  await faces(page).first().click();
  await expect(faces(page).first()).not.toHaveAccessibleName(/^tension/);
  await expect(faces(page).nth(1)).toHaveAccessibleName(/^exploring/);
  await expect(faces(page).nth(2)).toHaveAccessibleName(/farm/);
});

journey("the keyboard turns the cards over", ["draw"], async ({ page }) => {
  await turnAll(page, (card) => card.press("Enter"));
  await page.getByRole("link", { name: "New cards" }).press("Enter");
  await shows(page, "Turn over your next game");
  await expect(back(page, "a feeling")).toBeFocused();
});

journey("whoever is faster than the cards gets all three", ["draw"], async ({ page }) => {
  await open(page, "/draw");
  await page.locator(".play-card a").evaluateAll((cards) => cards.forEach((card) => (card as HTMLElement).click()));
  await expect(faces(page)).toHaveCount(3);
});

journey("three cards lead on to a search by feel", ["draw", "feel"], async ({ page }) => {
  await turnAll(page, (card) => card.click());
  await page.getByRole("link", { name: "All games like this" }).click();
  await expect(page).toHaveURL(/\/feel\?/);
  await expect(page.locator("[data-word]")).toHaveCount(3);
});

test.describe("with a finger", () => {
  test.use({ phone: true });
  journey("the cards turn over on a phone", ["draw"], ({ page }) => turnAll(page, (card) => card.tap()));
});
