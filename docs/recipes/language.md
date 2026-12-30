# A text, in English and in German

**Copy from:** [`app/texts/riddle.ts`](../../app/texts/riddle.ts) for short ones, and [`app/texts/sign-in.tsx`](../../app/texts/sign-in.tsx) for sentences with a link in them.

Every text that somebody reads or hears stands there twice, side by side:

```ts
export const nextGame = both("Next game", "Nächstes Spiel");
export const games = both((count: number) => `${inDigits(count)} ${count === 1 ? "game" : "games"}`, (count) => `${inDigits(count)} ${count === 1 ? "Spiel" : "Spiele"}`);
```

The site is built once for each language, and [`cut.ts`](../../app/texts/cut.ts) leaves only one of the two in each build. So `both` costs nothing, and no page sends the other language. The German site lies below `/de`, with the same slugs. A language has no setting: it is public with the first release that has all its texts.

## Steps

1. **Write it into the file of its area** in `app/texts/`, and use it as `say.nextGame`. `core/` writes `both(…)` right where the text is needed, because it has no pages. *Done when* the types are fine: a missing German text fails them.
2. **A sentence stays whole.** What the program fills in is an argument, also a link: `(link: ReactNode) => <>Before {link} after</>`. Never put a sentence together from pieces, because German has another order.
3. **Plurals and gender belong to the language.** Each side decides for itself with `count === 1`.
4. **Numbers, dates, lists and order** take `inDigits`, `inQuotes`, or `new Intl.ListFormat(LANGUAGE)`, all with [`core/language.ts`](../../core/language.ts). The browser's own language is another one, and the server's too.
5. **A link** is `<Link>`, `<Form>`, `navigate` or `redirect` with the address as it is in English. They add `/de` themselves. A plain `<a>`, `<form>` or `fetch` needs `ROOT` in front. `useLocation()` gives a path without `/de`. `request.url`, `location`, `router.state` and `shouldRevalidate` give one with it, so ask `withoutRoot` first.
6. **What comes from a source and has no German** gets `lang="en"`, as `langOf` in [`summary.ts`](../../app/components/summary.ts) does it. What a game is about comes through `summaryOf` there, and only there: Steam's German text, or else the English one.
7. **Look at it at 390 pixels.** German words are longer. Take a shorter word first. If there is none, `:lang(de)` with a narrower `font-stretch`, before a smaller type. *Done when* `npm run test:browser -- german` passes.

To see it: `GOODPLAY_LANGUAGE=de npm run dev -- --port 15480`, and open `/de`. This server has one language, so the link to the other one leads nowhere there. `npm run build` always makes both, and `npm start` serves both.

## Which language a visitor gets

[`language-choice.ts`](../../app/language-choice.ts) decides it on the server, before a page is made, so nobody sees the wrong one first.

1. **An address with its language in it keeps it.** `/de/games` is German for everybody.
2. **What somebody chose at the top of a page** wins everywhere else. The cookie `goodplay.language` keeps it for a year, and the privacy page says so.
3. **Without a choice the browser decides**, by the order in its `Accept-Language`. Who says nothing, as search engines do, gets English.

It is a redirect that nobody keeps, with all that stands in the address. Only pages have it, and only when somebody comes from outside: whoever goes on inside of the site stays in the language that they read. Links from mails and ways back from signing in and from Steam stay as they are too. **A new page needs its address in `PAGES` there**, and `test/language-choice.test.ts` says so when it is missing.

**A new language** goes into `LANGUAGES` in [`core/language.ts`](../../core/language.ts), and the types name what it lacks, such as its own name for the switcher. Its flag stands in `app.css` below `.languages`.

## How the German sounds

- **"du"**, short, the way people who play talk. Say the same thing, not the same words.
- **English words that players use stay:** Koop, Indie, Roguelike, Cover, Publisher.
- **The same word for the same thing:**

