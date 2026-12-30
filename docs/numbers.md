# The numbers somebody chose

Look here before you change a number, and change it in the code. `test/numbers.test.ts` fails when a row and the code no longer agree.

**Held by** says what notices a wrong number:

- a test, by its file in `test/`
- **feel**, **taste**, **judged**, **bench** or **load**: measured. Run `npm run feel`, `npm run taste`, `npm run judged`, `npm run bench` or `npm run load` before and after, and write the new result down
- **terms**: a source's terms or limits. Not ours to change
- **eye**: somebody looked at it on a real page. Look again, on a phone too
- **nobody**: a sensible guess. Change it when you know better

A new number gets a name, a sentence that says why, and a row here if somebody else might want to change it. A number that is needed in a second place is imported and never written again.

## The score

### `core/sources.ts`

What is known about a source stands in its entry. `npm run rebuild` applies a change of the votes to every game.

| Name | Value | Why | Held by |
|---|---|---|---|
| `SOURCES`, the votes | IGDB critics 3, 5, 70 · IGDB players 10, 20, 70 · Steam 10, 2000, 78 · Wikipedia's critics 3, 5, 70 | The fewest votes that count, how many votes at the average every game starts with, and the average until it can be measured. Steam's 2,000 were measured against IGDB's players and critics. Of the two lists of critics only the longer one counts: where IGDB has 3 or 4 and Wikipedia more, Wikipedia's agree with players at 0.61 and IGDB's at 0.51 | scoring |
| `SOURCES`, how well a game is known | Steam 200 | So many Steam reviews make a game as well known as one vote on IGDB | nobody |
| `SOURCES`, what may be missing in a list | IGDB 0.01 · Wikidata 0.02 · Wikipedia 0.05 | With more of what we know missing at once, the list is broken. People take a table out of an article more often than an item off Wikidata | roll-call, wikidata, wikipedia |
| `SOURCES`, what a rebuild may lose | 0.05 | More of the matches with Steam or Wikidata, and a rebuild that nobody watches changes nothing | upkeep |

### `core/scoring/score.ts`

`npm run rebuild` applies a change to every game.

| Name | Value | Why | Held by |
|---|---|---|---|
| `SHARED` | 0.65 | How much of what one side finds better than average the other does too. Only for the order | scoring |
| `ENOUGH_GAMES_FOR_AVERAGE` | 50 | From so many games on, the measured average replaces the assumed one | scoring |
| `ENOUGH_GAMES_FOR_CALIBRATION` | 500 | The same for turning a share of positive Steam reviews into a rating | scoring |
| `ASSUMED_CALIBRATION` | 87 is 74, 93 is 80, 98 is 90 | Steam's shares run higher than ratings. Measured on 5,000 well-known games | scoring |

### `core/matching/counts.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ONE_YEAR` | 400 | Days. Critics of a port that came out later than that say little about the game | catalog-quality |

### `core/catalog/ways.ts`

`npm run rebuild` applies a change to every game.

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_ON_ONE_SCREEN` | 8 | More people than this don't sit at one screen, even where the game can split it. They are on a network | ways |
| `MOST_IN_ONE_ROOM` | 16 | A higher number is nearly always the one for online play in the wrong field: 24, 50, 4,096 | ways |

### `core/catalog/reader.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `WHOLE_LIST` | 3 | With fewer languages IGDB's list is unfinished, so a page doesn't say that the reader's own is missing. Measured on 1,351 well-known games with a German age rating | ways |

### `core/critics/critics.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_YEARS_LATER` | 2 | A game that came out longer after what critics wrote about is another one of the same name | wikipedia |

### `core/critics/scores.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SMALLEST_SCALE` | 4 | "2/3" is a fraction or somebody's own stars | critics |
| `GRADES` | A+ 100 · B+ 86 · B 80 · C 60 · D 38 · F 20 | What magazines with numbers give to games that are liked as much. Measured on 4,558 grades in 15,919 articles, give or take 2, and 6 at the ends | critics |

Separate platform grades and numbers count together for one magazine. A range such as 6–8/10 gives no single score and stays out.

### `app/components/critics.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FIRST` | 12 | So many critics fill three rows beside the cover and stay below one screen of a phone | nobody |

### `app/wall/cover-size.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `GROWS_AT` | 80, 85, 90 · players 80, 86, 92 | Where a cover grows. Counted in the real catalog, see [look.md](look.md#how-big-a-cover-is) | wall |

## Lists and search

### `core/catalog/ages.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STEPS` | 0, 6, 12, 16, 18 | The ages of the USK and of Steam. PEGI's 3 and 7 are 0 and 6 there, and "from 13" is 12. Everything else goes up to the next step | ages |

### `core/catalog/query.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `AGES` | 3, 6, 12, 16 | How old the youngest one is. 3 finds the games for everybody: "all ages" would read like no filter at all | age-filter |
| `GROWN_UP` | 18 | From then on the address filters nothing. Any age below that counts, also one that the line doesn't offer | catalog |
| `PAGE_SIZE` | 24 | Fills a wall, and pages stay quick | catalog |
| `COUNT_LIMIT` | 10_000 | Nobody pages further, also not with a computer, and a filter gets there faster | bench, computer-lists |
| `MAX_TEXT` | 100 | Longer than any name that somebody types | nobody |
| `MOST_WORDS` | 6 | Words of the planet of words at once. With more hardly any game is left, and the title is a paragraph | eye |

### `core/catalog/charts.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FIRST_YEAR` | 1970 | Before that a year has one or two games that anybody has rated | eye |
| `KNOWN` | 5 | In the most popular ones a year's first game has at least so much popularity. Below that nobody knows it | eye |

### `core/find/read.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KNOWN`, `FAMOUS`, `FAR_MORE_FAMOUS` | 50 · 300 · 4000 | How well known a game has to be so that several words, one word, or another word for something are its name | eye |

### `core/find/find.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BARELY`, `ALTOGETHER`, `BY_GENRE` | 2, 2.8 · 2.1 | Where games that are meant stand among the names that were found, whose quality goes from 2 to 4 | eye |

### `core/find/completions.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_NAMES` | 2_500 | Names that can be completed. All words together are 35 kB, and come when somebody goes to the field | nobody |

### `core/feel/meant.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ABOUT` | 0.8 | How well a game has to fit so that a word means it | eye |

### `core/catalog/search.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ENOUGH` | 10 | With so many games found, no other reading of the text is tried | catalog |
| `LOOKS_ALIKE` | 0.5 | How much a name must look like the text to be found by that alone | nobody |
| `MAX_WORDS`, `SHORTEST_JOINED` | 8 · 4 | Keep a search quick | bench |
| `FEW_GAMES` | 10_000 | A filter that leaves fewer is applied before sorting | bench |
| `SHORT`, `NEAREST` | 3 · 20_000 | Words like "the" are looked for in so many games only | bench |
| `HAS_TEXT`, `IS_TEXT` | 2.3 · 3.3 | From this quality on a name has the whole text in it, and from this one on it is the text | catalog-quality |
| `KNOWN` | 50 | From this popularity on a text in the name of a game isn't read as a slip. 4,517 of 350,219 games have it | catalog |
| `A_SLIP` | 3 | Another name so few letters from the game's own is a slip that somebody wrote down | catalog |
| `HAS_WORDS`, `BEGINS` | 2 · 3 | From this quality on a name has every typed word, and from this one on it begins with the text. Another name between the two comes behind every game that has the text in its own | catalog |
| `OTHER_PART` | 2.01 | The other parts of a series come behind the part that was asked for, and none of them counts as having the typed words | catalog |

