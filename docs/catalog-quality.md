# Is the catalog right?

397,000 entries come from IGDB. Rules make 350,000 games of them and bring Steam and Wikidata to each. Nobody can look at them all. This explains how we know how good the catalog is, what is still wrong, and how to mend it.

## The audit

```sh
npm run audit             # counts, compares with the last run, and remembers
npm run audit -- --all    # with examples for every line
npm run audit -- --dry    # doesn't remember this run
```

It takes 16 seconds on the real catalog. [Upkeep](upkeep.md) runs it after each of its rebuilds, and `status` tells when a number is above its limit. That can wait, unless [something big broke](upkeep.md#when-something-is-wrong). After a rebuild by hand, run it yourself. It says what got worse since the last run, and it fails (exit code 1) when a number is above its limit in [`core/audit/limits.ts`](../core/audit/limits.ts). After a mend, bring the limit down, so that it can't come back.

| It looks at | How |
|---|---|
| 656 games that must be there | Each by its name, with the right year, kind, cover and, for 240 of them, Steam page. An add-on must lead to its main game. |
| 553 searches that must work | Each has to bring its game to the first place, or among the first three where several deserve it. |
| Faults that a program can see | The same game twice, editions and add-ons with a page of their own, no year, no cover, older than its platforms, one Steam page at two games, a high score from few votes, a name in the wrong script, a prominent game that we know little about, a game that only Steam makes prominent and whose Steam page Wikidata doesn't confirm, a Wikidata item that doesn't look like its game. |
| 172 first pages | The start page and the first page of every genre, theme, decade and bigger platform, by popularity and by score. Nothing erotic or cancelled may hang there, and hardly anything without a cover. |

**Some numbers grow with the catalog.** Steam makes games prominent that hardly anybody has rated on IGDB. The 75 of them on 24 December 2026 were looked at: all are real games that people play on Steam, many of them from China, and none has a wrong Steam page. So being known through Steam alone is no fault, and the audit counts only those for which Wikidata doesn't name the same Steam page. Those are about 9 of the 75: seven are an edition whose page Wikidata gives to the main game, and two it doesn't know. The ten prominent games that we know little about are of the same sort. IGDB lacks their company, or once the genre.

### Where the games of the list come from

[`famous-games.tsv`](../core/audit/famous-games.tsv) holds only facts: year, kind, name, Steam app, and the lists that name the game. They are public and independent of IGDB. None of it comes from OpenCritic or Metacritic. Read in December 2026:

| Code | List |
|---|---|
| `best` | Wikipedia: List of video games listed among the best |
| `hall-of-fame` | Wikipedia: World Video Game Hall of Fame |
| `sales`, `sales-…` | Wikipedia: List of best-selling video games, and those of 21 platforms |
| `award-tga`, `award-dice`, `award-bafta`, `award-gdc`, `award-joystick`, `award-year`, `award-steam` | Wikipedia: winners and nominees of The Game Awards, D.I.C.E. Awards, BAFTA Games Awards, Game Developers Choice Awards, Golden Joystick Awards, other games of the year and The Steam Awards |
| `award-igf` | Wikipedia: Seumas McNally Grand Prize, for independent games |
| `award-japan`, `award-korea`, `award-germany`, `award-france` | Wikipedia: Japan Game Awards, Korea Game Awards, Deutscher Computerspielpreis, Pégases |
| `mobile-players` | Wikipedia: List of most-played mobile games by player count |
| `wd:japan`, `wd:korea`, `wd:china`, `wd:germany`, `wd:france`, `wd:poland`, `wd:brazil`, `wd:turkey`, `wd:arcade`, `wd:visualnovel`, `wd:browser`, `wd:android`, `wd:digitalcard`, `wd:board`, `wd:all` | Wikidata: the games of that country, platform or genre with articles in the most languages |
| `expansions` | Twelve well-known expansions, chosen by hand, to see that they lead to their game |

Year, kind and Steam app were read from Wikidata and, where it was unclear, from the game's Wikipedia article.

[`searches.tsv`](../core/audit/searches.tsv) was written by hand, the way people type: short forms, slips, numbers for Roman numerals, no accents or articles, other languages and scripts, a series alone, two games of one name, a name that is also a word. When a search fails, first ask whether the list is wrong.

## What a sample says

A program sees only the faults it knows. So 300 games were drawn by chance on 23 December 2026, 75 for each quarter of fame, spread over decades, platforms and kinds. Each was held against sources other than IGDB: shops, Wikipedia, MobyGames, the makers' pages. This was before the mends below.

| Field | Wrong | Missing | In the whole catalog, by estimate |
|---|---:|---:|---|
| Is a game at all | 2 of 289 | | 3% wrong (±4) |
| Name | 1 of 289 | | under 2% wrong |
| Year | 11 of 283 | 12 of 283 | 5% wrong (±5), 12% missing (±8) |
| Kind | 6 of 288 | | 4% wrong (±5) |
| Platforms | 12 of 282 | 31 of 282 | 2% wrong (±3), 16% missing (±8) |
| Developer | 4 of 285 | 61 of 285 | 2% wrong (±3), 56% missing (±11) |
| Marked as erotic or not | 0 of 288 | | under 2% wrong |

- **Of the 14,000 best known games, no year is missing, and 5 of 149 are wrong.** Most of those are the start of early access that IGDB doesn't mark as such, as for UnderRail.
- **What is missing is missing at the source.** Nearly all of it belongs to games that nobody has rated. For 11 of the 300 no source other than copies of IGDB could be found, so they count nowhere.

The matches were drawn apart from that:

| Matches | Drawn | Wrong | So of all like them |
|---|---:|---:|---|
| Steam, known games | 92 | 0 | under 4% |
| Steam, other games | 85 | 0, and one unsure | under 6% |
| Steam, those that agree least | 57 | about 5 | |
| Wikidata, by chance | 50 | 0 | under 7% |
| Wikidata, those that agree least | 25 | 1 another game, 4 another version, 2 unsure | |

On 26 December 2026 the audit found a different year and name for 640 games among 156,431 verified Wikidata matches.

## What was mended

Counted by the audit on a copy of the real catalog on 23 December 2026, before the first mend and after the last:

| | Before | After |
|---|---:|---:|
| Famous games that are missing or wrong, of 656 | 18 | 6 |
| Searches that don't bring up their game, of 553 | 49 | 5 |
| The same game twice | 1,365 | 206 |
| Editions and add-ons listed as games | 504 | 313 |
| Steam pages that two games link to | 1,514 | 1,371 |
| Games without a year | 83,354 | 80,875 |
| Four parts of a series in a row on a wall | 1 | 0 |
| Games in the catalog | 355,991 | 350,067 |

Of the 18 famous games two were faults of the list and one a fault of the audit. Those are mended too.

- **The same game is there once.** A port, an expanded game or a bundle with exactly the name of its game is that game. So is a better version that took its game's place on Steam, such as a director's cut, and a bundle of one game with its add-ons. [CONTEXT.md](../CONTEXT.md) says which ones share a page.
- **A small game with a few hundred happy buyers no longer beats a classic.** Steam's reviews start with 2,000 votes at the average, not 50, and the source with more votes weighs more. Reviews of an edition count for its game. Editions of add-ons and bundles containing only add-ons keep their votes out of the main game.
- **Critics of a late port stay out.** Chrono Trigger of 1995 had 75 from critics, and four of the five had reviewed the version for the Nintendo DS of 2008. Without them it had no critic score, and since 13 critics came from Wikipedia it has 84.
- **Single critics of a port are heard only where the game has fewer than three of its own.** Call of Duty 4 on the Nintendo DS is another game by another studio. The eight reviews for the main game average 97 before weighting and give it a critic score of 87.
- **Search reads what people type:** numbers for Roman numerals, slips in one word of several, two words written as one, and a leading "the" more or less.
- **The name of a known game is not read as a slip.** Every text with fewer than ten hits was doubted, so "stardew" was also read as "starter" and "starve", and `/for-you` offered Grand Theft Auto V. Now a text stands when it is in the name of a game with a popularity of 50 or more. Of 578 searches 561 bring up their game, as before. In 162 of them known games are gone from the first eight places. Most only looked alike, and some are other parts of a series, such as Fallout 4 for "fallout nv". After a name with a number the other parts still come, behind it.
- **A game's own name comes first.** "celeste" brought up Ni no Kuni before most games called Celeste, because its French name has that word. Now a game with the text only inside another name comes behind every game that has it in its own, in the search at the top, on `/feel` and on `/for-you`. Another name that is the text or begins with it keeps its place, or "gta" and "cod" would bring up unknown games before the series. Of the 553 searches 548 bring up their game, as before.
- **A Wikidata item that only knows a remaster goes to the original** when that has its name and year. That moved 156 of them. Another 173 wait for a person, because a second game has exactly their name and year.
- **Nothing erotic stands on a wall nobody asked for it on**, and the search finds it by its whole name. IGDB's theme marks 10,505 of them, and four keywords that only such games have mark another 76.
- **The start page shows one form of a game and at most two parts of a series.** Lists behind it stay complete, so The Last of Us and its remaster both stand there.

### Scores of the best known games on 23 December 2026

Of the 300 best known games 227 have a combined score, before and after.

| Moved by | Combined | Players | Critics |
|---|---:|---:|---:|
| Lowest | −3.8 | −7.6 | 0.0 |
| 5% | −0.8 | −1.5 | 0.0 |
| Median | 0.0 | 0.0 | 0.0 |
| 95% | +0.1 | +0.3 | 0.0 |
| Highest | +3.7 | +7.4 | +1.7 |
| Moved by 2 points or more | 6 | 13 | 0 |

The six are Final Fantasy VII (84.5 to 80.7), Batman: Arkham Asylum (79.7 to 83.4), Horizon Zero Dawn (86.8 to 83.6), Red Dead Redemption (86.9 to 84.3), Dark Souls (85.3 to 83.2) and The Witcher 2 (82.5 to 80.5). In each of them Steam reviews of the version that is sold today came to the game, and there are many more of those than of the old ratings.

### Rebuilding the same catalog on 26 December 2026

The 396,803 active entries still made 350,219 listed games, with 46,584 grouped under another game. The number with a combined score stayed at 8,508. Of the 300 most popular games before rebuilding, the same 263 had both scores afterwards. The largest change was 0.92 points for both sides together, 1.84 for critics and 0.04 for players. These figures compare the same games with the same source data, before reading any articles again.

## Corrections by hand

[`core/catalog/corrections.ts`](../core/catalog/corrections.ts) wins over the source: a name, a year, or that the reviews at IGDB are of a later game with the same name. Each entry says why. It holds for every import, because each rebuild applies it anew.

Use it only for games that many people look for and no rule can find. Correct the game on IGDB too, and take the entry out when the source says the same.

## What is still wrong

- **Famous games:** The Settlers Online, War Rock, School Days and Granado Espada have the year of a later release, because IGDB knows no earlier one. Clannad and Dead Island: Riptide lack their Steam page.
- **Searches:** "smo", "touhou", "kirby", "pokemon ruby and saphire" and "donjons et dragons baldur's gate" bring up another game first.
- **206 games stand there twice**, mostly because IGDB has two entries that don't name each other. Grand Theft Auto V Enhanced is the best known.
- **1,371 Steam pages belong to two games on IGDB.** The one that agrees better has the reviews.
- **23% of all games have no year and 15% lack a platform**, nearly all of them games that nobody has rated. Neither IGDB nor Wikidata knows it.
- **35 games are older than every platform they are on.** They are only counted, because the platform can be as wrong as the year.
- **A lost early access.** IGDB doesn't always mark it, so a few games have the year it began.
- **96 times two forms of a game hang on one wall**, nearly always a remaster beside its original in a list by score.
