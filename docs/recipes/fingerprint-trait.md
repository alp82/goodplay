# A trait or a group in the fingerprint

More than 7,000 finished answers belong to the list as it is. They took days of writing and can't be fetched again.

**Copy from:** the test "two versions stand side by side, and writers get the one started last" in [`fingerprint-work.test.ts`](../../test/fingerprint-work.test.ts). How a list is run is in [fingerprints.md](../fingerprints.md).

## Do you need one?

Mostly not. A word, a blend of traits that exist, or another weight needs no writer: [alike-and-words.md](alike-and-words.md). A trait is right when no combination of others says it, and when a writer who knows the game can answer it.

## What you have to know

- **An answer belongs to one version of the list, for good.** A changed list needs a new version, and the program refuses anything else.
- **The new version starts empty.** Old answers stay beside it and don't move over by themselves.
- **The version that was started last is the one for writers.** The pages stay with the one before until the new one has half as many fingerprints. Then `/feel`, "For you" and the words on every game's page know only the games that the new one has. Starting the old list again brings the others back, and no answer is lost.

## Steps

1. **Make a backup** and put it somewhere else: `npm run fingerprint -- backup`. *Done when* it says how many answers are in it, and that is all of them.
2. **Write the new list** as a copy of the old one, with a new `version`. Only add. An address that disappears takes words, blends and weights with it. *Done when* `npm run fingerprint -- check <file>` finds no mistake.
3. **Describe the trait for a writer:** what 0, 3, 7 and 10 mean, with a game for each. *Done when* two writers who judge the same 20 games are less than one step of the rubric apart on nearly all of them.
4. **Try all of it on a copy** of the database, made with `pg_dump` under a name of your own that begins with `goodplay_`. *Done when* `npm run feel` there names no lost address.
5. **Decide what happens to the old answers.** Nothing in the code carries them over yet. Whoever builds that copies each answer to the new version and names the new traits as unknown, which every calculation understands. The originals stay as they are. *Done when* a test starts a second version, carries answers over, and gets the same fingerprints as before for all old traits.
6. **Only then start it on the real database.** Pages take it when it has half as many fingerprints as the old one, so carry the old answers over at once. *Done when* `/feel` finds as many games as before.
7. **Give the trait its words:** `app/feel/words.ts`, `core/feel/other-words.ts`, and the group's weight in `core/feel/weights.ts`. A group without a weight counts 1.

## Check

`npx vitest run test/fingerprint-*.test.ts test/feel.test.ts test/feel-words.test.ts`, then `npm run feel` and `npm run taste` on the copy, before and after.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| Writers named choices that the list doesn't have, and whole answers were thrown away | They are left out and counted. `status --words=50` shows what a next list should have | fingerprint-answers |
| New fingerprints came in between two steps of one search | Read them once for each request, and pass them on | feel |
| Scores between two rubric steps meant something else to each writer | Describe the steps, three or four points apart | fingerprint-opinions, `settle --traits=20` |
| A choice says nothing alone: "flat" or "reduced" | Give it words that stand without the group's name | By eye |