| English | German |
|---|---|
| critics, players, score | Presse, Spieler, Wertung |
| By feel, All games, Top games, For you | Nach Gefühl, Alle Spiele, Top-Spiele, Für dich |
| Loved it, It was fine, Not for me | Liebe ich, War okay, Nichts für mich |
| Want to play, Playing, Finished, Stopped, Played | Will ich spielen, Spiele ich, Durchgespielt, Weggelegt, Gespielt |
| review, vote, rating | Kritik (by the press) or Rezension (on Steam), Stimme, Bewertung |
| sign in, account | anmelden, Konto |
| age, age rating, for 6-year-olds | Alter, Altersfreigabe, für 6-Jährige |
| made up | erfunden |

- **Names stay:** platforms, studios, prizes, GoodPlay, and a game that has no title of its own in Germany. Where it has one, a German page shows that ([`german-titles.ts`](../../core/catalog/german-titles.ts)). The search compares games by their own names, so an answer goes through `inOwnTitles` ([`titles.server.ts`](../../app/titles.server.ts)) last, right before it leaves the server.
- What programs and logs say is English only: `core/log.ts`, the tools of `/mcp`, errors that nobody sees.

## The words of the search by feel

- **Both names stand in one line**, `=with drones / mit Drohnen`, inside of `named(…)`. [`cut.ts`](../../app/texts/cut.ts) takes the German ones out of the English build. The English name stays with the German one as `en`: slugs, addresses and pictures come from it. Never make one from `text`.
- **Write it as players say it**, short, with a small letter where it is no noun, and with no article in front. Read its whole group once more, because related words are chosen together. *Done when* `npx vitest run test/german-words.test.ts` passes: no doubles, not too long, every letter drawn. For a new letter run `node app/word-planet/letters.mjs`, which leaves the English ones where they are.
- **A trait without a place on the planet** gets its German name in [`rare-names.server.ts`](../../app/feel/rare-names.server.ts).
- **No sentence may need another ending for a word.** Behind "Spiele" only stands what begins with "mit", "in" or the like. Everything else comes behind a colon: "Die besten Spiele mit Drohnen: Gemütlichkeit und Bauen". Before a word stand "mehr", "weniger", "kaum", "jede Menge", and "ohne" through `behind` in [`sentence.ts`](../../app/texts/sentence.ts).
- **What somebody types is read in English.** [`german.ts`](../../core/feel/german.ts) says a German sentence in English first, with the words of [`german-words.ts`](../../core/feel/german-words.ts), and `understand` and `readText` read that. An English sentence goes the same way as on the English site. For a wish that isn't understood, add a word to the line with its meaning. *Done when* `npx vitest run test/german-search.test.ts` passes.
- **The workers answer both sites and say the English names.** [`own-words.server.ts`](../../app/calculating/own-words.server.ts) puts the German ones in afterwards.

## Check

`npx vitest run test/german.test.ts` opens every page in both languages, and whatever says the same twice has to be a name. `test/browser/german.spec.ts` does it with scripts, and looks whether each text has its place. The guard `languages` finds a text that stands in one language, the build one that a page sends without need.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| All texts in one file. Each page then carried those of all others, 3 to 8 kB | A file for each area, cut as the scripts of the pages are. A text that two pages use goes where both look already | build, by weight |
| A style for `nav[aria-label="Order"]`. In German four tabs ran into one word | A class | guard |
| A limit or a cache in a variable of a module. English and German are two builds in one server, so it was there twice | `inCommon` of [`core/in-common.ts`](../../core/in-common.ts) | By eye |
| The process that draws the shared pictures wrote its own words on them. It draws for both sites, so the first one to ask chose the language for all | Hand the words over with the job, as `Spoken` in [`subject.ts`](../../app/share/subject.ts) does. A process or a worker says nothing itself | german-accounts |
| `both()` inside of another one. Only the outer one is cut | Take the inner one out | build |
| For sign-in, Google, Discord and Steam know one address to come back to. It is the English one, so the way on has to carry its `/de` | `ROOT` in what `leaveFor` remembers | accounts, and by eye |
| The server gave the German build only `/de` and what lies below `/de/`. Between pages the browser asks for the start page at `/de.data`, got the answer of the English build, and showed an error | `app/serve.ts` names all three. Open a new kind of address by a press too, and not only by a fresh load | language-choice, journeys/languages |
| Steam import comes back to the current language. Adding `ROOT` to the redirect gave `/de/de/for-you` | Give `redirect` the path without `ROOT`. The router adds the language even to a hand-written `Location` header | german-accounts |
