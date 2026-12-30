# Upkeep

`npm run upkeep` does everything that is due, in the right order, and nothing else. Start it every hour or once a month, twice at once, or kill it: it goes on where it stopped, and the site shows either the old catalog or the new one.

```sh
npm run upkeep                         # does what is due
npm run upkeep -- status               # whether all is well, and what can wait. Ends with 1 when somebody has to act now
npm run upkeep -- --now=roll-call      # does a step although it isn't due
npm run upkeep -- --accept=full        # does a step and takes what comes out, however it looks
npm run upkeep -- backup               # makes a backup now, and nothing else
npm run upkeep -- restore              # puts the newest backups into a database that has a catalog
```

`/health` tells a monitor `ok` with 200, or `not ok` with 503 when somebody has to act now, and nothing more. What can wait stands only in `status`.

## What is done when

| Step | Every | What it brings | How long it takes |
|---|---|---|---|
| `backup` | day | A copy of what can't be fetched again | 4 seconds |
| `full` | week | All games of IGDB with everything about them, pictures too | 7 minutes |
| `changes` | 6 hours | What IGDB says has changed: 6,000 to 12,000 games a day | 1 minute |
| `roll-call` | day | Games that are gone, and those that changed without a new date | 4 minutes |
| `wikidata` | 3 days | Items with a new version | 2 minutes, and 30 the first time |
| `wikipedia` | week | Critics' scores from new or changed articles. After migration 021 the next run also reads unchanged articles again in batches of 50. Each article keeps its reviews until its replacement is stored | 4 minutes and more, and 45 the first time |
| `rebuild` | after a migration or news from a source, at least daily | Matches, scores, search, catalog, similar games, and places on the planet for new ones | 5 minutes. The first planet takes 1 to 2 more |
| `audit` | after each rebuild | Whether anything is wrong with more games than its limit allows ([the audit](catalog-quality.md#the-audit)) | 16 seconds |
| `store` | day, and at once when 50 are waiting | From which age Steam's shop says a game is, and its short description in German. New games, then answers older than 90 days | A few seconds, and about 40 minutes the first time |
| `steam` | see below | Review totals | 100 games a minute |
| `tidy` | week | Of old values the last of each month, once they are older than 90 days | 1 minute |

The numbers are in [`core/upkeep/schedule.ts`](../core/upkeep/schedule.ts).

**Why a roll call.** IGDB sends no list of the games that are gone. Which game a merged one became stands in its reports of duplicates, about six a month at the end of 2026. The roll call reaches the last game in either catalog. The roll call reads the reports too, and the old address then leads to that game. And not every change gets a new change date: after 17 hours, 10,300 games had one, and 325 had changed without. Reading everything finds them too, but writes 400,000 games again.

**IGDB ratings.** Zero votes mean no rating, even when a value comes with them. If a rating and its count disagree or only one arrives, the last answer for that side stays. The import logs how many games this affected. A page waits for a retry if at least ten games lose their ratings and that is more than half of those that had them, counted separately for critics and players.

## Computer needs

Upkeep backs up the answers daily. It never starts a writer. On a server follow [going-online.md](going-online.md#what-the-games-need-once). At home, when importing the first set, make the [backups](#backups) with the old version before changing the checkout. Then on the new version run [the computer needs migration](../core/db/migrations/026_computer_needs.sql), restore the complete file with separate editions and back up the result.

```sh
npm run db:migrate
npm run computer -- restore "$file"
npm run upkeep -- backup
```

For newly known games, run a writer separately after a catalog rebuild. The first example limits a run to 100 answers. Leave out the limit to fill all the gaps. To take a copy outside upkeep give a new file name.

```sh
npm run computer -- write --account="$folder" --calls=4 --limit=100
npm run computer -- write --account="$folder" --calls=4
npm run computer -- backup "$new_file"
```

The account folder is the one used by Claude Code. With `CLAUDE_CONFIG_DIR` set, leave out `--account`. One to ten calls together, one by default. `--stop-at=80` stops starting work at a weekly reading of 80% or if the reading is missing. `--max-tokens` limits written tokens in this run. Calls already out can finish. At an account limit the command stops. Repeat after the reset. Repeat after an interruption or a malformed answer too.

The writer asks separately about [remakes, remasters and titles at least three years later](research/system-requirements.md#when-editions-need-different-computers). Plain packages still share. For shared answers the family's judged game supplies name, year and maker if eligible, otherwise the best known eligible Windows title does. The answer belongs to the family's judged game's IGDB number. An individual answer belongs to the title's own IGDB number and takes priority, even for barely known. Only missing answers on this scale get a turn. A new scale needs a new version and a reader for old backups. The raw rows stay even when a game leaves the catalog. Restore checks the whole file, adds missing rows only and can run twice. No rebuild needed after restore. A page may see old needs for one minute.

## How often a game's Steam reviews are asked about

As often as they grow by two percent. That is measured from the last two answers, and guessed from the game's age until there are two: about a fifteenth of it. How well the game is known sets the limits.

| Known | Games | Asked again after | A hit from last week | A game from 2009 |
|---|---|---|---|---|
| Popularity 100 and more | 1,900 | 1 hour to 3 days | 11 hours | 3 days |
| 5 to 99 | 10,000 | 6 hours to 14 days | 11 hours | 14 days |
| Less | 172,500 | 1 to 45 days | 1 day | 45 days |

Together that is about 8,800 calls a day, 80 minutes of work and a tenth of what Steam allows. The first round through all 184,000 games takes about two days, and the best known come first. After that no total is older than its limit, as long as upkeep runs.

Once a week the same step asks two more questions about each of the 14,300 games with 200 reviews or more: how many of the last 90 days are positive, and how many from the Steam Deck. That is another 4,100 calls a day, and four hours of calls the first time, in turns with the totals. Only the last answer is kept, in `steam_extras`.

When Steam gives a total, the positive and negative counts must add up to it. Steam can leave out a zero. If the numbers disagree or the total is too large to store, the previous answer stays and the import goes on with the next app. Ten errors in a row end the run.

**The shop** answers for 50 games at once, so all 163,500 are 3,300 calls. Add-ons are left out, because they have no page. The first round goes in turns of 30 minutes, the best known first, and the filter "Age" gets better with each rebuild after that. A refusal, or a game that Germany's shop doesn't show, takes nothing away ([`store.ts`](../core/steam/store.ts)).

Of Valve’s 100,000 calls per day, upkeep can use 97,500. [Importing Steam games](going-online.md#importing-steam-games) can use 100 per UTC hour. A rolling day crosses at most 25 such hours. Both count a call before sending it, including a failed call.

The numbers are in [`core/steam/pace.ts`](../core/steam/pace.ts) and [`core/steam/extras.ts`](../core/steam/extras.ts).

## How old a value can be

| Value | At most |
|---|---|
| What IGDB says about a game, with ratings and pictures | 6 hours, or 1 day when it changed without a new date |
| A deleted or merged game | 1 day |
| Names, links, awards and critics' scores from Wikidata | 3 days |
| Critics' scores from Wikipedia | 7 days |
| Steam reviews | 3, 14 or 45 days, see above |
| Ages and German descriptions from Steam | 90 days |
| Steam reviews of the last 90 days and from the Steam Deck | 7 days |

Add an hour for the timer and the time that the steps take.

## When something is wrong

- **Changes out of order.** If IGDB repeats an id, sends a broken id or goes backwards, the importer asks for that page once more. A second bad answer fails the step. The next try starts at the same id.
- **A source that is down or refuses us** is tried again after 15 minutes, then after 30, and so on up to 12 hours. The other steps go on. From the third failure in a row, `status` and `/health` say so.
- **Numbers that look wrong stop a step before they are stored.** The site keeps what it had, and `status` names the number. These are the limits:
  - a recheck of missing games lacks a game that IGDB knew a moment ago. Each request includes one, even when IGDB asks for smaller batches
  - half the games on a page of IGDB lack something that they had, or a fifth have another name behind the same number
  - more than 1% of all games are gone from IGDB, 2% of Wikidata's items, or 5% of Wikipedia's articles
  - Wikidata sends a fifth fewer critics' scores or awards than we have
  - a rebuild would lose more than 3% of the listed games, or 5% of the matches, scores or names
  - five known games in a row have lost half of their Steam reviews. When it is a single one, its old total stays for about a day
  - a backup has 5% less in it than the last one
- **The audit counts too much of something**, such as famous games that are missing. That stops nothing and can wait: `status` names it until an audit finds less, and still ends with 0. `npm run audit` shows which games it is about.
- **Only when more than 30 of the famous games, or more than 30 of the searches, are wrong does the audit turn `/health` red.** Then a change broke something big.
- **Look at the numbers, and when they are right**, say `--accept=` with the step. Otherwise the step tries again by itself, and goes on once the source is well again.

Every run and step is kept for 400 days with its times, counts and error, in `upkeep_runs` and `upkeep_steps`.

## Let it run by itself

With systemd, as yourself:

```sh
cp ops/goodplay-upkeep.* ~/.config/systemd/user/       # then put the project's folder into the service
systemctl --user daemon-reload
systemctl --user enable --now goodplay-upkeep.timer
loginctl enable-linger                                 # also runs while you are logged out
journalctl --user -u goodplay-upkeep                   # what it did
```

Or in a container beside the database. `.env` needs `IGDB_CLIENT_ID_FILE` and `IGDB_CLIENT_SECRET_FILE`, with whole paths:

```sh
mkdir -p backups
docker compose -f compose.yaml -f compose.upkeep.yaml up -d upkeep
```

Use one of the two. Before you import something by hand, nothing has to be stopped: a step that is already being done is left out until the next run.

## The site, too

It starts with the computer, and again whenever it dies or hangs:

```sh
npm run build
cp ops/goodplay-site.service ~/.config/systemd/user/   # then put the project's folder and the whole path of node into it
systemctl --user daemon-reload
systemctl --user enable --now goodplay-site
loginctl enable-linger                                 # also without you being logged in
journalctl --user -u goodplay-site                     # one line for each request
```

A new version comes on with nobody turned away, and goes again the same way. The last three are kept.

```sh
npm run build
systemctl --user reload goodplay-site

npm run build -- back                                  # and the same reload
```

A build changes nothing about a site that runs. The new server answers before the old one ends, and when the new one doesn't start, the old one goes on. A page that is still open from the old version finds its files.

On a public server [Coolify](going-online.md) does all of this, with the database and a proxy.

### Its pictures

Covers and wide pictures come from the site itself. It fetches each one from IGDB when somebody wants to see it for the first time, and keeps it in `pictures/`.

- **`GOODPLAY_PICTURES_GB` in `.env` is the most that they may take**, 5 without it. What nobody has asked for the longest goes first, and 2 GB of the disk stay free whatever happens. `GOODPLAY_PICTURES` names another folder.
- **The folder can be deleted at any time**, also while the site runs. Everything in it comes again, so it is in no backup.
- **It costs a page no time.** Measured on 23 December 2026 with the 51 covers of the start page: all of them are there after 0.1 s, after 0.3 s when IGDB has to be asked first, and it was 0.35 s when browsers asked IGDB themselves. The site hands out 6,000 a second.
- **One request that fails isn't noticed.** The site asks up to three times within seven seconds. When a cover still doesn't come, the page shows it like a game without one, and asks again by itself after 4, 12 and 40 seconds.
- **While IGDB is away** the pictures in it still come, and the others look like games without a cover. Before the scripts of a page run they are panels without initials: the failed answer is a small picture itself, because a browser draws a torn one for an answer without any. Nobody keeps that answer.
- **What the planet fetches never takes a cover from a visitor.** Its failures are counted apart, and 800 of the 1,000 saved requests are only for visitors.
- **The log says every ten minutes how many didn't come**, if any: `Pictures: 4 of 90 new ones for visitors didn't come from IGDB, and 7 only when it was asked again.` It never says which ones.
- **A file's own two times say everything about it:** it was read last when somebody asked for it, and written last when IGDB still had it. After 25 days IGDB is asked again.

### Its planets

Rebuilds give every game with a fingerprint and a cover a place on the planet behind "All games", and the site packs their covers into sheets by itself. Nobody has to start anything.

- **A game keeps its place.** A new one gets a free cell beside those that it is most like, and there are always about a fifth more cells than games: a large cover gives three away when they are needed. When these run out, the planet grows by four rings and everybody moves along, half of them by one cover and nearly all by less than three. Measured on 23 December 2026: a planet of 17,000 games took in 2,500 more without moving anybody, and then grew once for the next 850.
- **Its places are in the daily backup**, because a new planet would be another one. Whoever wants that empties the three tables `planet`, `planet_regions` and `planet_places`, and the next rebuild makes it.
- **The site looks every five minutes** whether games or covers have changed, and makes only the sheets that show them. For the first planet it needs 20,400 covers that nobody has asked for, 14 a second, so that visitors still get theirs. That takes about 25 minutes, and the part that people see first is done first.
- **Until then nothing is missing.** Without a planet "All games" is the list, and a cover that hasn't come is a plain color. New sheets are shown every 45 seconds.
- **Behind each sheet lies a file with its covers one by one** (`one-….bin`), because what somebody looks for comes from all over the planet. They are cut out of the sheets, so nobody asks IGDB for them. The first time takes a minute, and until then what was found shows its small covers. They take as much room again as the sheets.
- **The folder `planet/`, or `GOODPLAY_PLANET`, can be deleted at any time.** It comes again from `pictures/`. Sheets that nothing shows any more stay for a day.

**The planet of words on the start page takes its covers from there.** Which games stand on which word is worked out when the site starts for the first time, and again within five minutes after fingerprints, places or words have changed. That takes 10 to 20 seconds in a thread of its own, and 32 MB in `planet/words/`, for this order and for the last two before it. Until it is there the first time, the start page is its list, and afterwards the old one stays until the new one is ready. A tab that is open meanwhile takes the new one when it next asks for a word, and stays where it is. Without the planet of all games there is none of words either.

## Backups

Every day each part goes into a file of its own in `backups/<database>/`: the computer needs, the fingerprints with their lists and queue, what a person decided about matches, and the [accounts](accounts.md#backups). Each file is read back, counted and compared with the last readable one. Check the log for damaged files. When none can be read the new verified file starts the history again. One is kept for each of the last 7 days, 5 weeks and 12 months. After the last account goes, a verified empty file records that fact.

**Daily account files expire after 28 days**, leaving two days for cleanup. This includes doubtful files. On a failed write, cleanup checks the database and keeps only people still there in expired copies. It strips all Steam imports from those copies, even for an account that still exists. It verifies the filtered file before replacing the old one. After writing all parts, upkeep automatically reserves twice the compressed size of the largest successful nonempty account snapshot since the reserve was last used. It frees this file (`.account-space`) if it needs room to split a snapshot. A failed reservation logs a warning, gives back any partial extension and is retried on the next nonempty account backup. One backup location works by itself. Automatic restore skips expired files. Check failed runs at once, reconnect missing disks and free space before the deadline. Keep the database and both places accessible to upkeep.

**Before a new version migrates**, the old one makes a backup. When that has less in it than the last one, it is kept as `….doubtful.jsonl.gz` for 30 days (28 for accounts), older files stay until expiry, and `status` and `/health` say so until you accept it. When nobody made one, the new version copies the tables that can't come again into a schema `before_…`, and removes it after a week. It makes no backup itself, because it may not know the old tables.

- **`GOODPLAY_BACKUPS` in `.env` names another folder**, and `GOODPLAY_BACKUPS_COPY` a second one, which gets a backup of its own. Put one of them on another disk than the database, or all of it is lost with that disk. The second folder has to exist: when its disk is missing, the step fails and `status` says so. `status` also says on how many disks the backups are.
- **Something new that can't be fetched again** joins with an entry in `PARTS` in [`core/backup/parts.ts`](../core/backup/parts.ts). A test fails until every table has its place there.

## Everything is lost

Restore checks both places for the newest readable file of each part. Pass a folder to use only that one. Check the log for files passed over. Missing games, unreadable history with no usable copy or no backups at all give a failing exit code. Earlier parts may already be back.

```sh
npm run db:up
npm run import              # import before upkeep, so an empty database cannot supersede backups
npm run upkeep -- restore
npm run upkeep
```

Tried from an empty database on 23 December 2026, with everything but Steam back after **42 minutes**: IGDB 7, Wikidata 32, the rebuild 3, and the fingerprints 8 seconds. All 356,078 games were listed again, and all 7,662 answers of the writers were the same as before. That was before Wikipedia, which adds about 45 minutes. Steam's reviews take two days more, and the best known games have theirs within the first hours.

Older ratings and writer refusals are lost. Restart the site after replacing the database. Browser lists and unsent changes stay with the old catalog. A saved account list comes back by IGDB number.

## Fingerprints for new games

```sh
npm run fingerprint -- missing               # the best known games that lack one and that no writer will get
npm run fingerprint -- missing --line-up     # puts them into the queue of the writers
```

Nothing is written by itself. The list looks as far down as the queue goes, and `--games=30000` looks further.

### Pictures for shared links

A shared link can show covers together in our own composition for a page. Individual covers and sheets stay on this site. IGDB still has its visible link on every page.

- `GOODPLAY_SHARE` names a folder outside the public files, by default `shared/`. The container uses `/kept/shared`. It needs no backup. Deleting it costs one drawing for each picture asked for again.
- At 150 kB each, 340,000 games would take 51 GB before lists or old versions. Only the pictures people ask for are drawn. At 1 GB the oldest by last use go first until 900 MB remain. The writer also leaves 2 GB free. Once a day on writing, and at the first write after a restart, it clears files older than a day.
- A page does one short hash, using the game's name, cover and veil from its existing query. There is no extra query. A new cover changes that address at once. A list also uses the current map and word order revisions already in memory. The UTC date changes all addresses once a day so rankings and neighbours follow too. Change `DESIGN` in `app/share/address.server.ts` with the drawing. A complete picture can be cached for a day.
- The server checks the address against the site's words, groups and years, or looks up the game and checks its version before drawing. Only canonical addresses make files. The unfiltered picture stands for other filters. For you always uses the same public games. A spoiler word gets sleeping eyes without reading any covers.
- A miss takes one of four places, including the picture being made. Everybody asking for that picture shares the place. At most 64 reads run together. One low-priority process draws at a time, with its own single thread for image operations. It exits after 30 seconds idle. Four seconds include waiting. If the line is full, a limit is reached or a picture fails, the answer is the start picture or a finished drawing with fewer covers, for ten seconds and never on disk.
- Each minute at most six misses from one network and 24 altogether get a turn. The server uses the same proxy check and network grouping as pages. Counters use a fresh random key each minute and live only in memory. Neither the network nor the picture address goes into the request log. The pictures run no visitor counter.
- The planet supplies the small covers. The bigger ones come through the same picture client with the priority of background work. Mona Sans and its OFL are in `app/fonts/`. Only the worker loads harfbuzzjs (MIT), including its WebAssembly file.

### Videos

After each successful IGDB changes step, check up to 20,000 links in groups of 50. Refresh after ten days, with existing checks before new ones and popular games first within each group. Delete expired metadata at 27 days even without a key. The reader also cuts off at 27 days. Missing or restricted entries lose their titles and disappear on the next successful check. If checks fail, look for the video warning and retry with `npm run videos`. Searches reserve their turn before calling YouTube, at most 100 per Pacific day across runs on this database. An unsuccessful game and language pair waits 90 days. The global list of hidden video IDs travels in the decisions backup. No audiovisual files or YouTube thumbnails are copied.
