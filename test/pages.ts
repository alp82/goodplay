import routes from "../app/routes.ts";

/** One page as a visitor meets it. */
export interface Visit {
  address: string;
  /** Its heading, so that an error or another page isn't taken for it. */
  shows: string;
  /** They have said what they think of some games, so the page is about them. */
  knows?: true;
  /** They have an account and are signed in. */
  signedIn?: true;
  /** What the server answers, where that isn't 200. */
  status?: number;
}

/**
 * Every page of app/routes.ts by its file, with each way that it can look. The
 * tests open all of them: test/every-page.test.ts reads what the server sends,
 * and test/browser/every-page.spec.ts looks at them in a browser. All games are
 * made up, and test/support/described.ts says what is known about them.
 */
export const PAGES: Record<string, Visit[]> = {
  "routes/start.tsx": [{ address: "/", shows: "The bigger the cover, the better the game" }],
  "routes/games.tsx": [
    { address: "/games", shows: "All games" },
    { address: "/games?sort=best&side=critics", shows: "The highest scores from critics" },
    { address: "/games?q=nothing-like-this", shows: 'Games for "nothing-like-this"' },
  ],
  "routes/game.tsx": [
    { address: "/game/1-ashfall-keep", shows: "Ashfall Keep" },
    // In front of a wide picture, and with what a visitor thinks of it.
    { address: "/game/2-ashfall-keep-ii-the-thaw", shows: "Ashfall Keep II: The Thaw", knows: true },
    // Without a cover, and nobody has voted.
    { address: "/game/35-brick-drop-40", shows: "Brick Drop 40" },
  ],
  "routes/feel.tsx": [
    { address: "/feel", shows: "What do you feel like playing?" },
    { address: "/feel?like=1&more=feel.tension&less=fight.amount", shows: "Like Ashfall Keep, but more tension and less fighting" },
    { address: "/feel?lots=feel.coziness&lots=feel.fear&from=1950&to=1951", shows: "A lot of coziness and a lot of fear" },
  ],
  "routes/draw.tsx": [
    { address: "/draw", shows: "Turn over your next game" },
    { address: "/draw?feeling=feel.tension&deed=move.exploring&place=world.places.farm", shows: "Play one of these games" },
    { address: "/draw?feeling=feel.fear&deed=move.racing&place=world.places.ship", shows: "No game has all three" },
  ],
  "routes/for-you.tsx": [
    { address: "/for-you", shows: "What have you loved?" },
    { address: "/for-you", shows: "Games for you", knows: true },
    { address: "/for-you?show=rated", shows: "Your games", knows: true },
  ],
  "routes/about.tsx": [{ address: "/about", shows: "How the score works" }],
  "routes/privacy.tsx": [{ address: "/privacy", shows: "Contact and privacy" }],
  "routes/sign-in.tsx": [
    { address: "/sign-in", shows: "Sign in" },
    { address: "/sign-up", shows: "Save your 6 games", knows: true },
    { address: "/sign-in?forgot", shows: "Sign in" },
  ],
  "routes/open-mail.tsx": [{ address: "/sign-in/mail", shows: "This link is used up" }],
  "routes/account.tsx": [{ address: "/account", shows: "Your account", signedIn: true }],
};

/** Whoever runs the made-up site. Only then it has a page about privacy. */
export const OWNER = {
  GOODPLAY_OWNER_NAME: "Anna Example", GOODPLAY_OWNER_ADDRESS: "Some Street 1, 12345 Some Town, Germany", GOODPLAY_OWNER_MAIL: "anna@goodplay.example",
  GOODPLAY_HOSTED_BY: "Some Servers, Germany", GOODPLAY_MAILED_BY: "Some Mails, France",
};

/** Pages that nobody looks at yet, each with what to write here. Both tests fail as long as there is one. */
export const FORGOTTEN = new Map(
  routes.map(({ file }) => file).filter((file) => file.endsWith(".tsx") && !PAGES[file]).map((file) => [file, `Nobody looks at app/${file} yet. Add it to PAGES in test/pages.ts, such as\n  "${file}": [{ address: "/…", shows: "its heading" }],`]),
);

/** What stands there when an address leads nowhere. It belongs to no route. */
export const NOWHERE: Visit = { address: "/no-such-page", shows: "We don't know this page", status: 404 };
