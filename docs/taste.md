# Somebody's own taste

Somebody says what they think of games they have played, and GoodPlay finds games for them. This explains where their list lives, how a taste is learned from it, and how we know that it works. How the pages look and move is in [`look.md`](look.md#games-for-you).

## The first visit

[Setup](../app/components/taste/setup.tsx) opens above the start for an empty list. It stays put while somebody rates covers. Skip or Done leaves a mark in this browser (`goodplay.setup`). A returning player can open it with the button beside the tabs or beside the question. The link then carries `setup=1` so the strip stays open across builds.

The language links are [the same as at the top](../app/components/languages.tsx). They keep the filters, including one `platform` per choice, in the address. Both the recommendations below the shelf and the wall accept a game on any of them, including a port. A choice of how to play must hold on one of those platforms. With none checked, any platform will do. The covers that ask stay the same. Without a Steam key those two choices still work.

## Connect Steam

The button in setup says “Connect Steam” and “Import my games”. On a trip to Steam the tab keeps the platforms beside the visit mark. Only a return to the same visit takes them back to the address. [One trip to Steam](accounts.md#steam) brings the public part of the library. A successful import opens Your games. A new success replaces the earlier import, including its hours and date. Private or empty libraries, hidden or zero times, no matches, cancellation and errors leave the last successful import alone and show a message on the start.

[`library.ts`](../core/steam/library.ts) matches positive lifetime minutes in memory against the catalog’s verified Steam ids. Ports go with their game. Ambiguous matches, editions, add-ons and games outside the public catalog stay out. Distinct apps for one game contribute their combined minutes. Most minutes first, including within a displayed hour. The page can also show the least played first.

“From Steam” shows 24 games per page. [The start](../app/components/taste/steam.tsx) deals from that same list. “Usual games” changes just the row. Leaving during an import cancels it. Both views leave out any game with a state or opinion. Taking back the last word about a game brings it back to this group the next time the groups are drawn.

In Your games and Want to play the signs follow every change. The lists and their counts use the words as they stood on entry, at the last page turn or when the order changed. [The next page](../app/taste/own-lists.ts) leaves out the games on earlier pages by id. Counting 24 places from the start again would skip games after some of those 24 moved.

The menu beside the import date offers “Remove Steam games” even without an account. After confirmation it takes the entire import away, including hours behind rated games, with one Undo for that removal alone. After a newer import or a disconnect it says that it is too late. The ratings stay. When imports from different days come together, the dates beside the group span the earliest and latest imports.

The browser leaves these games out of the wall and its six suggestions. The [saved triples](../core/taste/imported.ts) never enter the taste form, the scoring or the choice of similar games. Only rating a game teaches the taste. The browser asks for the covers on display by catalog number in a POST body, without hours.

## Where the list lives

In the storage of their browser, under `goodplay.taste`. A new catalog adds its own [suffix](accounts.md#one-list-on-every-device) to each list entry, including `goodplay.steam` for the [imported group](accounts.md#steam). [`core/taste/verdicts.ts`](../core/taste/verdicts.ts) has its form: the games with an opinion and a time each, where somebody is with a game, and the words they took out.

**Without an account it is nowhere else.** Somebody with an account has a copy there, so that all their devices show the same, see [`accounts.md`](accounts.md#one-list-on-every-device). How a taste is learned is the same for both:

- **The server works everything out anew for each question.** A page sends the list along in the body of a `POST` to `/taste/games`, `/taste/ask`, `/taste/match`, `/taste/cards` or `/taste/feel`, also for somebody with an account. The names of the games stay in the browser. What somebody types to find one goes the same way, to `/taste/named`.
- **A worker calculates it**, beside the thread that makes the pages ([`app/calculating/`](../app/calculating/crew.ts)), so a long list holds up nobody else. When too many wait, the next one gets a 503, and the page offers to try again. One network can take every place only while nobody else asks.
- **Nothing of it stays there.** No table, no log, no copy in between. The worker keeps nothing of a question either, and says only the name of an error. An error logs only its name, because one from the database can hold the games that were asked for. What the server keeps in memory is how alike games are, which says nothing about a person.
- **`test/taste-pages.test.ts` compares every table** before and after all these questions, and searches everything that was logged, also when the database breaks.

## What is said about a game

Two things, and each is changed and taken back for itself:

| | Words | Says |
|---|---|---|
| **Opinion** | Loved it, It was fine, Not for me | What they think of it |
| **State** | Want to play, Playing, Finished, Stopped | Where they are with it |

- **Whoever has an opinion has played it**, also without a state. So an opinion ends "Want to play". Who says that afterwards wants to play it once more, and the opinion stays. A cover shows both, the state in its left corner and the opinion in its right one.
- **"Played" was a fifth state, and is no longer offered** since 25 December 2026. What was saved stays, counts as played, and can still be sent by a page that was open before. Only such a game shows the sign, so that it can be taken back. Any other state replaces it.
- **A state alone says nothing about love**, so nothing is learned from it. But a game that somebody plays or has played is no longer suggested. It can still be asked about at the start.
- **A cover needs one part**, `<Corners game>` from [`corners.tsx`](../app/corners/corners.tsx), and `<Wall>` and `<Brick>` have it already. For anything else [`store.ts`](../app/taste/store.ts) has two functions: `useOwnWords(id)` gives `opinion`, `state` and `isPlayed`, and `sayWord` changes them. The same word again takes it back. The text and the sign of all eight are `SAYS` in [`words.ts`](../app/taste/words.ts). For a whole list there is `playedIn(form)`, and `ownLists(form)` for the lists of "Your games".

**"Want to play" was one of four opinions until December 2026**, and a page from then can stay open for weeks. It writes the list anew and drops what it doesn't know. So:

- States have an entry of their own in the browser, `goodplay.states`, and a table of their own.
- A game that somebody wants to play and has no opinion about also stands among the opinions, as "want". That is only a mark for older versions, and the state counts. `formOf` in `verdicts.ts` sets it, and `markWants` in [`marks.ts`](../core/accounts/marks.ts) does in the database.
- What an older page says is read back by `withStates`. What an older server writes is taken over by the trigger of migration 020.
- [`test/states.test.ts`](../test/states.test.ts) has word for word what those say. When nobody can have such a page any more, a new migration can remove the trigger and the marks.

## How a taste is learned

[`core/taste/learn.ts`](../core/taste/learn.ts) needs only the fingerprints and the year of each game. It is a Gaussian process, a common way of guessing a whole landscape from a few points.

1. **Every game is an arrow from the middle of all games** ([`space.ts`](../core/taste/space.ts)). So "has fighting, like nearly every game" says nothing, and "no fighting at all" says a lot.
2. **Every verdict pulls the games around it up or down**, and only those near it. Somebody who loves cozy farms and horror gets both, and not what lies between them. Several verdicts about much the same game count together little more than one.
3. **Games of the same time say more about each other.** Half of what one says about another fades with the years between them.
4. **"Not for me" weighs less and reaches less far than "loved it".** People drop a game for one small reason, and that says little about the games around it.
5. **How good a game is counts a little.** It decides between games that fit the same. How well a game is known doesn't count, or the wall would show what everybody knows.
6. **A word that somebody took out** no longer makes two games alike. The form can also say that they go for a trait or that it puts them off, and then it counts for itself. No page asks for that at the moment.

From the same numbers come the kinds of games they love ([`strands.ts`](../core/taste/strands.ts)), the wall with a fair share for each kind and a long shot now and then ([`wall.ts`](../core/taste/wall.ts)), the words on a game's page ([`match.ts`](../core/taste/match.ts)) and the next question at the start ([`ask.ts`](../core/taste/ask.ts)).

No code there knows a particular trait, and a game counts as soon as it has a fingerprint. Until then a verdict about it waits.

## How we know that it works

There are no real ratings to measure with. So 55 invented players in [`players.ts`](../core/taste/players.ts) and [`blind-players.ts`](../core/taste/blind-players.ts) say what they love, find fine and don't want. `npm run taste` hides a quarter of what each of them said, four times, and looks where the loved games turn up among all the others. It takes a few seconds, reads the catalog and changes nothing.

Measured on 23 December 2026 with 8,453 games, for 34 of the 36 players whom nobody had looked at while the numbers were tuned. Hardly any games of the other two have a fingerprint yet:

| What picks the games | Hidden games among the first 24 | Among the first 100 | How often before a game that wasn't for them |
|---|---:|---:|---:|
| Their taste | 27% | 51% | 76% |
| Their taste, mixed for the wall | 31% | 47% | 75% |
| Games most like the loved ones | 24% | 45% | 67% |
| The best known games | 3% | 9% | 22% |
| The best scored games | 2% | 9% | 37% |

- **The more games, the lower the first two columns.** For the first 14 blind players they said 32% and 62% with 2,328 games and 17% and 41% with 8,453, because more games compete for the same places. The newer players have narrower tastes, and more of theirs is found. So compare only numbers from the same day. The last column stays about the same.
- **It learns fast.** With one loved game, and nothing else said, 25% of the others are among the first 100. With three it is 38%, with eight 49%.
- **Several tastes stay apart.** For players with more than one, 98% of the kinds that were found hang among the first 24.
- **The words on a game's page hold.** Over the first 33 players, they liked 96% of the hidden games that got "Made for you", 81% of "Your kind of game", 52% of "Worth a look", 38% of "Could go either way" and 24% of "Probably not for you".

### Before you change a number

- **Only the blind players count.** The other 19 were used for tuning, and the taste does better with them (63% among the first 100).
- **Whoever tunes with a blind player has used them up.** Move them to `KNOWN` and have new ones written by somebody who doesn't know the method. This has happened once.
- **Look at each player, and not only at the average.** `npm run taste` lists them all.
- **`npm run judged` asks something else:** whether a judge who reads what a player said finds the wall fitting. Run both, see [`judged.md`](judged.md).
- **Measure the words again** when `value` or `doubt` changes. Their limits are in `match.ts`.

### What it can't do

- **A taste without a pattern stays hard.** The invented ninth-grader loves Fortnite, Roblox, Undertale, Geometry Dash and Five Nights at Freddy's: what friends play, and what one hears about at school. These games have less in common than those of anybody else, and among 2,328 games about 29 others were nearer to each of them than the next one they love. Among the first 100 are 38% of the hidden ones. All their games have a fingerprint, so more fingerprints don't change that.
- **It knows a game and not the evening.** For that there is `/feel`, where "Your taste" puts both together.

### Tried and left out

- **How famous the loved games are**, as a trait of the person. It helped the ninth-grader (43%) and did nothing for the players nobody had looked at.
- **How well a game is known**, for everybody. Invented players mostly name famous games, so it looks good in the numbers and makes the wall worse.
