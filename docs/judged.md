# Judged lists

Three things recommend games: finding by feel, the similar games on a game's page, and the wall for somebody's own taste. For each of them there are questions, and judges said for every game that could answer one whether it does. So a change can be told from an improvement.

```sh
npm run judged                         # how good everything is, and what got better or worse
npm run judged -- show feel-021        # one open question with all its games, and the good ones that are missing
npm run judged -- --real               # the same with the whole catalog that .env names
```

It takes about a quarter of a minute and changes nothing. Without `--real` it measures with an extract of the catalog that lies in the repository, so everybody gets the same numbers in any worktree.

## Read the numbers

- **First 5, first 12:** the grades of the first games, beside those of the best twelve that the judges know of. 100 is as good as it gets, and a place that stays empty counts as a 0.
- **No fit:** of a hundred games that somebody gets to see, so many got a 0 from the judges.
- **Unjudged:** games that no judge has seen. They count neither as good nor as bad. Above 10% the other numbers mean little, so have them judged first.
- **Open and blind:** half of the questions may be looked at while something is mended. The other half only counts at the end.

## Before you change a word, a blend, a weight or a rule

1. `npm run judged`, and look at the open questions that do worst.
2. Mend a fault: a word that isn't understood, a blend that lacks something, a rule that shuts out good games. **A weight is an opinion, and it isn't tuned to win a point here.**
3. `npm run judged` again. What it names as worse needs a look, and the blind half has to go along with the open one. When only the open half gets better, the change fits the questions and not the people.
4. Have new results judged, see below, when more than 10% are unjudged.
5. `npm run judged -- save`, and commit `core/judged/lists/`.

`npm run verify` fails when a kind of recommendation falls more than a point below what was saved. `save` moves that limit. A lower one needs a commit that says why, in a line `Limit-Raised: <why>`.

## The blind half

**Nobody reads the blind questions**, their games or their reasons, and the command doesn't show them. They stand in `core/judged/lists/questions.tsv` with the word `blind`. Whoever looked at one, or changed something because of it, writes `open` there and has new ones written:

1. Somebody who doesn't know the search writes them. A fresh agent that is told to read no code is good enough. They go into the file unseen, half of them as `blind`.
2. `npm run judged -- names <folder>`, and another one names games for them out of their own head.
3. Judge them as below.

For players it is the same as in [taste.md](taste.md#before-you-change-a-number): their games stand in `core/taste/players.ts`.

## Have games judged

```sh
npm run judged -- sheets <folder> --real     # and once more without --real
npm run judged -- take <folder>
npm run judged -- extract --real             # puts newly judged games into the extract
npm run judged -- save
```

`sheets` writes a task and sheets into the folder. New questions get the games of five ways: today's answer, the likeness alone, IGDB's list, the best known of the genre, and what somebody named before seeing any list. The others get only what nobody has judged yet. The order is mixed, and nothing says where a game came from.

- Every sheet comes twice, `a` and `b`, for two judges who don't know of each other. A fresh agent for each, at most five at a time, and it is told nothing but to read `task.txt` and its own sheet.
- `take` checks that no game was forgotten, stores the grades, and writes a sheet for a third judge where two are two steps apart or more.
- "I don't know this game" is a grade of its own, `?`. When both say so, the game counts neither way.
