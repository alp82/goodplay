import { left } from "../support/planets.ts";
import { expect, journey, open, type Page, shows, still, test } from "../support/test.ts";

test.use({ planet: true });
// Who leaves the planet gives the graphics card back at once, and Firefox tells.
test.beforeEach(({ trouble }) => trouble.expect(/WebGL context was lost/));

const field = (page: Page) => page.getByRole("searchbox", { name: "Filter the games" });
/** What stands in grey behind what somebody has typed. */
const rest = (page: Page) => page.locator(".line-rest button");
const kind = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
/** The words of each question for games, in the order they were asked. */
function asked(page: Page): string[] {
  const all: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.pathname === "/games.data") all.push(url.searchParams.get("q") ?? "");
  });
  return all;
}

/** Goes to the line, and lets the time stand still. `page.clock.runFor(…)` moves it on. */
async function atTheLine(page: Page, address = "/games"): Promise<void> {
  await page.clock.install();
  const words = page.waitForResponse(/\/games\/words/);
  await open(page, address);
  await field(page).click();
  await (await words).finished();
  await still(page);
  await page.clock.pauseAt(Date.now() + 60_000);
}

journey("the rest of a word stays, and the games come once, when the hand rests", ["games"], async ({ page }) => {
  await atTheLine(page);
  const all = asked(page);
  for (const letter of "horr") {
    await page.keyboard.type(letter);
    await page.clock.runFor(200);
  }
  await expect(rest(page)).toHaveText("or");
  expect(all, "Nobody has asked while somebody types").toEqual([]);
  await shows(page, "All games");
  await page.clock.runFor(800);
  await shows(page, 'Games for "horror"');
  await page.clock.runFor(3_000);
  await expect(rest(page)).toHaveText("or");
  await expect(field(page)).toHaveValue("horr");
  await kind(page, "Closer").focus();
  await expect(rest(page), "It stays also when somebody goes somewhere else").toHaveText("or");
  expect(all).toEqual(["horror"]);
});

journey("Tab, Enter and the arrow take the rest and search at once, and Tab goes on where nothing is missing", ["games"], async ({ page }) => {
  await atTheLine(page);
  for (const key of ["Tab", "Enter", "ArrowRight"]) {
    await field(page).focus();
    await page.keyboard.type("puzz");
    await expect(rest(page), key).toHaveText("le");
    // The time stands still, so nothing can have waited.
    await page.keyboard.press(key);
    await shows(page, 'Games for "puzzle"');
    await expect(field(page)).toHaveValue("puzzle");
    await expect(field(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await shows(page, "All games");
    await expect(field(page)).toHaveValue("");
  }
  await page.keyboard.press("Tab");
  await expect(kind(page, "Computer")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(kind(page, "Feel")).toBeFocused();
});

journey("words and choices are one wish, and the address says it", ["games"], async ({ page, stranger }) => {
  const found = page.locator(".line-count b");
  await open(page, "/games");
  await field(page).fill("horror");
  await field(page).press("Enter");
  await shows(page, 'Games for "horror"');
  await still(page);
  const horror = await found.textContent();
  await kind(page, "Platform").click();
  await page.getByRole("button", { name: /^Nintendo Switch/ }).first().click();
  await expect(page).toHaveURL(/\?q=horror&platform=switch$/);
  await expect(page.getByRole("button", { name: "Platform: Nintendo Switch" })).toBeVisible();
  await expect(found).not.toHaveText(horror!);
  const both = await found.textContent();

  await stranger.goto(page.url());
  await expect(stranger.locator(".line-count b")).toHaveText(both!);
  await expect(stranger.getByRole("searchbox", { name: "Filter the games" })).toHaveValue("horror");

  await page.goBack();
  await expect(found).toHaveText(horror!);
  await page.goBack();
  await shows(page, "All games");
  await expect(field(page)).toHaveValue("");
  await page.goForward();
  await expect(field(page)).toHaveValue("horror");
});

journey("what words say shows among the choices, and is let go of there", ["games"], async ({ page }) => {
  await open(page, "/games?q=horror+on+the+switch");
  await page.getByRole("button", { name: "Without Nintendo Switch" }).click();
  await expect(page).toHaveURL(/\?q=horror$/);
  await expect(field(page)).toHaveValue("horror");
  await page.getByRole("button", { name: "Let go of everything" }).click();
  await shows(page, "All games");
  await expect(field(page)).toHaveValue("");
});

journey("nothing is all of it, the line says what is too much, and one press lets go of it", ["games"], async ({ page }) => {
  await open(page, "/games?q=lamp+black+ps5");
  await expect(left(page)).toHaveText(/^\d+ without “ps5”/);
  await page.getByRole("button", { name: "Without PlayStation 5" }).click();
  await shows(page, 'Games for "lamp black"');
  await expect(left(page)).toHaveText(/ games?$/);
});

journey("whoever stays on a choice sees on the planet what it would leave, and whoever passes moves nothing", ["games"], async ({ page }) => {
  await atTheLine(page);
  const tried: string[] = [];
  page.on("request", (request) => void (request.url().includes("/games/found") && tried.push(new URL(request.url()).search)));
  await kind(page, "Kind").click();
  const [puzzle, adventure] = [/^Puzzle/, /^Adventure/].map((name) => page.getByRole("button", { name }).first());
  await adventure!.hover();
  await page.clock.runFor(80);
  await puzzle!.hover();
  await page.clock.runFor(80);
  expect(tried).toEqual([]);
  await page.clock.runFor(300);
  await expect.poll(() => tried).toEqual(["?genre=puzzle"]);
  await shows(page, "All games");
});

journey("all games of a name lead from the header into the line", ["about", "games"], async ({ page }) => {
  await open(page, "/about");
  const search = page.getByRole("searchbox", { name: "Find a game" });
  await search.fill("a");
  await search.press("Enter");
  await shows(page, 'Games for "a"');
  await expect(field(page)).toHaveValue("a");
  await expect(search).toHaveValue("");
  await still(page);
  await page.locator(".planet canvas").focus();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
});

test.describe("on a phone", () => {
  test.use({ phone: true });

  journey("on a phone a press takes the rest of a word, and choices come from below", ["games"], async ({ page }) => {
    await open(page, "/games");
    await field(page).tap();
    await field(page).pressSequentially("horr");
    await rest(page).tap();
    await shows(page, 'Games for "horror"');
    await expect(field(page)).toHaveValue("horror");
    // With smaller letters Safari enlarges the page.
    expect(await field(page).evaluate((input) => parseFloat(getComputedStyle(input).fontSize))).toBeGreaterThanOrEqual(16);
    await kind(page, "With whom").tap();
    const panel = page.getByRole("region", { name: "With whom", exact: true });
    await still(page);
    const { y, height } = (await panel.boundingBox())!;
    expect(Math.round(y + height)).toBe(page.viewportSize()!.height);
    await panel.getByRole("button", { name: /^Alone/ }).tap();
    await expect(page).toHaveURL(/play=alone/);
    await expect(panel).toBeHidden();
  });
});

journey("a panel stays in reach when the window gets shorter", ["games"], async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 1100 });
  await open(page, "/games");
  await kind(page, "With whom").click();
  const choice = page.getByRole("button", { name: /^Two on one screen/ });
  await expect(choice).toBeVisible();
  await page.setViewportSize({ width: 1100, height: 430 });
  await still(page);
  await expect(choice).toBeInViewport();
});
