# An answer about somebody's own games

What somebody loves is theirs. The server works something out from it, answers, and forgets it. Only an account keeps the list, and only because they asked for that: [account.md](account.md).

**Copy from:** `match` in [`app/routes/taste.ts`](../../app/routes/taste.ts), with `matchFor` in [`answers.server.ts`](../../app/taste/answers.server.ts), and how `<OwnTake>` in [`own-take.tsx`](../../app/components/taste/own-take.tsx) asks for it.

**Only what somebody said about one game?** That needs no server. On a cover it is `<Corners game>` ([`corners.tsx`](../../app/corners/corners.tsx)), beside a `<Cover>` in the element with `data-game`. Elsewhere it is `useOwnWords` and `sayWord` in [`store.ts`](../../app/taste/store.ts), see [taste.md](../taste.md#what-is-said-about-a-game).

## Steps

1. **Work it out in `core/taste/`** from a `Taste`, without the database if you can. *Done when* a test in `test/taste.test.ts` checks it with a few made-up games.
2. **Add an answer to `ANSWERS`** in `app/routes/taste.ts`. Only this route reads the form. [Bringing Steam games](../taste.md#bring-steam-games) has a separate return from Steam and never reads the form. It reads what else it was sent as `unknown`, and limits every list. If it compares games, it goes through `QUESTIONS` in [`questions.ts`](../../app/calculating/questions.ts), so that a worker does it and no page waits. *Done when* nonsense gets a 400 without a word.
3. **Add its name to `WHATS`** in [`taste-pages.test.ts`](../../test/taste-pages.test.ts), and a call to the test that listens to the log. From then on that file checks that nothing is stored, logged or kept on the way. *Done when* it fails if you add a `console.log` of the form, and passes without.
4. **Ask with `useAnswer`** from [`ask.ts`](../../app/taste/ask.ts). It sends the games in the body, without their names. *Done when* the network list shows a `POST` to `/taste/…` and no game in any address.
5. **Say it in words, never as a number or in the ring.** Those belong to critics and players. The person's color is the pink `--you`.
6. **Think of whoever has said nothing yet.** With fewer than three loved games there is no taste. Say what is missing, with a button.
7. **Every word can be taken back**, with "Undo" and Ctrl+Z, through [`store.ts`](../../app/taste/store.ts).

## The rules that a test can't see

- Nothing about a person goes into an address, a title, a cookie, a cache on the server or an error. An address ends up in logs and in the history.
- The page itself is the same for everybody. What is theirs comes after it has opened.
- What fits them comes with a reason that they recognize: a game they loved.

## Check

`npx vitest run test/taste.test.ts test/taste-pages.test.ts`. After a change to a number, `npm run taste` and `npm run judged` before and after. Only the blind players count.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| The router asked for pages ahead, with the addresses of somebody's games | `routeDiscovery` stays at "initial" | taste-pages |
| An error of the database held the games that were asked for, and went to the log | Log the error's name only | taste-pages |
| One "not for me" pulled every similar game down | It counts as less sure than "loved it" | taste |
| The wall changed while somebody was saying something about it | It stays until they press "Show new games" | By eye |
| What somebody typed to name a game stood in an address, like any other search | Ask with `askOnce("named", …)`, in the body | taste-pages |
| One long list held up every page | It is worked out in a worker, and the queue has an end | busy |
| One stranger took every place in the queue | Ask with `visitorOf(request)`, which says for which network it counts | crew, busy |
| Fingerprints arrived between two questions, and a search mixed old and new | Take `feel` from the taste, and pass it on | feel |
