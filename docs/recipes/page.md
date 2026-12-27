# A page, or a block on a page

**Copy from:** [`app/routes/charts.tsx`](../../app/routes/charts.tsx) for a page with a wall, [`app/components/feel/first-games.tsx`](../../app/components/feel/first-games.tsx) for several blocks below each other.

First ask [will they like this?](../liked.md) A page answers one question. If you can't say it in a few words, it is a block on another page. From [look.md](../look.md) a new page needs only "Nothing needs explaining" and "How big a cover is".

## A page

1. **Make it:** `npm run new -- page <name> --title="…"`. *Done when* its test passes.
2. **Write its texts** in `app/texts/<name>.ts`, [in English and in German](language.md). The scaffold makes the file. *Done when* `test/german.test.ts` passes.
3. **Ask for the data in the loader**, through a function in `core/catalog/`. The page has no SQL. A new question is [a recipe of its own](catalog-question.md). *Done when* the page's test names the games that should hang there.
4. **Put everything that somebody chooses into the address.** Then "back", a shared link and a reload work. Links to games and lists go through `withSide`, so that the chosen side stays. Would somebody want only the games for their console, or for the two of them? Then it takes what `readAmong` reads, with the form in [`among.tsx`](../../app/components/feel/among.tsx). *Done when* a test opens the page by its address alone.
5. **Say when the server needn't be asked.** Picking critics or players changes only sizes. See `shouldRevalidate` in the example. Skip this if scores choose or sort the games.
6. **Write the empty state** with `<EmptySpot>`: a few words, and a button to a place that has something. *Done when* a test opens the page without a result.
7. **Lead to it** from where somebody has the question, right beside the games that raise it. The header is full on a phone: a name there has to take the place of another.
8. **Say what search engines should know**, with `<PageHead>`: a title, a sentence about the page, and as `path` the one address for everything that shows the same. A page with endless mixes, or about one person, has `path={null}`. If its mixes are slow to make, `app/routes/robots.ts` keeps programs from them. A page that everybody should find goes into `PAGES` in `app/routes/sitemap.ts`. A page with its own shared picture needs a key in `app/share/address.server.ts` and a subject in `app/share/prepare.server.ts`. All others keep the start picture. *Done when* `test/search-engines.test.ts` has a line for it.
9. **Give it an entry in [`test/pages.ts`](../../test/pages.ts)** for each way that it can look, also the empty one. Browsers open it then ([recipe](browser-test.md)). *Done when* `npm run test:browser -- --grep @<name>` passes.
10. **Look at it** at 1366 by 700, at 1920 wide and at 390 by 664. *Done when* the answer is on the first screen of each. If the demo has too few games for that, change some rows in `goodplay_demo` and run `npm run rebuild`.

## A block

1. **Put it below the page's own question**, with a heading that names it: "High scores", "Just out". A side matter is a `<Strip>` and not a second wall.
2. **Ask in the same `Promise.all`** as the rest of the loader, so that the page waits once.
3. **Leave it out when it is empty.** No heading over nothing, except where the gap says something, as on a game without a score.
4. *Done when* the page's test checks it with data and without.

## Check

`npx vitest run test/<name>-page.test.ts test/pages.test.ts`, then your eyes. `npm run verify` wants every page in `PAGES` in `test/pages.ts` and its weight in `verify/budget.json`, and says what to write there.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| A page with a width of its own, in the middle. The header and what stood below it jumped from page to page | `main` gives every page its edge and its reach. Make a text narrower with `max-width`, and leave it at the left | `journeys/header` |
| A sentence that explains how the page works | Change the page until it needs none | By eye. Show a picture of it to somebody new |
| A small thing with a long word made a phone's page wider than the phone | `min-width: 0` on what stands in a row | browser, when the made-up catalog has such a word |
| A picture behind every cover was loaded at the start, 42 of them on a phone | Load what is in sight. `<Cover>` does | By eye, in the network list |
| Asking for a link's page ahead of time put somebody's own games into addresses | Leave `react-router.config.ts` as it is | taste-pages |
| A score without "made up" beside it | `<Score>`, or `<MadeUp />` beside anything else that shows one | pages, for the pages it lists |
| One tap did two things: it stopped the cards and opened a game | Listen to `click`. Safari gives the tap to whatever lies there when the finger leaves | By eye, on a phone |
