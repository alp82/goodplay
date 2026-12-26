# A browser test

Real browsers open every page and walk through what people do. A page needs an entry in a table, and a journey is a file.

**Copy from:** [`test/pages.ts`](../../test/pages.ts) for a page, [`test/browser/journeys/sides.spec.ts`](../../test/browser/journeys/sides.spec.ts) for a journey.

## A page

Give it an entry in `PAGES` for each way that it can look: with games, without any, with `knows: true` for somebody who has said what they love, with `signedIn: true` for somebody with an account, and with `after` for what it looks like once somebody has done something. `npm run new -- page` writes the first one. That is all: the console, the width, contrast, the keyboard, thumbs and "reduce motion" are looked at for every entry. *Done when* `npm run test:browser -- --grep @<name>` passes.

## A journey

1. **Name what somebody wants**, in one sentence: "comes back from a game to the same place on the wall".
2. **Write it with `journey(…)`**, with the pages that it goes through. A change to one of those runs it.
3. **Find things as a person does**, by what is written on them: `getByRole("button", { name: "Undo" })`. A class only where nothing is written.
4. **Wait for what the page shows**, never for a time: `await shows(page, "All games")` for the heading, `await expect(…)` for anything else, `await still(page)` until nothing moves or is on its way.
5. **Break it on purpose** and see it fail with words that say what somebody would have seen. *Done when* it does, and passes ten times in all three browsers: `npm run test:browser -- journeys/<file> --repeat-each=10`.

## What helps

