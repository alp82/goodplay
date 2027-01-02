# Going online

GoodPlay runs on a server with [Coolify](https://coolify.io/docs), as three things: **Postgres**, **upkeep**, which keeps the catalog fresh, and **the site**. After the steps below every push to `main` goes online by itself once GitHub's check is green. [What only you can decide](#what-only-you-can-decide) stands at the end, and is best read first.

Words in **bold** are Coolify's own, in versions 4.5 and 4.7. `you@server` is how you reach the server with ssh, as somebody who may use Docker there. Another domain than `goodplay.gg` works the same way: it stands only in the settings.

## The server

**2 cores, 8 GB of memory and 60 GB of disk**. It can be another than Coolify's own. Postgres takes up to 1.5 GB, the site 0.6 GB and twice that for the minute of a change, upkeep 0.9 GB, building a version 0.4 GB, and Coolify about 1 GB when it is there too. With 20,800 fingerprints the site alone takes 1 GB. Two cores make 40 to 100 pages a second, which is **400 to 1,000 people at once** who open a page every ten seconds.

Coolify itself has to be open at an address with `https://`, because you paste passwords into it.

## The steps

### 1. The domain

At your domain's DNS, add an `A` record for `goodplay.gg` with the server's IPv4 address. At Cloudflare set it to **DNS only**. Add no `AAAA` record: on most Coolify servers all visitors with IPv6 would look like one, and share one limit.

*Check:* `ping goodplay.gg` shows that address.

### 2. The database

In your project: **New resource**, then **PostgreSQL**, version 18. All three parts have to be on the same server and destination. Under **General**:

| Field | Value |
|---|---|
| **Initial database** | `goodplay` |
| **Custom Docker options** | `--shm-size 256m --cap-drop ALL --cap-add CHOWN --cap-add DAC_OVERRIDE --cap-add FOWNER --cap-add SETGID --cap-add SETUID --security-opt no-new-privileges` |

**Save**. Under **Resource Limits** set **Memory limit** to `1536m`. Then **Start**.

*Check:* it says **Running (healthy)**.

### 3. The catalog

At home, in this project:

```sh
npm run online -- you@server goodplay.gg
```

It copies your catalog there with the fingerprints, and writes `online/upkeep.env` and `online/site.env`. **The accounts on this computer come along, with their lists**; `--no-accounts` at the end of the line leaves them at home.

The files take their keys from this computer, except for the [Steam import key](#importing-steam-games), which stays empty for the first deployment. Whatever is empty stays off, and can come later.

*Check:* it says "The catalog is there."

### 4. Upkeep

In the same place: **New resource**, then **Git Repository (with GitHub App)**. Choose this repository, **Branch** `live-upkeep`, **Build pack** `Dockerfile`. **Continue**, and then:

| Where | What |
|---|---|
| **General**, **Custom Docker options** | `--read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges` |
| **Domains** | Remove the one that Coolify made up |
| **Environment Variables**, **Developer view** | Paste all of `online/upkeep.env`, with the lines that begin with `#`. They keep the secrets out of the image. **Save** |
| **Persistent Storage**, **Add volume mount** | **Name** `kept`, **Destination Path** `/kept` |
| **Resource Limits**, **Memory limit** | `2g` |

Then **Deploy**. Up to 4.7.10 Coolify says "in progress" for ten minutes each time, and that is no error: it waits as long as a slow start may take, also after a quick one. Meanwhile the old version and the new one share the visitors. Later ones go on as soon as the new version is well, so update Coolify when you can. Everything else stays as it is, also the healthcheck: the image has its own. When the branch isn't there yet, push to `main` once and wait for GitHub's check. If its job `live` fails, it says what to type.

*Check:* it says **Running (healthy)**, and **Runtime Logs** has no error. **Then stop upkeep at home**, because both share one limit at IGDB: `systemctl --user disable --now goodplay-upkeep.timer`.

### 5. The site

The same as step 4, with these differences:

| Where | What |
|---|---|
| **Branch** | `live-site` |
| **Domains**, **Add domain** | `https://goodplay.gg`, in the place of the one that Coolify made up |
| **Environment Variables**, **Developer view** | All of `online/site.env` |
| **Resource Limits**, **Memory limit** | `1536m` |

*Check:* `https://goodplay.gg` opens with a lock beside it and a start page full of covers. Then delete `online/` at home.

*Check:* push something small to `main`. After GitHub's check, both **Deployment Logs** show that commit. If they don't, GitHub hasn't told Coolify. Then press **Deploy** at upkeep and after it at the site, now and after each push.

### 6. Ways to sign in

All of it can wait: until then people sign in with Steam.

- **Google:** add `https://goodplay.gg/sign-in/callback/google` to [your client](https://console.cloud.google.com/auth/clients), under "Authorized redirect URIs". Then press "Publish app" under [Audience](https://console.cloud.google.com/auth/audience): while it says "Testing", only the people on its test list can sign in.
- **Discord:** add `https://goodplay.gg/sign-in/callback/discord` to [your application](https://discord.com/developers/applications), under "OAuth2", "Redirects".
- **Mail:** at your mail service, add the domain, and at your DNS the records for SPF and DKIM that it names. Without them the mails end up as spam.

A value that you add later goes into the site's **Environment Variables**, followed by **Redeploy**.

*Check:* sign in with each one, on a phone too.

### Importing Steam games

Imports are optional and independent of Steam sign-in. Leave both settings empty for the first deployment. The site starts with the “Connect Steam” buttons hidden. A local site can use `http://localhost` with its port.

- In `GOODPLAY_HOSTED_BY` name the hosting company and every country where it stores data. Leave `GOODPLAY_BACKUPS_AT` empty while no other company keeps backups. When one does, name that company and every storage country there too. Check the published privacy page. The [Steam Web API terms](https://steamcommunity.com/dev/apiterms) cover these copies too. Keep them private to the player. A fresh press updates the dated hours. Leave Steam’s linked credit beside them.
- A removal or disconnect clears the live import. Another browser follows when the site is opened there again. Signing out clears the browser’s copy. Keep backups private and expire them within 30 days. If use of the API ends, delete all copies, including those in backups, clear the browser entries and remove Steam branding. Hiding the button alone leaves saved imports.
- Keep query strings out of proxy and access logs, especially for `/steam-games`. Valve places the Steam number in its [OpenID return](https://partner.steamgames.com/doc/features/auth). Disable request tracing for outbound Steam calls, including headers and URLs.
- Run **one worker for Steam imports**. With the same `GOODPLAY_SECRET` and catalog, a different process can start a trip. Without that secret all three requests need the same process. Send all returns and final POSTs to the one worker. It holds the single-use checks and the Steam number for the handoff. A restart loses the replay checks and cancels outstanding handoffs.
- Each network gets six starts in five minutes and at most eight library calls per UTC hour, including failed calls and calls after changing networks. These counts use a process-local digest and reset on restart. More workers would multiply the limits and allow replays. Sign-in’s shared counters write to the account database, so imports don’t use them.
- All site versions sharing the [Valve allowance](https://steamcommunity.com/dev/apiterms) need the same persistent `GOODPLAY_STEAM_CALLS` folder with atomic append. The container uses `/kept/steam-calls`. Local runs default to `.steam-calls`. This folder holds only anonymous counts. Keep the folder across deployments. The first call of each active hour removes all counts at least 48 hours old.
- Allow POST bodies up to 2,500,000 bytes for `/account/list` at the proxy. The site gives that space only to library uploads. The ordinary list limit stays at 200,000 bytes and the shared limit for unfinished requests stays at 64 MB.

#### First release

1. Deploy [upkeep](upkeep.md) first with the 97,500-call limit. Let it finish the backup and migration `025_steam_games.sql`. A database at 024 can go straight there without 023. Check the site can still join accounts, disconnect and use connected apps.
2. Deploy the site with the key empty. While versions overlap there are no imported libraries yet. The new site takes no new Steam games, even from a page that still offers the button. Everything else goes on: opinions, signing in and out, and reading and removing the games that an account has.
3. Wait until **all old site and upkeep processes have stopped** and **a full day has passed since the last upkeep run under the former limit**. Keep all other uses of the same allowance within these two budgets. Review Valve’s terms before launch. The day also covers pages: a tab from before the release that signs in later drops the Steam games a guest imported in a newer tab.

After the wait, give the site the [Steam Web API key](https://steamcommunity.com/dev/apikey) in one of two ways. Keep it out of the image, command line and logs.

- In Coolify, open the site's **Environment Variables**, set `STEAM_WEB_API_KEY` for runtime only, **Save**, then **Deploy**. The existing `/kept` volume is enough.
- With a mounted secret file, make it readable by the site, set `STEAM_WEB_API_KEY_FILE` to its path and deploy. Leave `STEAM_WEB_API_KEY` empty.

Check that the button appears and the anonymous hourly counter survives a restart. Only the player should start a real import.

**Going back.** Before enabling imports, the previous release can run on the expanded schema. Leave 025 in place. If old upkeep runs again, restart the one-day wait. Once any games are kept, disable new imports by clearing the key and deploying the compatible site. Accounts keep their games and can remove them. A guest keeps their games until sign-in. If imports are off then, the opinions join and the browser discards the guest import. Keep the compatible account writers and backup code running. The old site ignores Steam on sync, loses the other library on account join and leaves it behind on disconnect. Old account backups omit it. Clearing the key does not make that rollback safe. Check the missing count on restore. It includes unmatched imported games.

### 7. Backups

Do this before strangers have accounts. Under **Integrations**, **Storage** add private storage with another company. Name the company and every country where it keeps backups in the site's `GOODPLAY_BACKUPS_AT`, just as for `GOODPLAY_HOSTED_BY`. Then at the database, **Backups**, **+ Add**, set **Frequency** to `daily`. Open it, **Enable S3**, choose the storage, and set **Days to keep** to `21` in both places. No longer, because `/privacy` promises that a deleted account is gone from everywhere after 30 days.

*Check:* **Back up now**, and then the file is in the storage.

### 8. The rest

The container checks its own server at `/live`, outside the line for pages. A full line leaves it in rotation. After two missed answers it checks every half second until the server answers again. Use `/health` for the monitor.

- **Let somebody watch.** `https://goodplay.gg/health` says `ok` with 200, or 503 when the site, the database, upkeep or the backups need you now. What can wait never calls you ([more](upkeep.md#when-something-is-wrong)).
- **The planet behind "All games"** is there after the first rebuild, in plain colors. The site fetches 20,400 covers for it by itself, for about half an hour. *Check:* `https://goodplay.gg/games` shows covers wherever you fly.
- **Restart the server once.** *Check:* a few minutes later the site is back without you.
- **Tell search engines:** give `https://goodplay.gg/sitemap.xml` as the index of the sitemaps for games and discovery pages to [Google](https://search.google.com/search-console) and [Bing](https://www.bing.com/webmasters).

## Afterwards

| | |
|---|---|
| A new version | Push to `main`. GitHub's check moves `live-upkeep` and then `live-site` to it, and Coolify takes it from there |
| Back to the one before | **Rollback** at the site, and at upkeep. The database stays as it is, so a migration has to work with the version before it |
| What is wrong? | `npm run upkeep -- status` in upkeep's **Terminal** says it, and what to do. Then **Runtime Logs** at both. A version that didn't start says why under **Deployment Logs** |
| More fingerprints at home | `npm run online -- you@server goodplay.gg --fingerprints` adds them. Accounts and all else stay |
| What the games need of a computer | No new version brings it. [Once](#what-the-games-need-once), from a backup |
| Mended versions of Node | Once a month **Redeploy (without cache)** both, and **Restart** the database |

**What a new version does:** upkeep's new container waits until the old one has ended its step and made a backup. Then it migrates, and the site's new container gets visitors once that is done, it has read all fingerprints and it has put the games of every word in order. For those it waits two minutes at most, and after a restart of the server not at all. Those two minutes begin only after the site has confirmed its migrations. After 30 seconds without the database the server starts anyway, but only the last container that had visitors can take traffic before the database returns. The old containers go only after that. When the migration fails or a new version doesn't start, both old ones stay.

The site and upkeep aren't one Compose file, because Coolify stops all of one first. They follow two branches, because it deploys the applications of one in any order.

### What the games need, once

The hints about somebody's computer come from the table `computer_needs`. A new version makes it, but empty, and nothing can fetch what belongs into it. **Until these steps are done** a computer can be chosen, and Top games then stands in its usual order. No page says how a game should run.

First wait until upkeep and the site both run the version that asks for a computer. `<file>` is the newest backup of the needs. Where they were written, `npm run computer -- backup <file>` makes one.

1. **Take it there.** At home, in the project. It goes into upkeep's own `/tmp`, because that is who may write to the table:

   ```sh
   ssh you@server 'docker exec -i "$(docker inspect --format "{{.Id}} {{.Config.Env}}" $(docker ps --quiet --filter health=healthy) | grep GOODPLAY_PART=upkeep | head -n 1 | cut -c 1-12)" sh -c "cat > /tmp/needs.gz"' < <file>
   ```

2. **Put it in.** In upkeep's **Terminal**. It takes a second, and with a damaged file nothing is changed:

   ```sh
   npm run computer -- restore /tmp/needs.gz
   ```

   *Check:* it ends with `{"added":10055,"alreadyThere":0,"missing":0}`. **Type it once more**, and it ends with `{"added":0,"alreadyThere":10055,"missing":0}`: all 10,055 rows are in the table. A minute later Top games puts first what should run on the chosen computer, and says so below the covers. Nothing has to be rebuilt or started again.

3. **Let upkeep back it up**, in the same place. When it says that it is busy, try again later. It does so every day by itself, too:

   ```sh
   npm run upkeep -- backup
   ```

   ```sh
   rm /tmp/needs.gz
   ```

**To step back**, empty the table. Every page is again as it was before step 1, a minute later and without a new version. In the database's **Terminal**:

```sh
psql -U goodplay_owner -d goodplay -c "truncate computer_needs"
```

Then in upkeep's **Terminal**. With its own copies still there, upkeep would take the empty table for a loss and `/health` would call you. Your file at home stays:

```sh
rm -f /kept/backups/goodplay/computer-*
```

A **Rollback** to the version before needs none of this: it doesn't know the table, and the rows can stay. Whoever puts [another catalog](#rarely) in the place of this one does steps 1 to 3 again, unless that one has the rows.

### Rarely

**Another catalog in the place of the one that is there**, such as a backup. Download the file from the storage, and at home:

```sh
npm run online -- you@server goodplay.gg --from=<file> --replace
```

Without `--from` it takes the catalog of this computer. What was there stays for a week, however often you do this, and `--back` in the place of the last two puts it back. Coolify's own **Import backup** runs a file with all rights, so don't use it.

After a restore, before letting visitors in, empty the four app tables. This keeps withdrawn access from coming back. `npm run online` does it on the incoming database, including with `--back`. For a manual restore with migration 024, run this as the owner on the restored copy before switching over. Apps will need to connect again.

```sql
truncate public.account_batches, public.account_grants, public.account_requests, public.account_clients;
```

**Accounts made online go, too**, unless you [take them along](accounts.md#keep-the-accounts-when-another-catalog-comes).

**The disk is full, and the database doesn't start.** Make room, for example by deleting old images. Nothing in it is lost.

**The server is lost.** Steps 1 and 2 on a new one, step 3 with `--from=<file>`, and then on from step 4.

**A password got out.** From the first step to the end of the second the site shows errors, so have Coolify open:

1. `npm run online -- you@server goodplay.gg --new-passwords`
2. At the site, **Environment Variables**, **Developer view**: replace only the line `DATABASE_URL` with the one in `online/site.env`. The rest of that file can be empty, and what isn't there is deleted. **Save**, **Redeploy**.
3. The same at upkeep, with the one in `online/upkeep.env`. Then delete `online/`.

**Cloudflare's proxy**, against thousands of computers at once. It helps only against those who don't know the server's own address, and that stood in the DNS until then.

1. At the site, set `GOODPLAY_CLOUDFLARE_KEY` to what `openssl rand -hex 32` says. **Redeploy**.
2. At Cloudflare, **Rules**, a rule of the kind "Request Header Transform" for all requests: **Set static**, the header `X-GoodPlay-Key`, and that same value. Without it all visitors share the limits of Cloudflare's own computers.
3. Set the DNS record to **Proxied**, and under **SSL/TLS** choose **Full (strict)**. `/privacy` has to name Cloudflare from then on.

*Check:* sign in, and look for something. Both still work.

## What it withstands

Tried on 23 December 2026 with the real catalog, on a busy computer, behind a proxy set up as Coolify does it. It wasn't Coolify itself.

| What happens | Visitors |
|---|---|
| A new version with a migration, under load | 2,152 pages in 31 seconds, all fine, the slowest after 0.35 s |
| A migration that fails, and then a site that doesn't start | 1,303 pages, all fine. The old versions go on |
| Back to the version before, while the database stays | 1,507 pages, all fine |
| Everything restarts at once | The site is back after three seconds |
| A backup is put in the place of a database that both parts use | 80 seconds of copying, during which the site goes on. Up to a dozen seconds of errors when the older copy lacks a migration |
| The process of the site is killed | Errors for a second or two, and then it is back |
| Somebody claims another address with each try to sign in, also from Cloudflare's network | It counts for nothing. Try 21 is stopped |

And with two cores, on the site itself:

| Somebody | What happens | Others meanwhile |
|---|---|---|
| asks for 1,000 different searches at once | 60 get one, 940 a short page with "Try again" within three seconds | a page in 0.03 to 0.05 s |
| sends 50 long lists at once to `/taste/games` for as long as they like | ten wait, the others are told to come again | 0.03 to 0.1 s |
| asks for 50 mixes at once on `/feel?…` for as long as they like | the same | 0.2 to 0.7 s |
| has 200 connections from one network that ask for one page after the other | 24 wait, and two are served at a time | 0.02 to 0.8 s |
| asks for 300 pictures at once that we don't have yet, for as long as they like | 1,000 are fetched, and 20 a second after that | 0.01 to 0.06 s |
| asks for 300 pictures at once that nobody has | 840 times a second "not found", and IGDB hears nothing of it | 0.03 to 0.24 s |
| isn't there, and it is IGDB | after 7 seconds at most its pictures are missing, and those that we have go on | 0.01 to 0.08 s |

The limits are in [`app/crowd.server.ts`](../app/crowd.server.ts), [`app/calculating/ask.server.ts`](../app/calculating/ask.server.ts) and [`app/serve.ts`](../app/serve.ts).

**What Coolify's proxy doesn't do:**

- **It takes any number of connections**, and holds a slow one for a minute. Thousands at once can fill it up, for all sites on that server. [Cloudflare's proxy](#rarely) helps against that.
- **It has no page for when the site is away.** When no version runs, visitors see Coolify's own, and a bare error while a site that died starts again.
- **It shares its network.** Everything that Coolify runs on that server can reach the database, though not without a password. So put nothing beside it that you don't trust.

## How it is locked up

- **Postgres has no port to the outside.** The two logins get their passwords through ssh, and never as an argument that others on the server could read.
- **Each part may do only its own work in the database.** The site reads all tables, and writes only to those of the accounts. Upkeep owns the database, and a copy is put in with no more rights than that. The superuser makes the logins and the database ([`server.sql`](../ops/coolify/server.sql)). Coolify has its password, for its backups and for asking whether the database is well, and neither the site nor upkeep has.
- **The site and upkeep never run as root**, can't change themselves or gain a right, and each has a limit for its memory. Postgres starts as root and gives that up at once.
- **Each part has only its own secrets**, and none is in an image.
- **Logs have no names of games that somebody typed, and no addresses of people.**
- **Pages run only their own scripts and show only our own pictures**, by the policy in [`app/policy.ts`](../app/policy.ts). At `https://goodplay.gg` one more runs, which counts visits. [`app/visits.tsx`](../app/visits.tsx) allows it by its full address, and decides what it sends: pages with their whole address, the events in [`app/insight.ts`](../app/insight.ts) and the number of the account, and never a private list link, a sign-in link, a mail address, an opinion about a game, or anything that stays in the browser. That holds for the script as it was in December 2026. After an update of Rybbit look at what a page sends.
- **Errors can go to our own GlitchTip**, from the site, upkeep and the browser. `ERRORS_LIVE` in [`core/errors-live.ts`](../core/errors-live.ts) turns that on, and then `/privacy` says so. Only a container that knows its `SOURCE_COMMIT` and pages at `https://goodplay.gg` send. [`core/errors-config.ts`](../core/errors-config.ts) takes out what opens a private list or an account, keys, and mail addresses. Of a pressed button only its place is sent, because its words can say what somebody thinks of a game.
- **The server fetches only pictures that the catalog names**, and only from IGDB ([more](upkeep.md#its-pictures)).
- **The pictures for shared links** use `GOODPLAY_SHARE=/kept/shared` on the existing volume. Allow another 1 GB. No new mount or backup is needed. See [limits and expiry](upkeep.md#pictures-for-shared-links).

## What only you can decide

Nothing here is legal advice. Let somebody who knows the law where you live read `/privacy` before the first visitor does.

- [ ] **The domain.** Browsers will ask for https at all names below it, too, for a year.
- [ ] **The server.** One in the EU makes the privacy page shorter. Make a contract with the company about personal data ("data processing agreement"). Most offer one to click.
- [ ] **The mail service**, or none: then people sign in with Steam, Google and Discord. With one, the same contract.
- [ ] **The company that keeps the backups.** The same contract. It gets the mail addresses and lists of everybody, so the place has to be private.
- [ ] **Google and Discord**, or without. Google wants to see the domain and the address of the privacy page before strangers may use it.
- [ ] **Your name and address in public.** Many countries ask for it, Germany in § 5 DDG, and it has to be an address where post reaches you. The lines in `online/site.env` fill `/privacy`, and every page leads to it as "Contact and privacy". Until all of them are there, neither the page nor the link exists. Only `GOODPLAY_MAILED_BY` can stay empty while `SMTP_URL` is, and the page then says nothing about mails.
- [ ] **What the page says.** It is written from what the code stores ([accounts.md](accounts.md#what-is-stored)). Whatever you turn on beyond that, it has to say.
- [ ] **Counting visits.** `/privacy` says what is sent. What Rybbit's server keeps is set there, for this site: leave storing network addresses off, and the salt for user IDs too, as both are by default. Without the salt the same person is known again on other days, so returning visitors can be counted (decided on 2 January 2027). Also decide how long visits are kept, and whether counting needs a consent where you live.
- [ ] **IGDB's terms.** Free only while the site is non-commercial: no ads, no paid accounts, no links that pay. When in doubt, write to partner@igdb.com.
- [ ] **Steam's terms.** Ask Valve before the first visitor comes, whether the share of positive reviews may count in a combined score on a public page. This is [still open](research/game-data-sources.md#steam).
- [ ] **Games for adults.** Their pages and covers are in the catalog, and lists show them only when somebody asks. Some countries want more than that.
- [ ] **Who hears when it breaks**, and who can get onto the server when you can't.

### Optional videos

Enable YouTube Data API v3 in Google Cloud, create an API key under APIs & Services → Credentials, restrict it to YouTube Data API v3 and save. Set `YOUTUBE_API_KEY` as a runtime secret in both upkeep and site, outside the build. A local file may be named with `YOUTUBE_API_KEY_FILE`. Only upkeep and the video command use the value. The site checks whether it is configured. Without it there is no video section.

After the usual backup and migration 028, use one full IGDB round for existing games. Run `npm run import -- --restart` in the upkeep environment when the regular importer is idle, then `npm run videos`. The usual weekly full import also reads videos. Check a popular game with eligible clips in both languages. The filmstrip comes after the score. Expect only local pictures and no YouTube frame until Play. Keep the site origin in the cross-origin referrer and allow only https://www.youtube-nocookie.com in frame-src. Removing the site setting and restarting hides the strip immediately.
