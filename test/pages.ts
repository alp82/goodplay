import type { Page } from "@playwright/test";
import routes from "../app/routes.ts";

/** One page as a visitor meets it. */
export interface Visit {
  address: string;
  /** Its heading, so that an error or another page isn't taken for it. */
  shows: string;
  /** They have said what they think of some games, so the page is about them. */
  knows?: true;
  /** On the site whose games make a planet. */
  planet?: true;
  /** They have an account and are signed in. */
  signedIn?: true;
  /** What the server answers, where that isn't 200. */
  status?: number;
  /** What somebody does before it is looked at, when the page looks different then. */
  after?: { what: string; does: (page: Page) => Promise<unknown> };
}

/** The list below the search, which is the same on every page. */
const search = async (page: Page) => {
  await page.getByRole("searchbox", { name: "Find a game" }).fill("keep");
  await page.getByRole("list", { name: "Games with this name" }).waitFor();
};

/** "Top games" reads on by itself. The last one there is the oldest. */
const toTheEnd = async (page: Page) => {
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await page.locator('.charts [data-game="35"]').waitFor({ state: "attached" });
};

/** One cover after the other, until the right one is a link. */
const everyGuess = async (page: Page) => {
  const left = page.locator(".guess:not([data-found]) .guess-games button:not([aria-disabled])");
  while ((await left.count()) > 0) await left.first().click();
};

/** The first three covers of the table, one after the other. */
const loveThree = async (page: Page) => {
  for (const loved of [1, 2, 3]) {
    await page.getByRole("button", { name: /^Loved it: / }).first().click();
    await page.getByText(`${loved} of 3 games you loved`).waitFor({ state: "attached" });
  }
  await page.locator(".dealt .brick").first().waitFor();
  await page.mouse.move(0, 0);
};

/** And opens the shelf that they lie on. */
const openShelf = async (page: Page) => {
  await loveThree(page);
  await page.getByRole("button", { name: "You loved 3" }).click();
  await page.locator(".opened .corners").first().waitFor();
};

/**
 * Every page of app/routes.ts by its file, with each way that it can look. The
 * tests open all of them: test/every-page.test.ts reads what the server sends,
 * and test/browser/every-page.spec.ts looks at them in a browser. All games are
 * made up, and test/support/described.ts says what is known about them.
 */
