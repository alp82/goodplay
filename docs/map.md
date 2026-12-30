# The map

What lives where, how things flow, and where newcomers break something. How to add something is in the [recipes](recipes/README.md).

## The parts

| Part | What it owns | Nobody else |
|---|---|---|
| `core/igdb/`, `core/steam/`, `core/wikidata/`, `core/wikipedia/` | Asking a source, and storing what it said | asks a source |
| `core/sources.ts` | What each source is, in one entry: its number at IGDB, whom it speaks for, its scale, what its votes weigh, how much of it may disappear at once, and its credit | writes one of these a second time |
| `core/matching/` | Which id is which game (`matches.ts`), and whose ids, votes and names count for a game (`counts.ts`). A source only brings a judge, as in `core/wikidata/rebuild.ts`, and a person decides with `npm run match` | asks `external_ids`, or decides whether an edition or a port counts |
| `core/critics/` | Which magazines we hear, what "8.4/10" or "B+" is worth, and one value for each game from its critics | reads a critic's score |
| `core/scoring/` | The score, and the history of every value | calculates one |
| `core/catalog/` | The list of games: rebuilding it, searching it, the address of a search | queries `catalog` for a page |
| `core/similarity/` | Games alike by IGDB's terms, and the words for that | |
| `core/fingerprint/` | Lists of traits, writers, their answers, and one fingerprint out of several answers. It knows no single trait | writes `fingerprint_…` tables |
| `core/computer/` | The parts of a PC, the steps of the scale, what a writer thinks a game needs, and how to compare the two | turns those needs into a hint about running it |
| `core/feel/` | Finding by feel, and how alike two games are. It keeps all fingerprints in memory | knows a trait by name |
| `core/find/`, `app/wished.server.ts` | What somebody types on "All games" and in "Top games": as names, and as what they mean. One answer for both, and the words that complete others | reads a search in a second way |
| `app/routes/steam-games.ts`, `app/taste/steam.server.ts`, `core/steam/library.ts` | [Importing played games once](taste.md#connect-steam), saving the matches in Your games separately from taste | |
| `core/taste/` | What follows from what somebody said. It stores nothing | |
| `core/judged/` | Questions with judged answers and sentences with what they mean, and how close the recommendations come to them: `npm run judged` | |
| `core/accounts/`, `app/account/` | Signing in, and somebody's list on the server | touches the tables `account…` |
| `core/upkeep/`, `core/backup/` | What is due and when, and copies of what can't be fetched again | |
| `core/audit/` | Counting what is wrong in the catalog: `npm run audit` | |
| `core/pictures/`, `app/pictures.server.ts` | Covers and wide pictures: fetching what somebody wants to see, and keeping it in `pictures/` below a limit | asks IGDB for a picture, or writes its address |
| `app/share/`, `core/catalog/share.ts` | The [pictures for shared links](upkeep.md#pictures-for-shared-links), drawn by a separate worker | composes a picture for another site |
| `core/planet/`, `app/planet.server.ts` | The [planet](look.md#the-planet): which game hangs where, what its regions are called, and the sheets with its covers, in `planet/` | gives a game a place |
| `core/word-planet/`, `app/word-planet.server.ts` | The [planet of words](look.md#the-planet-of-words): which games stand on which word and in what order, and what words have in common, in `planet/words/` | puts the games of a word in order |
| `core/db/` | Connections, migrations, locks, and in `rights.ts` which tables the public site may write to. Every migration sees to that, and the tests of the pages run with these rights | |
| `app/routes/` | One file for each address. It asks `core/` and shows the answer | |
| `core/language.ts`, `app/texts/` | Every text in [English and German](recipes/language.md) side by side, and the way from an address in one language to the other. The site is built once for each | writes a text into a page, or `/de` into an address |
| `app/calculating/` | Two workers beside the thread that makes the pages. Whatever compares a game with all others runs there, by its name in `questions.ts` | starts a thread |
| `app/serve.ts`, `cli/serve.ts`, `core/builds.ts` | The server, what starts it again and changes it over, and the versions in `builds/` | writes a line per request |
| `app/visits.tsx` | Counting visits on the real site, and what may leave the browser for it | sends anything to another server |
| `app/crowd.server.ts` | Whose turn it is. No page waits for ever, and nobody can take all places | |
| `app/wall/` | How big a cover is and where it hangs. The same on the server and in the browser | sizes a cover |
| `app/back/` | [The way back from a game](look.md#the-way-back-from-a-game): the page that waits below it, the flight between both, and what a game's page knows about where it was opened | links to a game's page (`game-link.tsx`), or keeps two pages |
| `app/planet/` | Drawing the planet and flying over it, and the piece of it on a game's page. No page waits for it | draws with WebGL |
| `app/word-planet/` | Drawing the planet of words and moving on it. `words.ts` has the words, `scene.ts` brings the parts together, `left.ts` keeps to the games that the line leaves, `paint/` draws, `moons/` is the sky, and `phone/` is where everything stands on a phone. `moments.ts` says what happens, for effects. No page waits for it | draws words with WebGL |
| `app/charts/`, `app/components/charts/` | [Top games](look.md#top-games): what is chosen as an address and as a title, the winners of the years, how many games each word leaves, and covers that travel when the wall changes | writes an address of Top games |
| `app/corners/` | What somebody says about a game on its cover, and who hears it: `corners.tsx` draws the signs, `hands.ts` hears mouse, finger and keys, and `stage.ts` lays the signs on the covers that a planet draws | puts something to press on a cover |
| `app/feel/`, `app/taste/` | Words, addresses and state for those pages | |
| `cli/` | Commands. They read arguments and call `core/` | |
| `made-up/` | Invented games, and made-up versions of every service, for tests and the demo | |
| `scaffold/` | What `npm run new` writes | |
| `ops/coolify/` | What a [public server](going-online.md) needs beside the `Dockerfile`: its logins and its settings | |
| `verify/` | The guards behind `npm run verify`, and their lists | |
| `test/browser/` | Opening every page in browsers, and walking through what people do | |

- **`core/`, `cli/` and `made-up/` never import from `app/`**, and lint says so. Node runs their `.ts` files as they are, so imports end in `.ts` and there is no `enum`.
- **Every part of `core/` has a door.** A new part is entered through its `index.ts` only, and older ones through the files that `verify/doors.ts` names. So the rest of a part can change without anybody noticing.
- **A database holds real games or made-up ones, never both.** `catalog_origin` says which, and imports refuse the other kind.

## From an address to the covers

1. `app/serve.ts` hands `/de`, `/de.data` and what lies below `/de/` to the German build and the rest to the English one. Before that, `app/language-choice.ts` sends whoever wants German from an English page to the same one there. `app/routes.ts` finds the file for the address, and its `loader` runs on the server.
2. `readCatalogQuery` turns the address into a query, and leaves out what makes no sense.
3. `findWished` in `core/find/` reads what somebody typed, and `findGames` asks Postgres for one page of `catalog`, one flat row for each game. For the planet it also gives the numbers of all that were found.
4. `<Wall>` gives each game a size by its score (`cover-size.ts`), works out three layouts for phone, tablet and desk (`layout.ts`), and estimates the height of the words (`caption.ts`).
5. The browser shows the layout that fits its width. It works out the same from the same numbers, so nothing jumps.
6. Picking critics or players happens in the browser alone, and `regrow.ts` moves the covers.

**What is somebody's own comes later:** the page opens, `app/taste/ask.ts` sends their list in the body of a `POST` to `/taste/…`, `core/taste/` works out an answer in a worker, and the server forgets it.

## From a source to a page

1. `npm run import`, `steam`, `wikidata` and `wikipedia` store what was said: `games`, `external_ids`, `observations`, `steam_store`, `wikidata_…`, `wikipedia_…`. A new value ends the old row and adds one.
2. `rebuildAll` calculates the rest in one transaction: `corrections`, `foldings`, the decisions in `external_ids`, the `observations` that come from single critics, `game_scores`, `catalog`, `catalog_counts`, `ways_to_play`, `search_names`, `search_words`. After that come `similar_games`, and the places of new games in `planet_places`.
3. Pages read what was calculated, and nothing else.

Fingerprints flow beside it: `fingerprint_answers` come from writers, `settle.ts` calculates `fingerprints`, and `core/feel/memory.ts` takes in new ones every minute.

## Where the truth is

| About | The truth | Made from it |
|---|---|---|
| What IGDB says about a game | `games` and `releases`. The names of its genres, themes, modes and keywords are in `terms` | `catalog` |
| Who can play with whom, and in which languages | `multiplayer`, `mode_ids` and `…_language_ids` in `games`, as IGDB says it | `ways_to_play`, and from that `plays` in `catalog` for the filter, both by the rules in `core/catalog/ways.ts`. The rest a page reads itself |
| From what age a game is | `age_rating_ids` in `games` as IGDB says it, and the age in `steam_store` | `age` in `catalog` for the filter, by the rule in `core/catalog/ages.ts`. The page of a game reads the signs itself |
| How Steam describes a game in German | `german` in `steam_store`. It is null where Steam had only another language | the game pages in German, through `summaryOf` in `app/components/summary.ts`. Where there is none they show the English one |
| What a game is called in Germany | `alternative_names` with "German title" as comment, and `wikidata_names` | every German page, by the rule in `core/catalog/german-titles.ts` |
| What a game won | `wikidata_awards`, and which awards we name in `core/wikidata/award-list.ts` | nothing, a page reads it |
| What a critic gave | `wikipedia_reviews` and `wikidata_reviews`, as written, and the reading of it in `core/critics/scores.ts` | `observations` of the source `wikipedia` |
| What IGDB has wrong about a game | `core/catalog/corrections.ts`, with a reason for each | `corrections`, `catalog` |
| A score and the figures shown beside it | `observations`, and the rule in `core/scoring/score.ts` | `game_scores` with the raw figures and links in `breakdown`, `catalog` |
| Which game an id is | a person's decision in `external_ids`, then the rules | the rest of `external_ids` |
| What a game feels like | `fingerprint_answers` | `fingerprints` |
| Where a game hangs on the planet | `planet_places`. Its fingerprint said where it belongs when it came, and it stays there | the map and the sheets in `planet/` |
| Which games stand on a word of the planet | `fingerprints`, the names, summaries and keywords in `games`, and the rules in `core/word-planet/strength.ts` | the files in `planet/words/` |
| What somebody loves | their browser, and their account if they have one | nothing that stays |
| Which sources there are | `core/sources.ts` | the score, the matches, upkeep and the credits |
| A term | [CONTEXT.md](../CONTEXT.md) | |
| A number | the code, listed in [numbers.md](numbers.md) | |

For PC hints use [the computer door](../core/computer/index.ts). Pass the three numbers returned by `readComputer` in the separate `computer` option of `findWished` or `findGames`, including for Top games. Only take them from a private request body, never from a link. Don't cache that response or log the body. `readNeeds(sql)` gives game ids and estimates, preferring the title's own answer over the fingerprint family's. See [which editions get their own](research/system-requirements.md#when-editions-need-different-computers). `compareNeeds(needs, computer)` works in the browser too. A missing game means unknown. The ordinary order still breaks ties. The same option leaves out what has no version for a PC, by `forPc` in [`filter.ts`](../core/catalog/filter.ts): that one rule knows the platforms, and that a platform somebody asks for wins. `bestOfYears` takes the option too, so a year has the game that its own list begins with, and `countForPc` says how many there are. Whoever orders games outside of the database, as the planet of words does, asks `turnsFor`. All that a page shows for a computer comes from `POST /computer/…` ([`computer.ts`](../app/routes/computer.ts)): the wish stands in the address as on the page, the three numbers in the body. What is kept there is only which games there are for any computer. In the browser [`use-for.ts`](../app/computer/use-for.ts) asks for it on a page, and [`own.ts`](../app/word-planet/own.ts) for the planet of words. The writer and backup have separate Node entry points.

**Can't be fetched or made again:** `computer_needs`, `fingerprint_answers`, the places in `planet…` (a new planet would be another one), the tables of accounts, a person's decisions in `external_ids`, and the history in `observations`.

## Five places where a newcomer breaks something

1. **Naming the real catalog in a new worktree.** `npm run db:migrate`, `import` and `upkeep` would put its unfinished migrations there for good. [Name another database first](recipes/README.md#before-the-first-command).
2. **Changing a rule and forgetting the rebuild.** A new score rule or a new reason changes no page until `npm run rebuild` ran. Tests rebuild by themselves, so they stay green.
3. **Putting something about a person where it stays:** in an address, a log, an error or a cache. `test/taste-pages.test.ts` guards the answers that it lists, so a new one has to go on its list.
4. **Changing what is written in two worlds.** The type sizes of a cover's words are in `app.css` and in `caption.ts`, and the wall is worked out on the server and in the browser. Change one of them and words are cut, or covers jump.
5. **Starting a new list of traits on the real database.** From then on all writers fill the new one. The pages stay with the old one until the new one has half as many games, and then know only those. See [the recipe](recipes/fingerprint-trait.md).

Game videos start in the IGDB import. `game_videos` keeps links and checked metadata, `video_searches` records attempts, and `hidden_videos` holds editorial removals. [YouTube checks](../core/youtube/index.ts) run in upkeep. [Game videos](../app/components/game-videos.tsx) opens a player only after a press.
