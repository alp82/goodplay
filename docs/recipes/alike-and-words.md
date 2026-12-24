# A reason why games are alike, or a word for a feel

Two different things carry words about games. Pick the right one first:

| You want | It lives in | Needs |
|---|---|---|
| A reason from IGDB's genres, themes and keywords: "shares portals" | [`core/similarity/vocabulary.ts`](../../core/similarity/vocabulary.ts) | `npm run rebuild` |
| A word that people type on the start page: "cozy", "easy" | [`core/feel/other-words.ts`](../../core/feel/other-words.ts) | nothing |
| One word for what the list has in several places: "ships" | [`core/feel/blends.ts`](../../core/feel/blends.ts) | a measurement |
| The word that a page shows for a trait | [`app/feel/words.ts`](../../app/feel/words.ts) | nothing |
| Something that no writer was ever asked | [fingerprint-trait.md](fingerprint-trait.md) | thousands of new answers |

Since fingerprints decide what is alike, IGDB's terms matter only for games that nobody has judged yet.

## A reason from IGDB's terms

1. **Count it on the real catalog.** What a handful of games have is trivia, and what thousands of every kind have says nothing. The 3,800 most used keywords were all looked at in December 2026, so a missing one may have been left out on purpose.
2. **Add a row to the table it belongs to**: `PLAY`, `SUBJECT` or `STYLE`. On the left is the word on the page, on the right are IGDB's other spellings. It has to read well after "shares". `SCENERY` and `SILENT` are for what helps to rank and isn't said. `COVERS` says that a word includes a wider one.
3. *Done when* the module loads, because it refuses a spelling that stands twice, and `test/similarity.test.ts` passes.

## A word that people type

1. **Add it to `OTHER_WORDS`** under the address of its trait or blend. A minus in front means the opposite: "easy" is less of "How hard it is".
2. *Done when* typing it on the start page offers the right thing, typing half of it does too, and `npm run judged` names no question that got worse.

## A blend

1. **Name its parts by address.** What is only a place or a detail gets a factor, such as `*0.5`: a game with a ship among many places is less than a game about sailing.
2. **Give it a word** in `app/feel/words.ts` that fits after "more", has no comma, and is the only one of its kind in the group.
3. *Done when* the ten best games for it on `/feel` are the ten that you would name, and neither `npm run feel` nor `npm run judged` is worse.

## Check

`npx vitest run test/similarity.test.ts test/feel.test.ts test/feel-words.test.ts`. Run `npm run judged` before and after every change here: [judged.md](../judged.md) says how to read it, and which questions nobody looks at. For a blend or a weight run `npm run feel` and `npm run taste` too, on the same day, and compare. The numbers from last week had fewer games.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| Reasons such as "british accent", straight from IGDB's keywords | Only words that are in the table are said | similarity |
| Two spellings counted as two reasons for one thing | Put them in one row | similarity |
| A ship among nine places made a game "about ships" | A factor below 1 for places | feel |
| "No fighting" found games with a little of it | "No" means none. Nobody forgives a wrong one | feel |
| Unknown was taken for "has none" | Unknown is its own answer, and the page says "maybe" | feel |
| A word was tuned until one example came out right | Look at `npm run judged` as a whole, and at the blind half | judged |
| "Career" was taken for "car", and "rules" for "rule over people" | A new word is tried in a sentence, and with the words that look like it | judged |
