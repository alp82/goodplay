# Judged lists

Three things recommend games: finding by feel, the similar games on a game's page, and the wall for somebody's own taste. For each of them there are questions, and judges said for every game that could answer one whether it does. So a change that makes recommendations better can be told from one that makes them worse.

```sh
npm run judged                         # how good everything is, and what got better or worse
npm run judged -- sayings              # the open sentences that are understood otherwise than they are meant
npm run judged -- show feel-021        # one open question with all its games, and the good ones that are missing
npm run judged -- --real               # the same with the whole catalog that .env names
```

It takes about a quarter of a minute and changes nothing. Without `--real` it measures with an extract of the catalog that lies in the repository, so everybody gets the same numbers in any worktree. The whole catalog gives nearly the same ones.

## Read the numbers

- **First 5, first 12:** the grades of the first games, beside those of the best ones that the judges know of. 100 is as good as it gets, and a place that stays empty counts as a 0.
- **No fit:** of a hundred displayed games with a usable grade, so many got a 0 from the judges.
- **Sentences:** how much of what they mean is understood, whatever it brings up.
- **Unjudged:** games without a usable grade, including those no judge knows. They count neither as good nor as bad. Above 10% the other numbers mean little, so have them judged first.
- **Open and blind:** half of the questions may be looked at while something is mended. The other half only says how good it really is.

## How good it is

The first 12, measured on 23 December 2026 with 8,453 games. _Before_ is the search before many more ways of saying things were understood, with the same catalog and the same judges. When the lists were made, finding by feel stood at 37 in both halves.

| | Questions | Open, before | Open, now | Blind, before | Blind, now |
|---|---:|---:|---:|---:|---:|
| **Finding by feel** | 124 | 72 | 74 | 55 | **59** |
| One mood: "something cosy" | 14 | 94 | 94 | 68 | 68 |
| Several wishes | 18 | 70 | 73 | 66 | 72 |
| Like a game: "like gran turismo" | 10 | 84 | 84 | 86 | 86 |
| Like a game, but different | 18 | 61 | 68 | 47 | 54 |
| With a no-go | 10 | 74 | 84 | 50 | 47 |
| An evening: "my girlfriend has never played anything" | 16 | 79 | 79 | 41 | 36 |
| Slang and slips of the finger | 14 | 72 | 72 | 58 | 64 |
| A small corner: "something where i drive a forklift" | 14 | 52 | 50 | 35 | 43 |
| Hardly any answer | 10 | 57 | 48 | 71 | 71 |
| **Similar games** | 80 | 78 | 78 | 76 | **76** |
| Known to everybody | 25 | 82 | 82 | 83 | 83 |
| Known to many | 25 | 77 | 77 | 78 | 78 |
| Odd ones | 30 | 76 | 76 | 69 | 69 |
| **Games for somebody** | 32 | 82 | 82 | 72 | **72** |

**A search for one word alone isn't measured here.** The site hangs its games in the order of [the planet of words](feel.md#the-games-of-a-word). On 24 December 2026 the 26 such questions of both halves were asked both ways, with the whole catalog. The mean grade of the first 12, from 0 to 3, was 2.4 both ways in the open half, and in the blind half 1.4 in the order of the search and 1.7 in that of the planet. The judges knew 7 of 12 games on the planet and 11 of 12 in the search.

- **The blind column is the true one.** The open half gains more, because somebody looked at these sentences. Of the games that somebody sees, 24% don't fit in the open half and 33% in the blind one.
- **No blind question names a year or a console**, so the blind column says nothing about those. Seven open ones do.
- **Similar games measure the final selection** from stored neighbours. `test/similarity.test.ts` also rebuilds neighbours from fixed games with the stored lists removed.
- **Similar games and games for somebody showed no clear fault**, and nothing was changed there.

### How well sentences are understood

`sayings.tsv` has 888 sentences as people ask for games, each with what it means. 129 of them are blind. When the table was made it was 145.

| | Open, before | Open, now | Blind, before | Blind, now |
|---|---:|---:|---:|---:|
| Of what they mean, understood | 71% | 89% | 78% | **84%** |
| Sentences with nothing missed | 52% | 81% | 59% | **68%** |
| Of what was understood, not meant | 31% | 11% | 25% | **17%** |
| Sentences with a word that nothing fits | 40% | 4% | 40% | **16%** |