- `test.use({ phone: true })` is a phone with a finger: then `tap()`. `test.use({ said: { loved: [1, 2, 3] } })` is somebody who has said something.
- `trouble.expect(/…/)` when a request should fail. Anything else in the console, or any other request that fails, fails the test.
- `stranger` is a second person with a browser of their own.
- `signIn(page, anyMailbox())` on `/sign-in` asks for a link by mail and opens it. Every test has an address and a network of its own.
- [`planets.ts`](../../test/browser/support/planets.ts) has what people do on a planet: `planetIsThere(page)`, `comeNearer(page)` until a word is open, `left(page)` for how many games the line says are left, and `fillsTheWindow(page)`: nothing lies below a planet.
- `npm run test:browser -- --headed --project=chromium --workers=1` to watch it.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| A test waited for a time | Wait for what the page shows | guards |
| A key was pressed before the page listened | `open(page, …)` waits for that, and `page.goto` doesn't | By running it twenty times |
| "Back" came before the last step was in the history, because the words of a page answer before its address does | `await expect(page).toHaveURL(…)` first | By running it twenty times |
| A press right after a cover flew to its page was lost in WebKit | `await still(page)` before the next press | By running it twenty times |
| A change was built on the sentence as it was last drawn, and a page that draws late lost the step before it. On a fast computer nobody noticed | Build on what was asked for last: `go(change(latest.current))`. `slowToDraw(page)` holds back what the page draws until the test lets it go | A run on GitHub |
| A button shows only while the mouse is on its cover. `click()` found it moving, pushed the page to try again, and it was gone | Push the page first, then `hover()`, then `await still(page)` | By running it twenty times |
| A look began before the planet was there, and the line moved below it | `planetIsThere(page)`, which every page with `planet: true` waits for | A run on GitHub |
| A press on a planet hit the cover beside the one that was measured. A planet is one picture that glides on after a drag, and `still(page)` doesn't see that | `coverRests(page)` in [`corners.ts`](../../test/browser/support/corners.ts) waits until the signs on a cover stand | By running it ten times in three browsers |
| Something is there for a second only, and a slow browser came too late | `page.clock` holds the time still: "lets a card be picked by whoever can't decide" | By running it twenty times |
| "The page shows Farming" was no proof that a press counted, because the page before has the same heading | Wait for what only the next page has: its address, or `not.toHaveText(…)` of what was there | A run on a busy computer |
| A press hit what was just flying past: the field that moved away over a word, or the word that flew over the eye. The browser asks once more what lies below the finger when it lets go | What can be pressed lies above what moves (`z-index`), or what flies takes no press (`pointer-events: none`). In the test, stop that movement where it begins, and then press | By writing down each touch and what it hit |
| A page was left, or lost its network, while it loaded the styles of a part that comes late: "Unable to preload CSS" | `useLate(…)` in [`late.ts`](../../app/components/late.ts) brings such a part. In the test, `page.route(…)` with `abort` for its files, and look that the next press brings it | By pressing forty times in WebKit |
| `page.goto` was called off (`ERR_ABORTED`), because the page's own `history.go(-1)` had not come yet. On a phone each level of the planet is such a step | `await still(page)` before an address is opened or loaded again. It waits for these steps, too, and for the first pictures after a press | A run on GitHub, and then by calling both within 40 milliseconds of each other |
| A journey counted pictures of the planet, as many for each step as the longest way takes, and went all the way in and out again. Drawn seven times a second it ran into the limit of 90 seconds, which says no more than `page.evaluate: Test timeout` | Wait only as long as this one way takes, make two journeys of it, and draw half as many pixels where nobody looks at them: `takes(from, to)` and `deviceScaleFactor` in [`phone-wheel.spec.ts`](../../test/browser/journeys/phone-wheel.spec.ts) | A run on a busy computer, and then by writing down how long each step took |
| The window became narrower, and one picture later the look measured the eye of the planet, which was still where the wide window had it. "Sticks out 54 pixels", on a slow computer every time | `await still(page)` after `setViewportSize`. It counts anew from the first picture in the new size | A run on GitHub, and then by writing down where the eye is in each picture |
| "Back" was pressed as soon as the address was that of the game, while the browser still showed the list. The list then came back for a moment without its styles, because the tests go without the browser's store, and WebKit moved it by 186 pixels | `await still(page)` counts anew after another address, and never while one page goes over into the next. Where a test means the next page, it waits for something on it | Two runs on GitHub, and then by writing down each address, picture and style as it came |
| A sheet was measured before it held anything: it opens empty and out of sight, and its words come later. In WebKit it stood 28 pixels too low | Wait for what the sheet holds, then `await still(page)` | A run on GitHub, and then by writing down where the sheet is in each picture |
| The planet says a moment late that a word has closed, and the address followed it although somebody had gone forward again by then. The step was undone, and sometimes the word never came back | What is said about one place ends when somebody goes to another: `wasLed` in [`use-address.ts`](../../app/word-planet/use-address.ts). Ask the router where somebody is (`useRouter`), because the hooks are as late as the page. In the test, hold back the pictures and what React does later, as [`late.spec.ts`](../../test/browser/journeys/late.spec.ts) does | A run on GitHub, and then by holding both back for half a second |
| A wall was said to stand at 12.08 while the picture showed it rolling: two equal readings 300 milliseconds apart, and nothing drawn between them | `comesToRest(page, …)` in [`planets.ts`](../../test/browser/support/planets.ts) wants four equal readings with new pictures between them. `height`, `wallRests` and `coverRests` use it | A run on GitHub, and then by drawing only every 0.7 seconds |
| "The word flies over the eye" was true until the eye moved elsewhere | A journey about what covers something puts it there itself, and doesn't trust that it comes past | The merge with the phone's wheel |
| A journey pressed Escape while the planet of words was still on its way in. That leads back to where the way began, so it landed two levels out. `still(page)` doesn't see that way | Where movement isn't the point, `test.use({ contextOptions: { reducedMotion: "reduce" } })`: every level is there at once | A run on GitHub, and then by letting the planet draw only four pictures a second |
| A page came up under a mouse that lay on a cover already, and its signs never opened. The browser tells only once that a mouse comes to something, and nobody listened yet | The first move counts, too: `hearHands` in [`hands.ts`](../../app/corners/hands.ts). In the test, hold back the scripts with `holdBack` | A run on GitHub, and then by running it twelve times on two cores |
| An Enter right after the last letter did nothing: the page waited for an answer to the letters before it, and nobody wanted that one any more | Take what stands in the field at that moment, and ask for exactly that: `send` in [`games-named.tsx`](../../app/components/games-named.tsx) | A run on GitHub, and then by sending both in one go |
| WebKit said "Load failed" about a worker, but only when the page was left while covers still came. The worker caught a cover that doesn't come, and not one that breaks off half way. On a bad connection that cover would have been waited for forever | Reading an answer can fail as well as asking for it, so one `catch` stands behind both: [`unpack.worker.ts`](../../app/word-planet/paint/unpack.worker.ts) | A full run, and then by repeating the journey twenty times |
| Two presses in a row, and the page went where the first one led: the second changed only what the page keeps, because by the address that was still drawn there was nowhere to go. The test had taken a heading of the page before for the next page | The last press counts: ask the router where somebody is or is going, as `useAsked` in [`for-you.tsx`](../../app/routes/for-you.tsx) does. In the test, hold back both what is asked for (`holdBack`) and what is drawn (`slowToDraw`) | A run on GitHub, and then by holding both back |
| A press on a cover did nothing, one time in sixty. The signs came up under the mouse, or grew there, between press and release, so the click went to what lies around both | It was the page: a sign lets a press through that began beside it (`goesThrough` in [`hands.ts`](../../app/corners/hands.ts)). In the test, hold the time still between `mouse.down()` and `mouse.up()` | Two runs on GitHub, and then by writing down what each event hit |
