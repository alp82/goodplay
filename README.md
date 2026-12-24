# GoodPlay

GoodPlay helps you find a video game worth playing. It has a page for every game that [IGDB](https://www.igdb.com/) knows, with one score from critics and players, the sources behind that score, and similar games with a reason for each. It is a sibling of [GoodWatch](https://goodwatch.app), which does the same for movies and shows.

It runs on your own computer. There is no public version yet, but [a short list of steps](docs/going-online.md) puts it on a server with Coolify.

## Start it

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

| Command | What it does | How long it takes |
|---|---|---|
| `npm run import` | Reads all games from IGDB, then calculates scores and similar games. | About 7 minutes of reading and 3 of calculating for 397,000 games |
| `npm run import:pictures` | Reads only the wide pictures behind the games' pages. Needed once for a catalog that was imported before they existed. The other imports bring them along. | 4 minutes for 438,000 ids |
| `npm run import:update` | Reads what changed since the last import, then calculates again. | Half a minute for a few hundred games, and 2 minutes of calculating |
| `npm run steam` | Fetches how many Steam reviews are positive, for the best known games first, and again for totals that have probably changed. Of games with 200 reviews it also asks how many are positive in the last 90 days and from the Steam Deck. Without `--limit` it goes on through all 184,000 games with a Steam page, at most 100,000 a day. | About 110 games a minute |
| `npm run wikidata` | Reads awards, names in more languages and links to wikis, stores and Wikipedia from Wikidata. It needs no account. The first run reads 194,000 items, and later ones only those that changed. | About 30 minutes the first time, then 2 minutes when little changed |
| `npm run wikipedia` | Reads what single magazines and sites gave a game, from the review tables of English Wikipedia. Run it after `npm run wikidata`, which knows the article of each game. It needs no account, and asks 8 times a minute. The first run reads 16,800 articles, and later ones only those that changed. | About 45 minutes the first time, then 5 to 10 |
| `npm run rebuild` | Calculates matches, scores, search, similar games and the planet again from what is stored. Run it after Steam totals, Wikidata's items or Wikipedia's reviews came in. | About 3 minutes |
| `npm run audit` | Counts what is wrong in the catalog, against a list of games and searches that must be right, and says what got worse since the last time. Upkeep runs it after each of its rebuilds. [`docs/catalog-quality.md`](docs/catalog-quality.md) explains it. | Half a minute |

You can stop the first six at any time with Ctrl+C. The same command goes on where it stopped.

From then on, `npm run upkeep` does whatever is due, and `npm run upkeep -- status` says whether all is well. [`docs/upkeep.md`](docs/upkeep.md) explains how it runs by itself, and how to get everything back after a loss.

A few Steam pages and Wikidata items can't be matched to a game with certainty. `npm run match -- list` and `npm run match -- list wikidata` show them, and `npm run match` explains how to decide.

## Game fingerprints

A fingerprint says what a game is like, trait by trait. Agents fill it in, several at once, and the commands below hand out the work and check what comes back. [`docs/fingerprints.md`](docs/fingerprints.md) explains how to run it.

```sh
npm run fingerprint -- start <definition.json> --games=5000
npm run fingerprint -- status
```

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

## How the score works

Critics count half and players count half. Sources with few votes are pulled toward the average of all games, and a source with very few votes doesn't count. When one side is missing, the page says so instead of showing a combined score. Most games have too few votes for a score, and that is a normal state.

The app explains the details on its page "How the score works". The numbers behind it are in [`core/scoring/score.ts`](core/scoring/score.ts), and `npm run rebuild` applies a change to every game.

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

`npm run db:down` stops the database and keeps its data. `docker compose down --volumes` deletes the data too.

## Data and credits

Game data comes from [IGDB.com](https://www.igdb.com/). Review totals come from the Steam Web API by Valve. What single critics gave a game comes from [Wikipedia](https://en.wikipedia.org/) and [Wikidata](https://www.wikidata.org/), and awards and some names and links from Wikidata. Its data is free for everyone to use. GoodPlay is not affiliated with or endorsed by any of them. GoodPlay is non-commercial, and IGDB's free terms depend on that. Before it goes public, read the open questions about Steam's permission in the research document.

The typeface is [Mona Sans](https://github.com/github/mona-sans) under the [SIL Open Font License](app/fonts/OFL.txt). The pixel effects and the signs on the planet of words are drawn with [pixelfx](https://github.com/patch-gg/pixelfx) under the [MIT License](app/fx/NOTICE.md).