export const PAGES: Record<string, Visit[]> = {
  "routes/games.tsx": [
    { address: "/games", shows: "All games" },
    { address: "/games?q=nothing-like-this", shows: 'Games for "nothing-like-this"' },
    { address: "/games?play=two-on-one-screen", shows: "For two on one screen" },
    { address: "/games?age=12", shows: "For 12-year-olds" },
    { address: "/games", shows: "All games", planet: true },
    { address: "/games?q=skerry", shows: 'Games for "skerry"', planet: true },
  ],
  "routes/charts.tsx": [
    { address: "/top-games", shows: "The best games" },
    { address: "/top-games?side=critics", shows: "The best games" },
    // Lit up are the ones that they have played.
    { address: "/top-games", shows: "The best games", knows: true },
    { address: "/top-games?sort=newest", shows: "The newest games", after: { what: "read to its end", does: toTheEnd } },
    { address: "/top-games?q=nothing-like-this", shows: "The best games for “nothing-like-this”" },
    { address: "/top-games?play=two-on-one-screen&genre=adventure", shows: "The best adventure games for two on one screen" },
    { address: "/top-games?age=6", shows: "The best games for 6-year-olds" },
    { address: "/top-games?words=farming", shows: "The best games with farming", planet: true },
  ],
  "routes/game.tsx": [
    { address: "/game/1-ashfall-keep", shows: "Ashfall Keep" },
    // In front of a wide picture, and with what a visitor thinks of it.
    { address: "/game/2-ashfall-keep-ii-the-thaw", shows: "Ashfall Keep II: The Thaw", knows: true },
    // With the way back to its place on the planet.
    { address: "/game/1-ashfall-keep", shows: "Ashfall Keep", planet: true },
    // Without a cover, and nobody has voted.
    { address: "/game/35-brick-drop-40", shows: "Brick Drop 40" },
  ],
  "routes/feel.tsx": [
    { address: "/", shows: "What do you feel like playing?" },
    { address: "/feel?like=1&more=feel.tension&less=fight.amount", shows: "Like Ashfall Keep, but more tension and less fighting" },
    // Games from other years, and then none at all.
    { address: "/feel?lots=feel.coziness&lots=feel.fear&from=1950&to=1951", shows: "A lot of coziness and a lot of fear" },
    { address: "/feel?lots=feel.coziness&lots=feel.fear&play=many-online", shows: "A lot of coziness and a lot of fear" },
    // Without the planet of words, as while the server still puts the games in order.
    { address: "/feel/farming", shows: "Farming" },
    { address: "/feel/words/feelings", shows: "Feelings" },
    { address: "/", shows: "What do you feel like playing?", planet: true },
    { address: "/feel?more=make.farming", shows: "Farming", planet: true },
    { address: "/feel/farming", shows: "Farming", planet: true },
    { address: "/feel/calm/farming", shows: "Calm and farming", planet: true },
    // Its covers are hidden, and an eye beside the die shows them.
    { address: "/feel/twists", shows: "Twists", planet: true },
  ],
  // One round of one deck. Without it, everybody gets another riddle.
  "routes/which-game.tsx": [
    { address: "/which-game?round=abc123-1", shows: "Which game is it?" },
    { address: "/which-game?round=abc123-1", shows: "Which game is it?", after: { what: "once it is found", does: everyGuess } },
  ],
  "routes/lists.tsx": [{ address: "/lists", shows: "New list" }],
  "routes/shared-list.tsx": [{ address: "/shared-list/invalid", shows: "We don't know this page", status: 404 }],
  "routes/for-you.tsx": [
    { address: "/for-you", shows: "What have you loved?" },
    { address: "/for-you", shows: "What have you loved?", after: { what: "with games for them", does: loveThree } },
    { address: "/for-you", shows: "What have you loved?", after: { what: "with the shelf open", does: openShelf } },
    { address: "/for-you", shows: "Games for you", knows: true },
    { address: "/for-you?show=rated", shows: "Your games", knows: true },
  ],
  "routes/about.tsx": [
    { address: "/about", shows: "How the score works" },
    { address: "/about", shows: "How the score works", after: { what: "while somebody searches", does: search } },
  ],
  "routes/privacy.tsx": [{ address: "/privacy", shows: "Contact and privacy" }],
  "routes/sign-in.tsx": [
    { address: "/sign-in", shows: "Sign in" },
    { address: "/sign-up", shows: "Save your 6 games", knows: true },
    { address: "/sign-in?forgot", shows: "Sign in" },
  ],
  "routes/open-mail.tsx": [{ address: "/sign-in/mail", shows: "This link is used up" }],
  "routes/connect.tsx": [{ address: "/use-with-ai", shows: "Bring your games to GoodPlay" }, { address: "/connect", shows: "This request has ended", signedIn: true }],
  "routes/account.tsx": [{ address: "/account", shows: "Your account", signedIn: true }],
  "routes/nowhere.tsx": [{ address: "/no-such-page", shows: "We don't know this page", status: 404 }],
};

/** Pages that nobody looks at yet, each with what to write here. Both tests fail as long as there is one. */
export const FORGOTTEN = new Map(
  routes.map(({ file }) => file).filter((file) => file.endsWith(".tsx") && !PAGES[file]).map((file) => [file, `Nobody looks at app/${file} yet. Add it to PAGES in test/pages.ts, such as\n  "${file}": [{ address: "/…", shows: "its heading" }],`]),
);
