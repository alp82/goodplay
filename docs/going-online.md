# Going online

Everything for one ordinary Linux server is in [`ops/online/`](../ops/online/): the site, Postgres, upkeep, and a proxy that gets its certificate by itself. One command puts it there and every later version too. [What only you can decide](#what-only-you-can-decide) stands at the end, and is best read first.

## The server

**2 cores, 4 GB of memory and 40 GB of disk are the least.** Measured on 23 December 2026 with a copy of the real catalog on two cores: Postgres took up to 1.5 GB, the site 0.6 GB, a rebuild beside them 0.9 GB, building a new version 0.4 GB, and the proxy next to nothing. The catalog takes 2 to 4 GB of disk, each version 0.4 GB, and the covers and other pictures up to 5 GB (`GOODPLAY_PICTURES_GB` in the settings). More fingerprints need more: with 20,800 of them the site alone takes 1 GB, so take 8 GB of memory then.

Two cores made about 100 pages a second here while the computer had room for them, and 40 while others kept it busy, as on a server that is shared with strangers. If everybody opens a page every ten seconds, that is **400 to 1,000 people at once**. [Below](#what-it-withstands) stands what happens beyond that.

It needs Docker 27 or newer ([how to get it](https://docs.docker.com/engine/install/)), git, and open ports 80 and 443. Let the system install its security updates by itself.

## The steps

1. **Lead the name to the server.** Make an A record for your domain with the server's IPv4 address, and an AAAA record with its IPv6 address if it has one. *Check:* `ping your.domain` shows that address.
2. **Get the project**, as a user who may use Docker:
   ```sh
   git clone <address of the repository> goodplay && cd goodplay
   ops/online/online.sh up
   ```
   *Check:* it asks you to fill in `online/settings`. Everything that belongs to this server alone is in `online/`, and git ignores it.
3. **Fill in `online/settings`.** Only `GOODPLAY_HOST` has to be there. The five lines about the owner bring the page `/privacy`, and all five have to be there for it.
4. **Go online:** `ops/online/online.sh up`. It takes a few minutes the first time. *Check:* the last line says "is online", and the address opens in a browser with a lock beside it and an empty catalog.
5. **Bring your catalog along.** At home, then on the server:
   ```sh
   docker compose exec -T db pg_dump -U goodplay -Fc goodplay > goodplay.dump    # 200 MB, a minute or two
   scp goodplay.dump your.domain:
   ```
   ```sh
   ops/online/online.sh load ~/goodplay.dump && rm ~/goodplay.dump
   ```
   *Check:* the start page is full of covers, and a search finds a game. Without a catalog at home, step 6 fills it from the sources in about two hours.
6. **Give it its secrets.** Each is a file with one value, and its name says which. Leave out what you don't have.

   | File in `online/secrets/` | From |
   |---|---|
   | `upkeep/igdb_client_id`, `upkeep/igdb_client_secret` | [Twitch](https://dev.twitch.tv/console/apps). A pair of its own: two programs with one pair share its limit |
   | `site/smtp_url` | The mail service, `smtps://`, then name and password with a `:` between them, an `@`, and its server with `:465`. Also fill in `MAIL_FROM` in the settings |
   | `site/google_client_id`, `site/google_client_secret` | [Google](https://console.cloud.google.com/auth/clients) |
   | `site/discord_client_id`, `site/discord_client_secret` | [Discord](https://discord.com/developers/applications) |

   Then `ops/online/online.sh up` once more. *Check:* `ops/online/online.sh status` names every way to sign in and the address to register for it. Sign in with each one.
7. **Stop upkeep at home**, or let it go on for a second catalog. Both are fine, but Steam and Wikipedia count what comes from one address, and IGDB what comes with one pair of keys.
8. **Copy the backups away every day.** They are made every day into `online/backups/`, on the same disk as the database, and that disk can break. From another computer, daily:
   ```sh
   rsync -a your.domain:goodplay/online/backups/ goodplay-backups/
   find goodplay-backups -name 'accounts-*' -mtime +30 -delete      # so that who has left is gone here, too
   ```
   *Check:* `ops/online/online.sh backup`, and then the file is there.
9. **Let somebody watch.** Any service that asks for an address every few minutes will do: `https://your.domain/health` says `ok` with 200, or 503 when the site, the catalog, upkeep or the backups need you.
10. **Restart the server once.** *Check:* a minute later the site is back without you.
11. **Tell search engines**, if you want them: give `https://your.domain/sitemap.xml` to [Google](https://search.google.com/search-console) and [Bing](https://www.bing.com/webmasters).

## Afterwards

| | |
|---|---|
| A new version | `git pull && ops/online/online.sh up`. Once a month also without a new one, for the mended versions of Node, Postgres and the proxy |
| Back to the one before | `ops/online/online.sh back`. The database stays as it is, so a migration has to work with the version before it |
| What is wrong? | `ops/online/online.sh status`, then `ops/online/online.sh logs site`, or `upkeep`, `db`, `proxy` |
| Lost data | On a new server steps 1 to 6, and `ops/online/online.sh restore <folder with the backups>` |

`up` changes nothing until the new version is built and a backup is made. Then it migrates, while the old version goes on. When the migration fails or the new version doesn't start, the old one stays or comes back. Nobody is turned away meanwhile: the proxy lets visitors wait for the seconds in between. Only a new version of Postgres or of the proxy itself is a gap of a few seconds.

## What it withstands

Tried on 23 December 2026 with two cores and the real catalog, on a computer that was busy with other things.

| Somebody | What happens | Others meanwhile |
|---|---|---|
| asks for 1,000 different searches at once | 60 get one, 940 a short page with "Try again" within three seconds | a page in 0.03 to 0.05 s |
| sends 50 long lists at once to `/taste/games` for as long as they like | ten wait, the others are told to come again | 0.03 to 0.1 s |
| asks for 50 mixes at once on `/feel?…` for as long as they like | the same | 0.2 to 0.7 s |
| has 200 connections from one network that ask for one page after the other | 24 wait, and two are served at a time | 0.02 to 0.8 s |
| asks for 300 pictures at once that we don't have yet, for as long as they like | 1,000 are fetched, and 20 a second after that | 0.01 to 0.06 s |
| asks for 300 pictures at once that nobody has | 840 times a second "not found", and IGDB hears nothing of it | 0.03 to 0.24 s |
| opens 12,000 connections that send one letter a second | each is closed after ten seconds | 0.07 s |
| sends headers of 60 KB, a body of 2 MB, or one without a length | 431, 413, 411 | nothing |
| isn't there, and it is IGDB | after 5 seconds its pictures are missing, and those that we have go on | 0.01 to 0.08 s |
| kills the server's process | it starts again within a second | nobody is turned away |

The limits are in [`app/crowd.server.ts`](../app/crowd.server.ts), [`app/calculating/ask.server.ts`](../app/calculating/ask.server.ts), [`app/serve.ts`](../app/serve.ts) and [`ops/online/Caddyfile`](../ops/online/Caddyfile). **Against thousands of computers at once only a service in front of the server helps**, such as Cloudflare. Then the proxy has to believe its header about who asks ([accounts.md](accounts.md#a-public-site)).

## How it is locked up

- **Postgres has no port**, and its network leads nowhere else. Its passwords are made on the server and never leave it. To change one, delete `database_url` in `online/secrets/site/` or `upkeep/`, and start `up` again.
- **Each part may do only its own work in the database.** The site reads all tables, and writes only to those of the accounts. Upkeep owns the database, and `load` and `restore` have no more rights than upkeep. Only `online.sh` itself is the superuser, for making the logins and the database ([`roles.sql`](../ops/online/roles.sql)).
- **Nothing runs as root**, no program can change itself or gain a right, and each has a limit for its memory.
- **Secrets are files**, in a folder that only its owner can open. Each part sees only its own.
- **Logs have no names of games that somebody typed, and no addresses of people.** Docker keeps the last 50 MB of each part.
- **Pages run only their own scripts and show only our own pictures**, by the policy in [`app/policy.ts`](../app/policy.ts). So no other company learns who looks at what.
- **The server fetches only pictures that the catalog names**, and only from IGDB ([more](upkeep.md#its-pictures)).

## What only you can decide

Nothing here is legal advice. Let somebody who knows the law where you live read `/privacy` before the first visitor does.

- [ ] **The domain.** Browsers will ask for https at all names below it, too, for a year.
- [ ] **The server.** One in the EU makes the privacy page shorter. Make a contract with the company about personal data ("data processing agreement"). Most offer one to click.
- [ ] **The mail service**, or none: then people sign in with Steam, Google and Discord. With one, the same contract, and its SPF and DKIM records for your domain, or the mails end up as spam.
- [ ] **Google and Discord**, or without. Google wants to see the domain and the address of the privacy page before strangers may use it.
- [ ] **Your name and address in public.** Many countries ask for it, Germany in § 5 DDG, and it has to be an address where post reaches you. The lines in the settings fill `/privacy`, and every page leads to it as "Contact and privacy". Until all of them are there, neither the page nor the link exists.
- [ ] **What the page says.** It is written from what the code stores ([accounts.md](accounts.md#what-is-stored)), and names articles of the GDPR. If you turn something on that isn't in it, such as a service in front of the server or numbers about visitors, it has to say so.
- [ ] **IGDB's terms.** Free only while the site is non-commercial: no ads, no paid accounts, no links that pay. A public site changes nothing else. When in doubt, write to partner@igdb.com.
- [ ] **Steam's terms.** Ask Valve before the first visitor comes, whether the share of positive reviews may count in a combined score on a public page. This is [still open](research/game-data-sources.md#steam).
- [ ] **Wikipedia and Wikidata.** Nothing changes. Both allow more questions to programs that name an address for contact, which a public site can do.
- [ ] **Games for adults.** Their pages and covers are in the catalog, and lists show them only when somebody asks. Some countries want more than that.
- [ ] **Who hears when it breaks**, and who can get onto the server when you can't.