### `core/catalog/spelling.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `COMMON` | 30 | A word in so many names is spelled right | spelling |
| `A_WORD` | 10 | The same in a sentence for `/feel`, so that no word is taken for a slip of another one. Slips are in up to seven names | judged |

### `core/catalog/known-words.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LOOK_AGAIN_AFTER` | 60_000 | Milliseconds until the words of all names are read again. A rebuild brings new ones, and nobody tells the site | nobody |

### `core/catalog/overview.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `POPULAR`, `PER_LIST` | 24 · 12 | A wall and a strip on the start page | eye |
| `KNOWN` | 5 | A new game needs some interest, or the list is whatever came into IGDB this morning | nobody |
| `OF_ONE_SERIES`, `TO_CHOOSE_FROM` | 2 · 4 | Parts of one series on the start page, and how many times as many games they are chosen from | catalog-quality |

### `app/routes/feel.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BEST_ON_WALL` | 3 | A few of the best among the popular ones, so that the wall shows how big a cover can get | eye |

### `app/components/feel/first-games.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BEFORE_BEST`, `LEAST_ON_WALL` | 6 · 19 | So many popular ones hang before them, and so many covers on the whole wall at least | eye |

### `app/charts/words.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT`, `FRESH` | 80, 600_000 | So many choices are remembered with the games that they leave, and for how many milliseconds. Whoever chooses one word after the other asks for the same ones each time | nobody |

### `app/components/charts/podium.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PODIUM` | 5 | The first games of "Top games", each larger than the next. They fill one row of a wide window | eye |

### `app/components/charts/use-more.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `AHEAD` | "1400px" | The next page is asked for so far before somebody reaches it. In a window of 1950 pixels nobody saw an end | eye |

## Which games are alike

### `core/similarity/similar.ts`

By IGDB's terms. Rebuild after a change.

| Name | Value | Why | Held by |
|---|---|---|---|
| `SUGGESTED` | 12, 2 | Games on a page, and how many of one series. Finding by feel uses it too | similarity |
| `RAREST`, `RAREST_COUNT` | 1 / 10_000 · 5 | From here on a trait is as telling as it gets | nobody |
| `NEIGHBOUR_BONUS`, `REVERSE_NEIGHBOUR_BONUS`, `POPULARITY_BONUS` | 0.1 · 0.05 · 0.3 | What helps a game ahead without being a reason | similarity |
| `GOOD_REASON`, `ENOUGH_RESULTS` | 0.4 · 6 | Below that a reason is weak and only fills a short list | similarity |
| `LARGEST_PLATFORM` | 5000 | Sharing a larger one says nothing | similarity |
| `LONGEST_LIST`, `SHORTLIST` | 1000 · 150 | Keep a rebuild at 3 minutes. `--fill` says how long it takes | bench |

### `core/feel/weights.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `GROUPS` | 0.3 to 1.3 | What a group counts. Plain opinions with a small effect: without them common sense drops from 98.4% to 96.4% | feel, taste |
| `CHOICE` | 0.3 | A game has far more choices than scores | feel |

### `core/feel/likeness.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `POINTS` | 0, 15, 40, 65, 80, 90 | What a likeness is in points, by how far it is above two games picked at random | feel |
| `RAREST` | 0.02 | Rarer aspects count no more than this | feel |

### `core/feel/fingerprints.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NOTICED`, `PLENTY` | 3 · 6 | From here on one notices something, and from here on there is a good deal of it | feel, taste |

### `core/feel/memory.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LOOK_AGAIN_AFTER` | 60_000 | Milliseconds until new fingerprints are looked for. After each look everything has to be compared again | feel-memory |
| `ENOUGH_TO_TAKE_OVER` | 0.5 | The share of the old list's fingerprints from which a new list answers | feel-memory |
| `BATCH` | 100 | Fingerprints that are read at a time. With 1,000 every copy of them takes 100 MB more | load |
| `CATALOG_KEPT_FOR` | 60_000 | So long goes what was read from the catalog for everybody. After a rebuild pages are a minute behind at most | kept |

### `core/feel/similar.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ALIKE`, `DIFFERENT` | 60 · 35 | Points from which feeling alike is enough, and below which terms don't help | feel |
| `TERMS_BONUS`, `NOTICEABLE` | 6 · 5 | What a shared series or studio adds, and the smallest difference that anybody feels | feel |
| `USUALLY` | 82 down to 48 | What a suggestion by terms turns out to be once it is judged. Count again when many games were judged | feel |

### `core/feel/musts.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_LOST` | 0.6 | How much of its fit a game loses without the rarest thing that was asked for. Between 0.4 and 0.8 nothing changes much | judged |

### `core/feel/among.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NEW`, `RECENT` | 2 · 5 | So many years back go "a new game" and "the last few years" | nobody |

### `core/feel/named-games.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `WELL_KNOWN`, `FAMOUS` | 20 · 500 | From so many votes on a name means a game, and from so many on also in the middle of a sentence that doesn't say so | judged |
| `FAMOUS_BY_ONE_WORD`, `FAMOUS_AS_A_THING` | 10_000 · 20_000 | "Rust" is a game in the middle of a sentence and "Boring" isn't. "Portal, but longer" means the game, and "snow, but cozy" doesn't | judged |
| `KNOWN_BY_WORDS` | 50 | Two or three words with a strange one among them are hardly anything but a name | judged |
| `FAMOUS_BY_A_PART` | 200_000 | "Skyrim" is only a part of its name | judged |
| `FAR_BETTER_KNOWN` | 3 | "Zelda" means the best known of the series when it is so many times better known than the game of that name | judged |

### `core/feel/understand.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LONG` | 20 hours | Who refuses a game that takes at least so long gets no long one at all | judged |

### `core/feel/vocabulary.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STRENGTH` | 1, 0.95, 0.93, 0.9, 0.8, 0.7, 0.35 | What a word is worth, from the label of a trait down to a word in its explanation | feel, judged |

### `core/feel/outside.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT` | 0.4 | What a game keeps of its fit that is from other years or for another platform, where hardly anything within them fits. As much as one without the main thing, so it never counts as fitting | feel |
| `PER_YEAR`, `MOST_YEARS` | 0.004 · 30 | And so much less for each year, so that football from 1990 comes before football from 2022 | feel |

### `core/feel/search.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LEAST_FIT`, `CLOSEST_FIT` | 45 · 20 | Below the first a game doesn't fit. When hardly any does, those above the second fill a page | feel |
| `PER_SERIES`, `PER_OWN_SERIES` | 3 · 2 | Of one series, and of the series that somebody started from | feel |
| `OWN_SHARE` | 0.4 | What a taste counts beside what was asked for | nobody |
| `IGNORED` | 0.3 | Below that a wish counts as ignored, and the cover says so | feel |

### `core/feel/wishes.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `GRANTED` | 0.6 | From when on a wish counts as granted | feel |

## The pages for finding by feel

### `app/feel/own-areas.server.ts`

The short description starts at `PLENTY` in [the fingerprints](../core/feel/fingerprints.ts). Atlas also shows smaller details from `NOTICED` up to that point.

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_AREAS`, `MOST_WORDS` | 4 · 3 | Columns on a game's page, and words in each. They are read in three seconds, and the score stays on the first screen | eye |
| `ALWAYS`, `STRONG` | 2 · 0.4 | So many areas always stand there, and any other one only when this share of all games has less of it | eye |
| `POWER` | 2.5 | One thing done fully beats five that are only there | eye |

### `app/feel/ideas.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `IN_ROW` | 4 | Ideas from the search in one row, which stays one row on a computer | eye |
| `PLENTY`, `NOTICED` | 7 · 5 | From the first on a game is about something, and from the second on one notices it. | eye |
| `RARE` | 0.15 | The share of all games that has an odd idea at most. It leads where nobody would have looked | eye |
| `FULL_WALL` | 40 | From so many covers on, a wall is full | nobody |

