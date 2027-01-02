<div align="center">

<a href="https://goodplay.gg"><picture><source media="(prefers-reduced-motion: reduce)" srcset=".github/readme/banner.webp"><source type="image/avif" srcset=".github/readme/banner.avif"><img src=".github/readme/banner.webp" alt="GoodPlay: find your next game by how it feels. A planet turns slowly, with words such as adrenaline and puzzles on its edge, and on each word a tower of covers." width="100%"></picture></a>

**Find your next game by how it feels. Every video game, with one score from critics and players.**

<p>
  <a href="https://goodplay.gg"><img src="https://shieldcn.dev/badge/Open-goodplay.gg-7c3aed.svg?logo=lu:Gamepad2&height=48&fontSize=18&iconSize=20&padX=18&radius=10" alt="Open goodplay.gg"></a>
</p>

<p>
  <a href="https://goodplay.gg/games"><img src="https://shieldcn.dev/badge/games-about%20340%2C000.svg?variant=secondary&logo=lu:Gamepad2" alt="About 340,000 games"></a>
  <a href="https://github.com/alp82/goodplay/commits/main"><img src="https://shieldcn.dev/github/last-commit/alp82/goodplay.svg?variant=secondary" alt="Last commit"></a>
  <a href="https://github.com/alp82/goodplay/actions/workflows/verify.yml"><img src="https://shieldcn.dev/github/ci/alp82/goodplay.svg?variant=secondary&workflow=verify.yml&branch=main&label=checks" alt="Checks on GitHub"></a>
</p>

