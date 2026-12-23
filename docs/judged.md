# Judged lists

Three things recommend games: finding by feel, the similar games on a game's page, and the wall for somebody's own taste. For each of them there are questions, and judges said for every game that could answer one whether it does. So a change that makes recommendations better can be told from one that makes them worse.

```sh
npm run judged                         # how good everything is, and what got better or worse
npm run judged -- show feel-021        # one open question with all its games, and the good ones that are missing
npm run judged -- --real               # the same with the whole catalog that .env names
```

It takes about a quarter of a minute and changes nothing. Without `--real` it measures with an extract of the catalog that lies in the repository, so everybody gets the same numbers in any worktree. The whole catalog gives nearly the same ones.

## Read the numbers

- **First 5, first 12:** the grades of the first games, beside those of the best ones that the judges know of. 100 is as good as it gets, and a place that stays empty counts as a 0.
- **No fit:** of a hundred games that somebody gets to see, so many got a 0 from the judges.
- **Unjudged:** games that no judge has seen. They count neither as good nor as bad. Above 10% the other numbers mean little, so have them judged first.
- **Open and blind:** half of the questions may be looked at while something is mended. The other half only says how good it really is.

## How good it is

The first 12, measured on 23 December 2026 with 8,453 games. _Before_ is the search as it was when the lists were made, with the same catalog and the same judges.

| | Questions | Open, before | Open, now | Blind, before | Blind, now |
|---|---:|---:|---:|---:|---:|
| **Finding by feel** | 124 | 37 | 71 | 37 | **54** |
| One mood: "something cosy" | 14 | 80 | 94 | 50 | 68 |
| Several wishes | 18 | 40 | 67 | 61 | 67 |
| Like a game: "like gran turismo" | 10 | 71 | 84 | 53 | 86 |
| Like a game, but different | 18 | 16 | 61 | 34 | 47 |
| With a no-go | 10 | 41 | 75 | 38 | 50 |
| An evening: "my girlfriend has never played anything" | 16 | 31 | 72 | 13 | 41 |
| Slang and slips of the finger | 14 | 29 | 70 | 35 | 59 |
| A small corner: "something where i drive a forklift" | 14 | 8 | 62 | 17 | 26 |
| Hardly any answer | 10 | 3 | 42 | 63 | 71 |
| **Similar games** | 80 | 78 | 78 | 77 | **76** |
| Known to everybody | 25 | 82 | 82 | 83 | 83 |
| Known to many | 25 | 77 | 77 | 79 | 78 |
| Odd ones | 30 | 76 | 76 | 69 | 69 |
| **Games for somebody** | 32 | 81 | 81 | 72 | **71** |

- **Finding by feel got better in how it reads a sentence.** Of the games that somebody sees, 37% don't fit in the blind half, and it was 53%. 61 of the 124 sentences had words that nothing fits, and now it is 39.
- **The open half gained nearly twice as much as the blind one**, so a part of its gain is only that somebody looked at these sentences. The blind column is the true one.
- **Similar games and games for somebody showed no clear fault**, and nothing was changed there. The point that they lost comes from new judgements.

### What is still wrong

- **Many small wishes win over the one that matters.** The fit is an average, so rally games come up for "trains, realistic, with snow and driving at night": they have everything but the train. This is most of what doesn't fit.
- **The time and the machine aren't understood.** "From the 90s", "ps2 era" and "for the pc" bring nothing, although `FeelQuery` has `from`, `to` and `platform`. The page would have to pass them on.
- **Small corners stay weak.** The list of traits has no word for many of them.

### Tried and left out

- **Counting what a game grants least for more**, against the first of these faults. The first 12 were at 70 and 55, the same as without it.

### How far to trust the judges

Two judges knew 9,632 games. They gave 89% of them the same grade, and never were they more than one step apart. Beyond chance that is 0.96, which is very high. **It says that the judges are steady, and not that they are right.** All of them are agents of the same model, and the fingerprints were written by that model too. What it believes wrongly doesn't show here. Whoever knows a game better corrects its line in `core/judged/lists/judgements.tsv`.

## Before you change a word, a blend, a weight or a rule

1. `npm run judged`, and look at the open questions that do worst.
2. Mend a fault: a word that isn't understood, a blend that lacks something, a rule that shuts out good games. **A weight is an opinion, and it isn't tuned to win a point here.**
3. `npm run judged` again. What it names as worse needs a look, and the blind half has to go along with the open one. When only the open half gets better, the change fits the questions and not the people.
4. Have new results judged, see below, when more than 10% are unjudged.
5. `npm run judged -- save`, and commit `core/judged/lists/`.

`npm run verify` fails when a kind of recommendation falls more than a point below what was saved. `save` moves that limit. A lower one needs a commit that says why, in a line `Limit-Raised: <why>`. New judgements are a good reason: when they add a better game that the search misses, the same search is worth less.

## The blind half

**Nobody reads the blind questions**, their games or their reasons, and the command doesn't show them. They stand in `core/judged/lists/questions.tsv` with the word `blind`. Whoever looked at one, or changed something because of it, writes `open` there and has new ones written:

1. Somebody who doesn't know the search writes them. A fresh agent that is told to read no code is good enough. They go into the file unseen, half of them as `blind`.
2. `npm run judged -- names <folder>`, and another one names games for them out of their own head.
3. Judge them as below.

The players are in [`players.ts`](../core/taste/players.ts), and the blind ones in [`blind-players.ts`](../core/taste/blind-players.ts). [taste.md](taste.md#before-you-change-a-number) has the same rule for them.

## Have games judged

```sh
npm run judged -- sheets <folder> --real     # and once more without --real
npm run judged -- take <folder> --real
npm run judged -- extract --real             # puts newly judged games into the extract
npm run judged -- save
```

`sheets` writes a task and sheets into the folder. New questions get the games of five ways: today's answer, the likeness alone, IGDB's list, the best known of the genre, and what somebody named before seeing any list. The others get only what nobody has judged yet. The order is mixed, and nothing says where a game came from.

- Every sheet comes twice, `a` and `b`, for two judges who don't know of each other. A fresh agent for each, at most five at a time, and it is told nothing but to read `task.txt` and its own sheet.
- `take` checks that no game was forgotten, stores the grades, and writes a sheet for a third judge where two are more than one step apart. **Take a folder only once**, or its grades count twice.
- "I don't know this game" is a grade of its own, `?`. When both say so, the game counts neither way.

Without `--real` the command fills a small database of its own from the extract, once for each extract: `goodplay_extract_…`. Older ones can be dropped at any time.

The extract holds names, years, series and fingerprints of games. It has no covers, no texts and no votes of a source, and nothing about a person.