### `app/feel/riddle.server.ts`

Thirty riddles that somebody plays without knowing the answers hold these, see [look.md](look.md#which-game-is-it).

| Name | Value | Why | Held by |
|---|---|---|---|
| `FAMOUS` | 500 | A riddle about a game that nobody has heard of is no fun. Three of four of these games make a fair one | eye |
| `OUT_FOR` | 365 | Hardly anybody knows yet how a newer game feels | eye |
| `CARDS` | 6 | Few enough for one row, and somebody who knows the games needs three or four | eye |
| `TELLING` | 16 | The cards come from so many of a game's most telling words. With fewer, the first cards give it away | eye |
| `ABOUT_IT`, `HAS_IT`, `LACKS_IT` | 7 · 6 · 2 | From the first on a card can't be doubted, from the second on a wrong game has it too, and up to the third it clearly doesn't | eye |
| `FIT_WRONG_ONES` | 4, 3, 3, 2 | So many cards also fit each wrong game, so that they fall away one after the other | eye |
| `AGAINST` | 2 | Cards that speak clearly against each wrong game. With one, somebody who sees that game differently would be cheated | riddles |
| `FEW` | 0.08 | A place or a creature helps only when hardly any other game has it | eye |
| `MOST_PLACES` | 2 | Nobody can say of a game that it has no harbor | riddles |

## Somebody's taste

### `core/taste/learn.ts`

Only the blind players count, see [taste.md](taste.md#before-you-change-a-number).

| Name | Value | Why | Held by |
|---|---|---|---|
| `WORTH` | 1, 0.5, 0.4, -0.8 | Loved, want to play, fine, not for me | taste |
| `NOT_SURE` | 0.4, 0.8, 0.7, 1.2 | One small reason is enough for "not for me", so it says less | taste |
| `REACH` | 0.4 | How far a verdict reaches. Farther mixes two loves | taste |
| `FADES` | 0.5, 8 | Half of what a game says about another goes away over the years between them | taste |
| `LEANS` | 0.3, 0, -0.6 | What a corrected word does | taste |

### `core/taste/space.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT`, `AT_ONCE` | 400 · 40 | Games whose comparisons are kept, because most people name the same ones, and games that are compared before a worker hears that nobody waits any more | load |

### `core/taste/match.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LEVELS` | 0.98, 0.9, 0.8, 0.5 | From which share of all games each word begins. Of "Made for you" people liked 96% | taste |
| `LOVED_FOR_MADE` | 5 | With fewer nobody can be sure | taste |

### `core/taste/verdicts.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ENOUGH_LOVED` | 3 | With three loved games 38% of the others are among the first 100, with one it is 25% | taste |
| `MOST_GAMES` | 3000 | More than anybody has played | taste-form |

### `core/taste/wall.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PER_SERIES` | 2 | A wall isn't a series | taste |
| `FIRST_SHOT`, `MOST_SHOTS` | 6, 9 · 10 | The first surprise is seen at once, and then every ninth | taste |
| `UNLIKE`, `SHOT_PULL` | 0.25 · 0.12 | A surprise is unlike all they named, and something still speaks for it | taste |

### `core/taste/ask.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BEST_KNOWN` | 450 | Somebody can only judge a game they know | taste |
| `AT_FIRST` | 100, 4 | The first table has only what nearly everybody has heard of | taste |

### `app/taste/steam.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `CALLS_PER_NETWORK` | 8 | Leave most of the hourly allowance for other networks, even if a trip began elsewhere | steam-games |
| `HANDOFF` | 30_000 | Milliseconds for the returning page to ask for its games before the worker forgets the Steam number | steam-games |

### `app/taste/store.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LOCK_WAIT` | 500 | Milliseconds to give another tab its turn before a suspended tab would leave a press unanswered | taste-store |

### `app/taste/table.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STAYS` | 1 | A game that has just filled a place is the next best one, and would leave again with the answer. With more, the best new ones wouldn't show | taste-words |

### `app/components/taste/start.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SEATS` | 8, 10, 24 · 6, 9, 10 · 8, 6, 6 | How many covers ask, how many games for somebody lie below, and how many loved ones stand on the shelf: on a computer, a tablet and a phone. The first two fill whole rows, and the styles have the same columns. On the shelf a cover narrower than about 20 pixels is only a line | taste, taste-words |
| `DEALT` | 24 | Ten are shown. Fourteen quick answers find the next game without a pause | eye |

### `app/components/taste/own.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `AT_FIRST` | 48, 48 | Covers at first, and with each "More games" | eye |
| `MOST_UNSURE` | 24 | More games that could go either way are no help | eye |

### `app/body.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_BYTES` | 1_000_000 | No form or list is bigger | accounts-safety |
| `FORM_BYTES` | 16_384 | Even an escaped password, address and mail token together fit several times | accounts-safety |
| `WAITING_BYTES` | 64_000_000 | Bytes received by all unfinished requests together, leaving room for the catalog and pages | crowd |
| `JSON_BYTES` | 400_000 for taste, 200_000 for a list, 1_000 to leave, 4_000 for covers | Even the longest question of each kind is smaller | taste-pages, accounts, accounts-safety |

### `app/routes/taste.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_DEALT` | 24 | The games for somebody that are shown, and what waits behind them | taste-pages |

### `app/calculating/ask.server.ts`

`npm run load` measures all of them.

| Name | Value | Why | Held by |
|---|---|---|---|
| `WORKERS` | 2 | One goes on while the other has a long list. Each has its own copy of all fingerprints | load |
| `WAITING` | 8 | Questions that wait at most. The last one waits about two seconds, and the next is told to come again | load |
| `PATIENCE` | 10_000 | Milliseconds that a question waits, and that a worker may take. The slowest answer needs a third of it | load |
| `TRY_AGAIN_AFTER` | 2 | Seconds, for programs that come again by themselves | nobody |

### `app/calculating/crew.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TURNS_APART` | 2 | Turns that a question waits for each one that its network has here already. A network with every place gets each second turn while others ask | crew |
| `ROOM_FOR_PASSING_THINGS` | 12 | Megabytes of a worker's memory for what it needs only for a moment. With what Node gives by itself, it takes 100 MB more and is no faster | load |

### `app/calculating/worker.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TRY_AGAIN_AFTER` | 1_000 | Milliseconds until a worker that couldn't read the fingerprints tries again | nobody |

## The planet

### `core/planet/rebuild.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ENOUGH_FOR_A_PLANET` | 60 | Games. With fewer it would be a ball of a dozen giant covers | eye |

### `core/planet/places.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ROOM` | 0.22 | More cells than games. Large covers fill them, so more room also means more large covers | planet |
| `FEWEST_LARGE` | 0.025 | Below this share of large covers the planet grows, and everybody moves a little. A lower one lets it grow less often, and look more even | planet |
| `NEAR_ENOUGH` | 3 | Covers that a new game may hang away from its like, before a large one makes room for it | nobody |
| `NAMED_AGAIN` | 2 | The regions get their names again once there are so many times more games. Before that every name stays where people know it | eye |

### `core/planet/settle.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NEIGHBOURS`, `EPOCHS` | 16 · 200 | How many games each one pulls at, and how often. More takes longer and was no better | eye |

### `core/planet/regions.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TELLING` | 0.12 | A part of the planet that differs less from the rest gets no name | eye |
| `FURTHER` | 1.8 | So much further than usual a game may be from a region's name to belong to it, when it is in no other | eye |

### `core/planet/sheets.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PAUSE` | 70 | Milliseconds between two covers that aren't here yet. A quarter of what we may ask IGDB for stays for visitors | nobody |
| `TOGETHER` | 6 | Covers that are read at once. More take memory and are no faster | nobody |
| `ENOUGH_MISSING` | 24 | Covers in a row that didn't come. Then IGDB is away, and the next look goes on | planet-sheets |
| `QUALITY` | 60 · 66 · 72 | Of the pictures, from far to near. Ten less saves a tenth and can be seen | eye |

### `app/planet/motion.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NEAREST` | 0.15 | How close one may come, in radii of the planet. The furthest away is where all of it is in sight | eye |
| `FILLS` | 0.95 | How much of the room between the header and the line the whole planet fills | eye |
| `NARROW` | 700 | Pixels. Below it the planet is flown over as on a phone | eye |

### `app/planet/stage.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MUCH` | 0.37 | From this part of a phone's window on, what lies at its lower edge leaves too little for a name on the planet, and the planet moves up for it | eye |

### `app/planet/newest.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ASKS_AGAIN` | 60_000 | Milliseconds until an open tab asks again for a newer map, for the same reason as on the planet of words | nobody |

### `app/planet/start.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LOOKS_AGAIN`, `LONG_ENOUGH` | 80, 6_000 | Milliseconds between two looks whether a planet with a newer map can take over, and after so many it does so without all of its pictures | nobody |

### `app/planet/by-itself.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TURNS_FOR` | 45_000 | Milliseconds that the planet turns by itself, as long as nobody touches it. After that a phone may rest | nobody |
| `TOO_SLOW` | 55 | Milliseconds for one picture. A computer that is slower only draws when somebody moves the planet | eye |

### `app/planet/globe.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FROM` | 0 · 34 · 92 | Pixels that a cover has on the screen when its sharper sheet is asked for | eye |
| `LARGE`, `SMALL` | 400, 60, 30 · 60 · 420 · 68, 44, 24, 14 and 400, 26, 14 · 20 · 260 · 34, 44, 15, 14 | Sheets of each kind, own covers and pictures in all that a computer and a phone keep in the graphics card, and how many covers of what was found, in columns and rows, in both sizes | nobody |

### `app/planet/crowd.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FEW` | 40 | So many that were found hang side by side in front of us. More make a planet of their own | eye |
| `NAMED` | 240 | With fewer covers no names of regions stand over them | eye |

### `app/planet.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `IN_FRONT` | 400 | So many of the best for a computer hang together in front. On the planet of all games for one they are about a third as wide as the planet, and around them the regions stay | eye |

### `app/planet/tried.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STAYS`, `LEAVES` | 220, 160 | Milliseconds on a choice until the planet shows it, and off all of them until it goes back | eye |

### `app/word-planet/effects/later.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LATER` | 250 | Milliseconds after the first picture of the planet of words until its effects are fetched. They never hold it up | eye |

### `app/word-planet/effects/names/names.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PAUSE`, `FIRST` | 1.5, 1.2 | Seconds of rest between two names that do something, and before the first one. Without a rest somebody looks at the names all the time | eye |

### `app/word-planet/effects/signs/sheets.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT` | 20 | Sheets of signs that stay with the graphics side, of 61. A quick turn passes about ten | nobody |

### `app/word-planet/effects/signs/sky-sign.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `QUICK`, `SLOW` | 640, 260 | Faster than so many pixels a second there is only one sign, which melts from group to group, until the wheel is slower than the other number. Between them it stays as it is, so nothing flickers | eye |

### `app/word-planet/effects/signs/melting.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TAKES`, `HURRY` | 300, 1.7 | Milliseconds until one sign has become the next one, and so many times quicker when another one waits. At full speed three groups pass in that time, and it leaves some of them out | eye |
| `BLUR`, `LEAST` | 12, 5 | Over so many of its own pixels it is blurred at full speed, and at least while it is between two signs. With more it is a smear, and with less one sees single rows move | eye |

### `app/word-planet/effects/light/hair.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `RIM` | 0.12 | How bright the planet's own line stays while the hair of light lies on it. With all of it nobody sees the hair | eye |

### `app/components/line/field.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `RESTS`, `TIMES` | 450, 700 · 2.5 | Milliseconds that the hand rests before the planet answers: so many times as long as a letter usually takes. In words typed at made-up speeds, one of 20 people of usual speed got a half answer. With 500 for everybody it was one of three | eye |

## The planet of words

### `core/word-planet/strength.ts`

After a change here `FORMAT` in `keeper.ts` goes up by one, or the site keeps the order that it has.

| Name | Value | Why | Held by |
|---|---|---|---|
| `KNOWN`, `ABOUT` | 1.25, 2.2 | What it counts that a game is well known, and that it is about the word. The second counts more, or the same famous games stand on every word | eye |
| `MEMBER` | 0.45 | From here on a game has a word | eye |
| `ALL_DIFFER`, `THEN` | 24, 6 | So many first ones are each of another series, and then so many more of the same | nobody |

### `core/word-planet/address.ts`

After a change of `LIST` `FORMAT` goes up as well.

| Name | Value | Why | Held by |
|---|---|---|---|
| `LIST` | 240 | Games on the wall of a word | eye |

### `core/word-planet/towers.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `DISTANCE` | 19 | Neighbours each way including the seam, enough for a turn at 2450 × 962 | word-towers |
| `DEPTH` | 10 | Five columns of two in a short open tower, so promoted games still have a visible destination | eye |
| `FLOOR`, `DROP` | 145, 18 | Minimum fit and maximum loss from fifth place for a replacement, in the stored fit scale. A weak alternative is worse than a repeat | word-towers |
| `FAMILIAR`, `LESS` | 0.8, 0.5 | Minimum fame of a new large cover and how far below the original it can be | word-towers |
| `CAP`, `STEP` | 96, 16 | Every 16 points of fit beyond the strongest of the four neighbours earns one place, up to six | eye |

### `app/word-planet/hall.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SMALLER`, `LARGER` | 0.8, 1.2 | How much covers of a wall may change their size so that whole rows fill the sky. Three rows make them 4 to 15% larger in usual windows | word-planet-hall |
| `AIR` | 14 | Pixels between the page's head and the highest row. A cover under a hand grows into it, and so does the wall when it gives at the end of the way nearer | word-planet-hall |

### `app/word-planet/loop.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `GIVES`, `FREE` | 0.35, 0.5 | Columns that a wall which lies still gives under a hand at most, and that stay free beside its games together. With less air it goes round | word-planet-loop |
| `APART` | 0.3 | Columns that the gap is wider where a round begins again. It is wider still where the window would show a game twice | word-planet-loop |

### `core/word-planet/keeper.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BESIDE` | 2 | Orders of other versions that stay on the disk, some 30 megabytes each. While the site changes over, the old version still reads its own | word-planet-pages |

### `app/word-planet/levels.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PACE` | 1.7 | Seconds from one step to the next | eye |
| `THROUGH`, `HALF` | 0.13, 0.5 | Whoever goes on this near to a step goes through it, and a new movement of a hand means the next one from halfway on. A key always does | eye |
| `THERE` | 0.04 | So near to a step on a phone somebody is there: the rest of the way is too short to see. Then a turn means what lies there now, and turning round leads back there | word-planet-phone |
| `PART`, `AHEAD` | 0.34, 0.62 | How much of the way a movement of the hand is worth, and how far ahead of the picture the hand may be | eye |

### `app/word-planet/approach.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TO_WALL` | 0.68 | The way to a wall and from it, in parts of any other: 1.15 seconds | eye |
| `DIVES` | 1.5 | The way from the whole planet to the columns takes so much longer when the die leads there. Then both come to rest at once | word-planet-die |
| `PHONE` | 1.2, 1, 1 · 1.65 | The same for each way on a phone, where the first one has the furthest to go, and how far two fingers go apart for one step | eye |

### `app/word-planet/phone/thumb.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STAYS`, `MOVES` | 190, 7 | Milliseconds that a thumb stays on the marks, or pixels that it goes along them, until it holds them. A shorter press means the area | eye |

### `app/word-planet/phone/marks.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `APART`, `BESIDE` | 47, 7 | Pixels from one name to the next beside the thumb, and how many stand there. A finger covers less than that | eye |

### `app/word-planet/phone/near.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MANY` | 2 | Covers beside each word of a group. With three the longest names didn't fit at 360 pixels | word-planet-phone |

### `app/word-planet/look.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `AROUND`, `NAMED_FROM` | 56, 237 | Pixels that the names of the areas need around the whole planet, and the radius below which they get smaller with it | word-planet |

### `app/word-planet/draw-words.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TIGHTEST`, `TIGHTEST_MOONS` | 0.78, 0.75 | How much columns come together at most, without and with moons above them. With less the lines touch, and with more the last words have no room | word-planet-headroom |
| `SHRINKS`, `SHRINKS_MOONS` | 0.5, 0.3 | So much of that the words get smaller. Below moons more of it goes from the room between them, so they can still be read | eye |
| `KEEPS` | 0.4 | So much of the distance between a group's name and its first words stays there. With 0.25 some words still touch a name | word-planet-headroom |

### `app/word-planet/places.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `CLOSER` | 0.42 | So much of what covers are smaller by goes from between the columns below moons. With 0.27 fewer words can be read at 1920 pixels than before there was room for signs | word-planet-headroom |

### `app/word-planet/headroom.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `COVERS`, `SHORT` | 0.85, 0.72 | In a window that is too low for the signs covers get no smaller than this, and columns of words no shorter. With less the covers can't be told apart, and too few groups stand beside the one in the middle. A window that needs more has no sign | word-planet-headroom |

### `app/word-planet/book.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PAUSE`, `LONGER` | 1_000, 5 | Milliseconds until a wall that didn't come is asked for again, each time twice as long, and how often it doubles: at most 32 seconds. Whoever turns to the word doesn't wait | word-planet |

### `app/word-planet/left.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SOON` | 24 | The covers of so many words are asked for before they come, as many as a large window shows on the wheels | eye |
| `WALL_WAITS` | 700 | Milliseconds that a change of the line waits at most for the wall that is open, so that one goes over into the other | eye |

### `app/word-planet/middle-name.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `WAITS`, `COMES`, `GOES` | 110, 110, 170 | Milliseconds that the name in the middle stays without a lit column, so that it doesn't blink on the way to the next one, and in which it comes and goes | eye |

### `app/word-planet/nearer.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `HIGH`, `ABOVE`, `ROOM` | 42 · 26, 66 · 26, 330 · 130 | How high the sign for coming nearer is, how far above the middle, and from which size of the planet on it gets smaller with it, on a computer and on a phone. So it lies on no cover | eye |
| `TAKES`, `GONE`, `DIM` | 420, 0.35, 0.5 | Milliseconds in which it comes and goes, the height from which on it isn't there, and how bright it is until a hint lights it up | eye |

### `app/word-planet/travel.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TAKES`, `GONE`, `COMES` | 520, 0.5 · 0.12, 0.85 | Milliseconds in which everything goes to its new place, after which part of that what goes has gone, and from when to when something new comes | eye |
| `SMALL` | 0.55 | How small a cover is when it has gone | eye |
| `NAMES` | 0.36 · 0.3, 0.85 | The same for names, which lie close together: one has gone before another one comes to its place | eye |
| `FAR`, `ASIDE` | 1.7, 3 | A name that comes so many sizes of its letters higher or lower, or in the columns to the side, fades instead of going there. On its way it would cross all others | eye, test |

### `app/keep-answers.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT`, `FRESH` | 60, 600_000 | Answers for what a line says that are remembered, some 80 kB each, and for how many milliseconds | nobody |

### `app/word-planet/pictures.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SETTLES` | 1_500 | Milliseconds of quiet pictures for the last fades before drawing can rest with reduced motion | word-planet-pictures |

### `app/word-planet/paint/covers.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SMALL_ONES`, `AHEAD_ONES`, `LARGE_ONES` | 4, 2, 14 | Requests at once: groups of small covers in sight, groups that nobody sees yet, and single large ones. With one group ahead everything was there a fifth of a second later on a slow phone | nobody |

### `app/word-planet/paint/workers.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `DEADLINE` | 15_000 | Milliseconds for the letters to arrive and be unpacked before the list takes over | word-planet-workers |

### `app/word-planet/paint/programs.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LOOKS_AGAIN` | 8 | Milliseconds until it looks again whether the graphics card has built a program. Half a picture | nobody |

### `app/components/again.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PAUSE` | 1_000 | Milliseconds until a part that didn't come is asked for once more. Whoever has left is gone by then | late-parts |

### `app/planet/can-fly.tsx`

| Name | Value | Why | Test |
|---|---|---|---|
| `STARTUP` | 15_000 | Milliseconds before the server list returns if the application never arrives | planet-lost |

### `app/planet/lost.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TRIES` | 300, 900, 2_800 | Milliseconds before each look whether there is a graphics card again. Most browsers give it back within one second. After four the page becomes the list. Where there never was a card it looks once, after the first of them | planet-lost |
| `CALM` | 60_000 | Milliseconds after which another loss has nothing to do with the one before, and has all tries again | planet-lost |

### `app/word-planet/stage.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ASKS_AGAIN` | 60_000 | Milliseconds until an open tab asks again for a newer planet. While a new version of the site comes, two servers can have different ones, and nobody shall go back and forth between them | nobody |

### `app/word-planet/quietly.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `AGAIN`, `AT_MOST` | 2_000, 15_000 | Milliseconds until a word that didn't come is asked for again, each time twice as long, and at most so many | nobody |

### `app/word-planet/spin.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ROUND` | 0.45 | So much of a round the wheel turns at least on the way in from the whole planet. With less it only comes nearer, and nobody sees a throw | word-planet-die |
| `LEAST`, `MOST` | 3, 5 | So many walls stream past when the die brings that of another word. With fewer it looks like a step, and more are over before anybody sees one | word-planet-die |

### `app/word-planet/lot.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LEAST` | 30 | A word with fewer games is found, and never thrown. When the line has left only some games every word will do | eye |

### `app/word-planet/moons/moons.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST`, `MOST_PHONE` | 5, 3 | Moons in the sky at most | eye |
| `FEW` | 6 | With fewer games in common two moons stay two, unless a hand joins them | eye |

### `app/word-planet/moons/echo.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LASTS` | 5_200 | Milliseconds that a word waits in the sky to be caught | eye |

### `app/word-planet/veil.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TAKES`, `TAKES_TOGETHER`, `TAKES_CALM` | 1.5, 1.9, 0.2 | Seconds until the starlings have left one cover, each one of all covers, and with "reduce motion" | eye |

### `app/word-planet/hints.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST` | 2 | Whoever has seen a hint so often and never made the movement doesn't want it | word-planet-hints |
| `WAITS` | 7_000 | Milliseconds in which nothing at all may happen before the first hint. At the same place each next one waits twice as long. After 1.5 seconds, as before, it came while people were still reading | word-planet-hints |
| `COMES`, `STAYS`, `GOES` | 1_300, 900, 1_700 | Milliseconds in which its light swells, is there and fades. Quicker it looks like a blink | eye |
| `LEAVES` | 300 | Milliseconds in which it goes when somebody does something | word-planet-hints |

### `app/word-planet/ways.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BRIGHT`, `WIDE`, `CORE` | 0.6, 46, 1.5 | How bright the light of a hint on an edge is, how many pixels it reaches to each side, and how thick its middle is. It must not outshine what lights up below it | eye |
| `SMALL`, `LARGE`, `BESIDE` | 13, 35, 48 | Half of an arrow of a hint, at least and at most, and how far its middle is from the name, in pixels | eye |
| `LEAST` | 7 | An arrow of which half would be smaller isn't there | eye |

### `app/word-planet/spoiler-eye.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FINGER` | 48 | Pixels that the eye beside the die has at least for a thumb | eye |

## Accounts

### `core/accounts/limits.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LIMITS` | 4, 30 · 20 · 300 · 10, 15 · 40 | Mails to one address in half an hour, from one network and from the whole site in an hour, and passwords for one address and from one network in a quarter of an hour. The other limits stand beside them. [App budgets](mcp.md#limits) allow 600 registrations per network and 30,000 overall per hour, with a warning at 80% | accounts-safety, mcp |

### `app/account/tools.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `maximum` | 50 | Games per app call, small enough to check choices and undo together | mcp |

### `core/accounts/oauth.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `seconds` | 900 | A short access token lifetime, with renewal for apps still in use | mcp |

### `core/accounts/turns.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_FOR_ONE`, `MOST_FOR_ALL` | 10, 200 | Lists that may wait for their turn, for one account and altogether | accounts-list |

### `core/taste/changes.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_AT_ONCE` | 500 | Words in one question. As many as a browser still sends for a page that is being closed | accounts-list |

## What moves, and how covers hang

More times are in the table [Motion](look.md#motion).

### `app/wall/motion.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `EASE_OUT` | 0.23, 1, 0.32, 1 | For what comes. The same as `--ease-out` in `app.css` | numbers |
| `EASE_IN_OUT` | 0.77, 0, 0.175, 1 | For what moves from place to place. `--ease-in-out` | numbers |

### `app/wall/regrow.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOVE` | 460 | One can follow a cover, and nobody waits for it | eye |

### `app/wall/caption.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `REACH` | 640, 0.45 | So far every page reaches, header and line too: 640 pixels and 45% of the window. The same as `--reach` in `app.css` | numbers |
| `MOST_LINES` | 3, 4 | Lines of a name on a cover. The same as `--most-lines` in `app.css` | wall |

### `app/wall/layout.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LIMITS` | 8, 12, 9 · tablet 5, 7, 6 | The fewest and the most columns, and the most with a note below each cover. Small covers have to stay readable | wall |
| `REACH` | 5 | Of the next games that fit into a gap at most so many are chosen among | wall |
| `MOST_SKIPPED` | 3 | With more left out it would be another list | wall |

### `app/wall/deck.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PASSING` | 7 | Cards that fly past before one stays, in 1.5 s | wall |

### `app/corners/held.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STAYS`, `IS_DONE` | 6000, 1800 | Milliseconds until the signs that a finger has opened close by themselves, and after an answer. Nothing tells that a finger has left | corners |

### `app/corners/hands.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOVES`, `FINGER` | 6, 44 | A press that moves further is a drag, and so wide is a finger, in pixels | corners |
| `RESTS`, `LEAVES` | 60, 90 | Milliseconds before the signs of a wall come up, and until they go. Whoever only crosses a cover wants to see it | eye |

### `app/corners/stage.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SHOWS`, `HEARS` | 64, 96 | On a planet a cover of so many pixels shows what was said, and on a larger one it can be said. `corners.css` has the same steps | eye |

### `app/components/taste/layer.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NOTE_STAYS` | 6000 | Time to read the note and to press "Undo" | eye |

## Fingerprints

### `core/fingerprint/settle.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `CLASH_FROM` | 5 | Two steps of a rubric are three or four points apart | fingerprint-opinions |
| `DISPUTED_FROM` | 0.05 | In trials two writers clashed on one trait in a hundred, and answers about different games on thirty | fingerprint-opinions |

### `core/fingerprint/work.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEEP_MINUTES` | 60 | A writer that dies gives its games back after that | fingerprint-work |

### `core/fingerprint/answer.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_LEFT_OUT` | 5 | Whoever invents more choices didn't work with the list | fingerprint-answers |

## Sources

### `core/igdb/client.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `RateLimiter` | 4, 8 | Requests a second and open ones, for all programs together | terms, igdb-client |
| `IGDB_PAGE_SIZE` | 500 | The most that IGDB sends at once | terms |

### `core/steam/calls.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `DAILY_CALLS` | 97_500 | Calls a day for upkeep, leaving 2,500 for libraries | terms, steam |
| `MAX_REFUSALS` | 6 | Then the run ends, and the next one goes on | steam, steam-shop |

### `core/steam/store.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ASK_AGAIN_AFTER` | 90 | Days. Ages and descriptions hardly ever change, and all apps together are 3,300 calls | steam-shop |
| `AT_ONCE` | 1_000 | Apps looked up at a time, because finding the next ones takes a second or two | nobody |

### `core/steam/client.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ITEMS_AT_ONCE` | 50 | Apps in one question to the shop. Steam names no limit, and all 50 were answered in half a second | steam-shop |

### `core/steam/sync.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ENOUGH_REVIEWS`, `MAX_DOUBTS` | 20 · 5 | When so many games with so many reviews lose half of them in a row, Steam is at fault | steam-pace |
| `BELIEVED_AFTER` | 20 hours | A loss that Steam still reports then is real | steam-pace |
| `NEW_FOR` | 90 days | Unknown games this new go before the older ones, because a hit is unknown at first | nobody |

### `core/steam/pace.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `WORTH_ASKING` | 0.02 | Reviews are asked for again once they have probably grown by this share | steam-pace |
| `SHARE_OF_AGE` | 0.3 | Reviews grow with a game's age to this power. Measured with 203 games | nobody |
| `WAITS` | 100, 1 of 24 hours, 3 days · 5, 6 hours, 14 days · 0, 1 day, 45 days | How well a game is known, and its shortest and longest wait. Together 8,800 calls a day | steam-pace |

### `core/steam/extras.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `RECENT_DAYS` | 90 | Days. A patch or a price has shown by then, and most known games have enough reviews | steam |
| `WORTH_ASKING_FROM` | 200 | Reviews in all. Of 16 games drawn by chance for each size, 11 with 2,000 or more had ten reviews lately or on the Steam Deck, 6 with 200 to 499, and 2 with 50 to 99 | steam |
| `ASK_EVERY`, `GOOD_FOR` | 7 days · 30 | Two calls a week for 14,300 games are 4,100 a day. After 30 days without an answer the page is silent | steam |
| `FEWEST_SHOWN` | 10 | As many as Steam's total needs to count | steam |
| `AT_ONCE` | 250 | Apps, with two calls each. The totals and these questions get half of the calls each while both have a first round to do | nobody |

### `core/igdb/guard.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ENOUGH`, `MOST_LOST` | 10 · 0.5 | A page on which so many games, and this share, lost the same thing is not stored | roll-call |
| `MOST_RENAMED` | 0.2 | The same for games that have another name behind the same number | roll-call |

### `core/wikidata/client.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SHORTEST_PAUSE` | 500 | After each answer it rests as long as the answer took, and at least this | terms |

### `core/wikidata/import.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BATCH` | 500 | Twice as many take more than twice as long | nobody |

### `core/wikidata/reviews.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MAX_LOST_REVIEWS` | 0.2 | An answer that lacks more of the known scores is not believed | wikidata |

### `core/wikidata/awards.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MAX_LOST_AWARDS` | 0.2 | An answer that lacks more of the known awards is not believed | wikidata |
| `MOST_YEARS_EARLY` | 5 | Outer Wilds won four years before it came out. F1 2020 has an award of 2011 on Wikidata, which belongs to another game | wikidata |
| `SHOWN` | 6 | One row on a desk and three on a phone. 41 of 746 games have more | wikidata |

### `core/wikipedia/client.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SPACING` | 7_500 | 8 requests a minute. 10 are allowed to a program without an address for contact | terms, wikipedia |
| `FIRST_WAIT` | 60_000 | A refusal lasts until the minute is over | wikipedia |

### `core/wikipedia/reviews.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_REVIEWS` | 500 | In December 2026 the longest table had 79 reviews | `test/critics.test.ts` |

### `core/wikipedia/import.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LISTED_AT_ONCE`, `READ_AT_ONCE` | 500 · 50 | The most that Wikipedia sends at once | terms |
| `MOST_UNREADABLE` | 0.01 | One strange article is somebody's. One in a hundred, and more than four, is a fault of ours | `test/wikipedia.test.ts` |

### `core/igdb/scene.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LEAST_WIDTH`, `NARROWEST` | 1280 · 1.5 | Fewer pixels are a blur, and narrower pictures are posters | import |
| `LEAST_ARTWORKS` | 3 | With one or two of them, six in ten had a logo on it | import |

## Upkeep

What follows from them is in [upkeep.md](upkeep.md).

### `core/upkeep/schedule.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PLAN` | full 7, 21 · changes 6 · Wikidata 3, 14 · Wikipedia 7, 21 · backup 3 | How often each step is done, how late is a reason to look after it, and how long it may take | upkeep |
| `FIRST_PAUSE`, `LONGEST_PAUSE` | 15 minutes · 12 hours | After a failure, twice as long each time | upkeep |
| `WORTH_STARTING` | 500 | With fewer calls left to Steam today it waits | nobody |

### `core/upkeep/steps.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STEAM_TURN` | 30 minutes | Then the other steps get a turn | nobody |

### `core/upkeep/status.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TOO_MANY_FAILURES` | 3 | One failure happens to every source now and then | upkeep |

### `core/upkeep/tidy.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ALL_VALUES_FOR`, `NOTES_FOR` | 90 days · 400 days | After that, of a source's old values the last of each month stays, and notes about runs go | upkeep |

### `core/rebuild.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MAX_LOST` | listed games 0.03 · everything else 0.05 | A rebuild that nobody watches changes nothing when it would lose more | upkeep |

### `core/db/migrate.ts`

| Name | Value | What it decides | Test |
|---|---|---|---|
| `FIRST_STAMP` | 2026-12-26 UTC | A catalog made before this day keeps the original browser keys | slow-database |

### `core/backup/daily.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEEP` | 7 days, 5 weeks, 12 months | One backup of each stays | backup |
| `MOST_LOST` | 0.05 | A database that has less than the last backup by this share has lost something | backup |
| `DOUBTFUL_DAYS` | 30 | Days to review doubtful files outside accounts | backup |

### `core/backup/parts.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `CLEANUP_DAYS` | 2 | Days left for cleanup of deleted accounts after a missed run | backup |

### `core/backup/aside.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `STAYS` | 7 days | For tables that were copied before a migration, and for a catalog that another one replaced. With the 21 days of Coolify's backups less than the 30 that `/privacy` promises | begin |
| `LONGEST_COPY` | 1 day | A copy takes minutes. One that is still on its way then has broken off, and accounts can be in it | begin |
| `FORGOTTEN` | 28 days | Files with accounts that somebody made by hand beside the backups. Two days of the 30 are left for a run that fails | begin |

## The server

What happens beyond these is in [going-online.md](going-online.md#what-it-withstands).

### `cli/online.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SPARE` | 5 GB | What has to be free after a copy, or `npm run online` says that the disk could fill up. Postgres writes up to 2 GB beside it, and building a version takes 1 | online |
| `LEAST` | 2 GB | With less left after a copy, Postgres can stop in the middle and can't start again, so nothing is copied | online |
| `GROWS` | 11 | So many times as big as its file is a catalog in the database: 2.7 GB from 240 MB on 23 December 2026 | nobody |

### `core/db/client.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FOR_PAGES` | query 5_000, lock 2_000, reach 3 | Milliseconds that a query of the site may take and wait for a lock, and seconds to reach the database. Its slowest query needs less than one. Commands have no limit | slow-database |

### `app/crowd.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LONGEST` | 8_000 | Milliseconds until a page says "Try again". Who still waits then is hardly staying | slow-database |
| `PAGES` | 200 here, 16 at work, 24 and 2 of one network | The last of 200 waits two seconds on two cores. Sixteen keep ten connections to the database busy, and more only take turns. With 4 of one network, a flood from there made others wait twice as long. The same 24 per network wait separately for bodies | crowd |
| `SEARCHES` | 60 here, 4 at work, 12 and 2 of one network | A search costs the database as much as five pages. Before they had a line of their own, fifty at once made every page wait six seconds | nobody |
| `apps` | 64 here, 12 at work | Hosted apps share networks. Give them a separate line and let each account use one turn inside it | crowd |
| `ELSEWHERE` | 200 here, all at work | Lists of accounts and answers about a taste have lines of their own further on. Here they only don't wait for ever | busy, accounts-safety |
| `PICTURES_TO_COME` | 1_000 here, 16 at work, 300 and 8 of one network | Only pictures that we don't have yet. A page can want a hundred at once. They wait for IGDB and not for us, so they take no place from a page | pictures-served |
| `TRY_AGAIN_AFTER` | 5 | Seconds, for programs that come again by themselves | crowd |

### `app/remember.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PATIENCE` | 1_000 | Milliseconds that a page waits for something that it can do without | no-database |

### `app/account/visitor.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SHORTEST_KEY` | 32 | Letters of the key that Cloudflare adds. A shorter one could be guessed, and the site doesn't start with it | visitor |

### `app/serve.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `CONNECTIONS` | headers 10_000, all of it 30_000, looked at every 2_000, headers of 16_384 | Milliseconds and bytes. Somebody who sends a letter a second holds a connection for good otherwise | nobody |
| `MOST_CONNECTIONS` | 2_000 | Without a proxy in front. Each takes some 20 KB | nobody |
| `LOOK_AGAIN_AFTER` | 1_000 | Milliseconds until a missing file makes the site look for the files of another version again. A new version leaves them seconds before it gets visitors | serve |
| `KEPT_OPEN_FOR_PROXY` | 130_000 | Milliseconds, longer than the 90 seconds of Traefik, or a visitor could get a connection that is just being closed | nobody |
| `LONGEST_PATH` | 200 | Letters of an address in the log | serve |

### `cli/serve.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `FINISH_WITHIN` | 12_000 | Milliseconds for the pages that are under way when a server ends. More than `LONGEST`, and with the ten of `LEAVES_AFTER` less than the 30 seconds that Coolify gives | nobody |
| `LONGEST_SILENCE` | 30_000 | Milliseconds until a server counts as hanging | nobody |
| `FIRST_PAUSE`, `LONGEST_PAUSE` | 500 · 30_000 | Milliseconds before a dead server is started again, twice as long each time | serve |

### `cli/container.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LEAVES_AFTER` | 10_000 | Milliseconds that a container still answers after it was told to go. The proxy needs six to notice | nobody |
| `WAITS_FOR_DATABASE` | 30_000 | Milliseconds. The worker may start without the database after this long. Only the last container that had visitors can then receive them | probes |
| `STOPS_WITHIN` | 60_000 | Milliseconds for a step to come to a safe point. Then it is killed, and goes on in the next run | nobody |

### `cli/visitors.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ASKS_AT_START`, `ASKS_LATER` | 500 · 30_000 | Milliseconds between local checks of the site before and after it gets visitors. After two misses the shorter interval applies again | visitors |
| `MISSES` | 2 | So often in a row it may not answer | visitors |
| `READS_WITHIN` | 120_000 | Milliseconds that a new container waits for its fingerprints and for the order of the games on every word. On a very busy computer, with a database that didn't answer at first, the fingerprints took 30 seconds, and the order takes some 25. The image and Coolify give ten minutes for it, the wait of `WAITS_AT_MOST` and the migration together | visitors |

### `core/upkeep/keeper.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LOOKS_EVERY` | 1_000 | Milliseconds until the old version notices that a new one waits | keeper |
| `WAITS_AT_MOST` | 5 minutes | Longer than a step takes to end or to be killed, and a backup after that. The image has ten for all of it | nobody |
| `DEAF_FOR` | 2 times as long | After a backup that couldn't be made. The new version has given up by then | nobody |

### `core/builds.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT` | 3 | Versions: the one that runs, the one to go back to, and one more for pages that are still open | serve |

### `core/config.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PICTURES_GB` | 5 | Every size of every picture of 8,000 games, at 0.6 MB each, and of far more in the sizes that people really look at. `GOODPLAY_PICTURES_GB` sets another | nobody |

### `core/pictures/index.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LEAVE_FREE` | 2_000_000_000 | Bytes that the pictures leave to the database and everybody else on their disk | nobody |
| `STAYS` | 0.9 | So much stays when there are too many, or every new picture would look through all of them | pictures |
| `ASK_AGAIN_AFTER` | 25 | Days until IGDB is asked whether it still has a picture. Its own server drops a removed one after 30 | pictures |
| `SAY_AFTER` | 10 | Minutes between two lines in the log about pictures that didn't come | nobody |
| `PAUSE` | 250 | Milliseconds between two such questions. A full folder is through in five hours | nobody |

### `core/pictures/client.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TIMEOUTS` | 2_000, 5_000, 5_000 | Milliseconds for each of three tries. The middle picture takes 50 to 100, and one in twenty 300, so the first try is given up early | pictures |
| `PAUSES` | 100, 600 | Milliseconds before the second and the third try | nobody |
| `ALTOGETHER`, `LEAST` | 7_000 · 500 | Milliseconds for all tries, because a visitor's request ends after 8 seconds, and what must be left for another one | nobody |
| `LARGEST` | 8_000_000 | Bytes. The largest that we have seen has one million | nobody |
| `SAVED_UP`, `PER_SECOND` | 1_000 · 20 | Requests that may go out at once after a quiet minute, and over time. So a new wall comes at once, and nobody can have us fetch the whole catalog in an hour | pictures |
| `FOR_VISITORS` | 800 | Of the saved requests. The planet and the check of old pictures wait before they take one of them, so a visitor's page never waits for those | pictures |
| `ENOUGH_FAILURES`, `LEFT_ALONE` | 4 · 30_000 | From so many pictures in a row on that didn't come with any try, IGDB is away, and is asked once in so many milliseconds. Counted apart for visitors and for ourselves | pictures |

### `core/pictures/address.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NARROWEST` | 12 | Pixels. What stands in for a picture has 3, and a browser says up to 8 of it in a wide window. The smallest picture on a page has 27 | trouble |

### `app/components/arriving.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `AGAIN_AFTER` | 4_000, 12_000, 40_000 | Milliseconds until a page asks again for a cover that didn't come. The last is longer than IGDB is left alone | trouble |

### `core/pictures/shelf.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `TOGETHER` | 32 | Files that are looked at together, so that the disk has time for others | nobody |

### `core/catalog/findable.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST` | 49_000 | Best known games to include in the game sitemaps | nobody |

### `app/sitemaps.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_LINKS` | 50_000 | Addresses per sitemap or index | terms |
| `MOST_BYTES` | 52_428_800 | Uncompressed bytes per sitemap or index | terms |

## In two places, on purpose or not yet

- **One more easing curve**, `0.32, 0.72, 0, 1` for sheets and cards, is written out in `app/components/feel/flow.tsx`, `which-game.css` and `taste.css`.
- **The type sizes of a caption** are in `caption.ts` and in `.caption` of `app.css`. The browser needs one and the server the other. Change both.

## The checks

The limits of lint stand in `.oxlintrc.json`, and [verify.md](verify.md#when-it-fails) says what to do about each.

### `verify/guards/texts.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `MOST_WORDS` | 12 | Every longer text on a page explained the page, or was a credit | eye |

### `verify/main.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `NEAR` | 12 | So many test files run at once without waiting for a place | nobody |

### `verify/lint.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `ROOM` | 1.05 | What was too large already may grow by this much, so that a fix in it isn't blocked | nobody |

### `test/support/made-up.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEPT` | 20 | Filled catalogs that stay on the server for tests, 10 MB each, because every worktree has its own | nobody |

### `test/support/leftovers.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LONGEST_RUN` | 2 hours | After that a test's database is dropped although nobody can tell whether its run is over. One that somebody is connected to stays | leftovers |

## Pictures for shared links

### `app/share/line.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PLACES`, `WAIT` | 4 · 4_000 | Places including the one drawing, and milliseconds including the wait | load |
| `PER_NETWORK`, `TOTAL` | 6 · 24 | New requests a minute from one network and from all of them | load |
| `READING` | 64 | Most disk reads together | load |

### `app/share/kept.server.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LIMIT`, `RESERVE` | 1_000_000_000 · 2_000_000_000 | Bytes to keep and bytes left free on disk | load |

### `app/share/paint.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `W`, `H` | 1200 × 630 | Size in pixels for a large card | eye |

## Computer needs

### `core/igdb/terms.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `PC_PLATFORMS` | 6, 14, 3, 13, 82, 161, 162, 163, 385 | IGDB's numbers for Windows, Mac, Linux, DOS, a browser, and the headsets that hang on a PC. With a computer Top games has 258,843 of 339,638 games, and 53,368 of those have no known platform | computer-only |

### `app/computer/early.tsx`

| Name | Value | Why | Held by |
|---|---|---|---|
| `LONGEST` | 8_000 | Milliseconds until a page shows itself as the server made it, when no games for the computer came. No answer takes longer | nobody |

### `core/computer/scale.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `SCALE` | 1 | First set of four steps. Seven did worse on the [same computers](research/system-requirements.md#does-the-whole-game-fit) | computer |

### `core/computer/write.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `BATCH` | 20 | Share one prompt without asking a writer to keep a long list straight | computer |
| `KNOWN` | 10 | Same popularity floor as in the trial | computer |
| `YEARS_APART` | 3 | Ask separately about a later release even without a remake or remaster tag. [Edition check](research/system-requirements.md#when-editions-need-different-computers) | computer |

### `core/computer/read.ts`

| Name | Value | Why | Held by |
|---|---|---|---|
| `KEEP_MS` | 60_000 | Refresh the games as often as the fingerprints. Nothing about the visitor stays | nobody |