[By feel](https://goodplay.gg) · [All games](https://goodplay.gg/games) · [Top games](https://goodplay.gg/top-games) · [For you](https://goodplay.gg/for-you) · [How the score works](https://goodplay.gg/about)

</div>

## Why GoodPlay

You know what you are in the mood for, but not which game that is. Say how it should feel, and GoodPlay shows you the games.

<table>
<tr>
<td width="50%" valign="top">

<img src="https://shieldcn.dev/badge/By%20feel-7c3aed.svg?logo=lu:Sparkles&size=xs" alt="By feel"><br>
**[Start with a feeling](https://goodplay.gg)**<br>
Calm, adrenaline, “one more go”. Pick a word and see its best games.

</td>
<td width="50%" valign="top">

<img src="https://shieldcn.dev/badge/Search-7c3aed.svg?logo=lu:Search&size=xs" alt="Search"><br>
**[Say it in a sentence](https://goodplay.gg/feel?more=feel.calm)**<br>
“Like Portal 2, but a lot more loneliness and no guns.”

</td>
</tr>
<tr>
<td valign="top">

<img src="https://shieldcn.dev/badge/Score-7c3aed.svg?logo=lu:Star&size=xs" alt="Score"><br>
**[One score, and where it comes from](https://goodplay.gg/about)**<br>
Critics count half, players count half. Every source is named.

</td>
<td valign="top">

<img src="https://shieldcn.dev/badge/For%20you-7c3aed.svg?logo=lu:Heart&size=xs" alt="For you"><br>
**[Games for your taste](https://goodplay.gg/for-you)**<br>
Say which games you loved. You don’t need an account.

</td>
</tr>
</table>

## A closer look

### A planet of words

Turn it, come closer, and every word has a tower of games. Or throw the die and see where you land. [Pick a feeling →](https://goodplay.gg)

<a href="https://goodplay.gg"><img src=".github/readme/by-feel.webp" alt="The planet of words: covers stand on its edge, and below them the words of one group" width="100%"></a>

### A planet of games

Games that feel alike hang side by side, and the best have the largest covers. Filter by platform, year or with whom you play. [See all games →](https://goodplay.gg/games)

<a href="https://goodplay.gg/games"><img src=".github/readme/all-games.webp" alt="The planet of games: a globe of covers, the best ones largest" width="100%"></a>

### Picked for you

“Made for you” or “Worth a look”: how well a game fits you is said in words and with reasons, never as a number. [Find yours →](https://goodplay.gg/for-you)

<a href="https://goodplay.gg/for-you"><img src=".github/readme/for-you.webp" alt="For you: the games that somebody loved, and below them large covers of games that fit their taste" width="100%"></a>

<sub>The games in these pictures are invented.</sub>

GoodPlay has a page for every game that [IGDB](https://www.igdb.com/) knows. It is a sibling of [GoodWatch](https://goodwatch.app), which does the same for movies and shows.

## How the score works

Critics count half and players count half. Sources with few votes are pulled toward the average of all games, and a source with very few votes doesn't count. When one side is missing, the page says so instead of showing a combined score. Most games have too few votes for a score, and that is a normal state.

The details are on [goodplay.gg/about](https://goodplay.gg/about). The numbers behind it are in [`core/scoring/score.ts`](core/scoring/score.ts), and `npm run rebuild` applies a change to every game.

## Run it on your own computer

You need Node 24 or newer and Docker.

```sh
npm ci
cp .env.example .env
npm run db:up
npm run demo
```

`.env` names the database. Nothing is guessed without it, so a second checkout can't end up at your real catalog. After an update, `npm run db:migrate` brings the database up to date.

`npm run demo` fills a separate database with 39 invented games and prints the command that shows them:

```sh
GOODPLAY_DATABASE=goodplay_demo npm run dev
```

Open http://127.0.0.1:15470. Every page says that these games are made up. The demo needs no account and no real data.

To put a copy on a server, follow [the steps for Coolify](docs/going-online.md).

## Import the real catalog

IGDB asks for a free Twitch developer account:

1. Register an application at https://dev.twitch.tv/console/apps with the client type "Confidential". Any redirect URL will do.
2. Put its client ID and a new client secret into `.env`. If you'd rather keep them outside the project, set `IGDB_CLIENT_ID_FILE` and `IGDB_CLIENT_SECRET_FILE` to files that hold one value each.
3. Check that IGDB still answers the way the importer expects: `npm run igdb:check`

Then import, and start the app without `GOODPLAY_DATABASE`:

```sh
npm run import
npm run steam -- --limit=2000
npm run wikidata
npm run rebuild
npm run dev
```

<details>
<summary><b>What each command does, and how long it takes</b></summary>

| Command | What it does | How long it takes |
|---|---|---|
| `npm run import` | Reads all games from IGDB, then calculates scores and similar games. | About 7 minutes of reading and 3 of calculating for 397,000 games |
| `npm run import:pictures` | Reads only the wide pictures behind the games' pages. Needed once for a catalog that was imported before they existed. The other imports bring them along. | 4 minutes for 438,000 ids |
| `npm run videos` | Checks up to 20,000 video links and searches for short reviews. Hide a pick across games with `npm run videos -- --remove=VIDEO_ID`. | About three minutes for a full batch |
| `npm run import:update` | Reads what changed since the last import, then calculates again. | Half a minute for a few hundred games, and 2 minutes of calculating |
| `npm run steam` | Fetches how many Steam reviews are positive, for the best known games first, and again for totals that have probably changed. Of games with 200 reviews it also asks how many are positive in the last 90 days and from the Steam Deck. Without `--limit` it goes on through all 184,000 games with a Steam page, at most 100,000 a day. With `--shop` it asks from which age the games are and how Steam describes them in German, 50 games a call. | About 110 games a minute |
| `npm run wikidata` | Reads awards, names in more languages and links to wikis, stores and Wikipedia from Wikidata. It needs no account. The first run reads 194,000 items, and later ones only those that changed. | About 30 minutes the first time, then 2 minutes when little changed |
| `npm run wikipedia` | Reads what single magazines and sites gave a game, from the review tables of English Wikipedia. Run it after `npm run wikidata`, which knows the article of each game. It needs no account, and asks 8 times a minute. The first run reads 16,800 articles, and later ones only those that changed. | About 45 minutes the first time, then 5 to 10 |
| `npm run rebuild` | Calculates matches, scores, search, similar games and the planet again from what is stored. Run it after Steam totals, Wikidata's items or Wikipedia's reviews came in. | About 3 minutes |
| `npm run audit` | Counts what is wrong in the catalog, against a list of games and searches that must be right, and says what got worse since the last time. Upkeep runs it after each of its rebuilds. [`docs/catalog-quality.md`](docs/catalog-quality.md) explains it. | Half a minute |

</details>

You can stop the first six at any time with Ctrl+C. The same command goes on where it stopped.

From then on, `npm run upkeep` does whatever is due, and `npm run upkeep -- status` says whether all is well. [`docs/upkeep.md`](docs/upkeep.md) explains how it runs by itself, and how to get everything back after a loss.

A few Steam pages and Wikidata items can't be matched to a game with certainty. `npm run match -- list` and `npm run match -- list wikidata` show them, and `npm run match` explains how to decide. Verifying another Wikidata item replaces the previous one for that game. A game can have several Steam apps.

## Game fingerprints

A fingerprint says what a game is like, trait by trait. Agents fill it in, several at once, and the commands below hand out the work and check what comes back. [`docs/fingerprints.md`](docs/fingerprints.md) explains how to run it.

```sh
npm run fingerprint -- start <definition.json> --games=5000
npm run fingerprint -- status
npm run ai-cost                       # calls, tokens and time of the writers, day by day. --days=N, --json
```

## What a PC game needs

These are estimates from a writer, separate from scores. [How to update and restore them](docs/upkeep.md#computer-needs).

| Command | What it does | Time |
|---|---|---|
| `npm run computer -- write --account=<folder> --calls=10` | Ask about known Windows games without an answer | About seven minutes for ten thousand games |
| `npm run computer -- backup <file>` | Save all the answers by IGDB number | Seconds |
| `npm run computer -- restore <file>` | Add missing answers from a backup | Seconds |

## Finding a game by feel

Name games you like, and say what you want more or less of: "like Oxenfree, but with more puzzles and hardly any fighting". GoodPlay compares the fingerprints and says what made the difference. The similar games on a game's page are chosen the same way. [`docs/feel.md`](docs/feel.md) explains how it works.

```sh
npm run feel    # measures how well fingerprints tell which games are alike
```

## Games for your own taste

Say on the page "For you", or on any cover, what you think of games you have played. GoodPlay learns from their fingerprints what you go for, shows it in covers and in words that you can take out, and finds games for you. What you say stays in your browser, unless you have an account. [`docs/taste.md`](docs/taste.md) explains how it works.

```sh
npm run taste    # measures with invented players how well a taste finds games that were hidden from it
```

## Whether the recommendations are good

236 questions have judged answers: sentences, games and invented players. They say how good the first games are, and `npm run verify` fails when a change makes them worse. [`docs/judged.md`](docs/judged.md) has the results, and says how to have new questions judged.

```sh
npm run judged    # how good each kind of recommendation is, and what got better or worse
```

## Accounts

Nobody needs one. Whoever has one finds their games on every device. People sign in with Google, Steam, Discord, a link by mail or a password, and each way shows once it is set up. Steam and mail work at once on your own computer, where mails are written to `.accounts/mails`.

```sh
npm run accounts -- status    # which ways are set up, and what the others need
npm run accounts -- backup    # everybody with an account and their lists, in one file
```

[`docs/accounts.md`](docs/accounts.md) explains how it works, what is stored about somebody, and what a public site needs.

## Work on it

```sh
npm run verify            # is this change fine? 5 to 20 seconds for a small one
npm run verify -- --all   # everything, before a push
npm run test:browser      # opens every page in Chromium, Firefox and WebKit
npm run build             # a new version, in a folder of its own. A site that runs goes on with the old one
npm start                 # runs the newest one, and starts it again when it dies
npm run build -- back     # makes the version before it the current one
```

[`docs/verify.md`](docs/verify.md) explains what runs and how to mend each kind of failure. The tests have a database server of their own (`npm run db:test`), which `npm run verify` starts. They never touch your catalog, and they contact none of the sources, and neither Google nor Discord.

To add something, start with [`docs/recipes/`](docs/recipes/README.md). `npm run new` makes the files that are always the same, with their test: a page, a source, a command or a table.

<details>
<summary><b>All documents</b></summary>

- [`docs/map.md`](docs/map.md) shows the parts, and how data and requests flow through them.
- [`docs/liked.md`](docs/liked.md) says what people like here, with pictures.
- [`docs/numbers.md`](docs/numbers.md) lists every number that somebody chose, and why.
- [`CONTEXT.md`](CONTEXT.md) explains the terms used in the code and on the pages.
- [`docs/research/game-data-sources.md`](docs/research/game-data-sources.md) explains why these sources were chosen, and their terms.
- [`docs/look.md`](docs/look.md) explains the wall of covers, the motion and the pixel effects.
- [`docs/fingerprints.md`](docs/fingerprints.md) explains how fingerprints are written, checked, settled and backed up.
- [`docs/feel.md`](docs/feel.md) explains how games are found by feel, and how we know that it works.
- [`docs/taste.md`](docs/taste.md) explains how somebody's own taste is learned, measured and kept private.
- [`docs/accounts.md`](docs/accounts.md) explains signing in, the list on several devices, and how both are kept safe.
- [`docs/upkeep.md`](docs/upkeep.md) explains how the catalog stays up to date, what is backed up, and what to do when something is wrong.
- [`docs/going-online.md`](docs/going-online.md) has the steps to a public site, what it withstands, and what its owner has to decide.
- [`docs/performance.md`](docs/performance.md) shows how fast pages and searches are with 400,000 games.

</details>

The banner and the pictures above come from [`.github/readme/`](.github/readme), where `render.mjs` and `shots.mjs` make them again. Every game and cover in them is invented.

`npm run db:down` stops the database and keeps its data. `docker compose down --volumes` deletes the data too.

## Data and credits

Videos use [YouTube API Services](https://www.youtube.com/t/terms). Only the player connects a visitor to YouTube after Play. YouTube may show ads. GoodPlay gets no share.

Game data comes from [IGDB.com](https://www.igdb.com/). Review totals come from the Steam Web API by Valve. What single critics gave a game comes from [Wikipedia](https://en.wikipedia.org/) and [Wikidata](https://www.wikidata.org/), and awards and some names and links from Wikidata. Its data is free for everyone to use. GoodPlay is not affiliated with or endorsed by any of them. GoodPlay is non-commercial, and IGDB's free terms depend on that. What each source allows, and what is still open with Steam, is in [the research document](docs/research/game-data-sources.md).

The typeface is [Mona Sans](https://github.com/github/mona-sans) under the [SIL Open Font License](app/fonts/OFL.txt). The pixel effects and the signs on the planet of words are drawn with [pixelfx](https://github.com/patch-gg/pixelfx) under the [MIT License](app/fx/NOTICE.md).