The gap between the halves is what words were added for. Somebody new asks as in the blind column.

### What is still wrong

- **An evening is hard to read.** "Kids are in bed, a bottle of wine" says who sits there, and hardly what they want. In the blind half these fell from 41 to 36.
- **A word can say too much.** "The farmers whose fields they march through" isn't about marches.
- **A must needs a trait.** What isn't understood can't be one.
- **Beside a start game nothing is a must.** "Like Portal but with horses" may bring puzzles without a horse.
- **Few old games have a fingerprint.** "Womens football game from the 80s" has one good answer, and football from other years follows it.
- **Small corners stay weak.** The list of traits has no word for many of them.

### Tried and left out

- **A must beside a start game.** "Like a game, but different" fell from 47 to 37 in the blind half: what the start game stands for got lost.
- **One word as the main one**, and the others only for the order. It was as good, but the wall jumped whenever the main one changed.
- **Counting how rare a feeling is.** "Sad" is no more important than "cosy" because fewer games have it.
- **Counting what a game grants least for more**, in place of a must. It changed nothing.

### How far to trust the judges

Two judges knew 10,110 games. They gave 89% of them the same grade, and never were they more than one step apart. Beyond chance that is 0.96, which is very high. **It says that the judges are steady, and not that they are right.** All of them are agents of the same model, and the fingerprints were written by that model too. What it believes wrongly doesn't show here. Whoever knows a game better corrects its line in `core/judged/lists/judgements.tsv`.

## Before you change a word, a blend, a weight or a rule

1. `npm run judged`, and look at the open questions that do worst.
2. Mend a fault: a word that isn't understood, a blend that lacks something, a rule that shuts out good games. **A weight is an opinion, and it isn't tuned to win a point here.**
3. `npm run judged` again. What it names as worse needs a look, and the blind half has to go along with the open one. When only the open half gets better, the change fits the questions and not the people.
4. Have new results judged, see below, when more than 10% are unjudged.
5. `npm run judged -- save`, and commit `core/judged/lists/`.

`npm run verify` fails when a kind of recommendation in either half falls more than a point below what was saved. `save` moves that limit. A lower one needs a commit that says why, in a line `Limit-Raised: <why>`. New judgements are a good reason: when they add a better game that the search misses, the same search is worth less.

## The blind half

**Nobody reads the blind questions**, their games or their reasons, and the command doesn't show them. They stand in `core/judged/lists/questions.tsv` with the word `blind`. Whoever looked at one, or changed something because of it, writes `open` there and has new ones written:

1. Somebody who doesn't know the search writes them. A fresh agent that is told to read no code is good enough. They go into the file unseen, half of them as `blind`.
2. `npm run judged -- names <folder>`, and another one names games for them out of their own head.
3. Judge them as below.

The blind sentences in `sayings.tsv` follow the same rule. New ones come from a fresh agent that gets the list of traits and no code, and writes down for each what it means: `+any.trains|move.trains` is wanted in either way, `-fight.amount` is less of it or none, `=portal` is that exact game (list alternatives with `|`), and `@switch`, `from:1990`, `to:1999` and `play:two-online` say which games.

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

The extract holds names, years, series and fingerprints of games. It has no covers, no texts and no votes of a source, and nothing about a person. It stores the catalog’s play filters so a request for company applies in both runs.

## Measurement change on 26 December 2026

On the same extract, keeping play filters changed the open first twelve for feel
from 72.46 to 72.41. Requiring the actual game or an explicit alternative
changed sentence understanding from 89.1% to 88.1% open and from 83.5% to
82.1% blind. All other first-five and first-twelve averages stayed the same.
The earlier tables above are historical. The checks compare each half separately.

### After rebuilding scores and grouping on 26 December 2026

The same 20,438 fingerprints were available before and after the rebuild.
The first twelve stayed the same to the nearest point in each half.
The last two columns give the share of results without a usable grade.

| List | Open first 12 | Blind first 12 | Open unjudged | Blind unjudged |
|---|---:|---:|---:|---:|
| Finding by feel | 76 | 59 | 27% | 28% |
| Similar games | 82 | 83 | 26% | 35% |
| Games for somebody | 86 | 83 | 18% | 45% |

The share of missing grades exceeded 10% for every list on the full catalog.
Keep the fixed extract for comparisons. Its saved limits stayed the same through this rebuild.
