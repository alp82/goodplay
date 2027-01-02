# Accounts

Nobody needs an account. Whoever has one finds their games on every device. This explains how people sign in, how the list stays the same everywhere, what is stored, and what a public site needs.

[`core/accounts/`](../core/accounts/) has the rules, on [better-auth](https://better-auth.com). The pages are `/sign-in`, `/sign-up`, `/sign-in/mail` for the links in mails, and `/account`. How they look is in [`look.md`](look.md#signing-in).

## Ways to sign in

| Way | What it needs | What we get |
|---|---|---|
| A link by mail | A mail service. On your own computer mails go to `.accounts/mails` | The address |
| A password, of 10 to 128 characters | The same, because an address counts only once a link to it was opened | The address |
| Google | `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` | A number and the address |
| Discord | `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` | A number and the address |
| Steam | Nothing | A number. Steam gives no address |

**A way shows only when it is set up.** `npm run accounts -- status` says which ones are, and which addresses to register with Google and Discord.

**One address is one account.** Somebody who came with Google yesterday and asks for a link today ends up in the same account. That works because each side has confirmed the address: Google and Discord say so, or a mail to it was opened. Discord also gives addresses that nobody has confirmed. Such an address counts as none: it is not stored, it opens and joins nothing, and the account begins without an address, as with Steam.

**Taking a way away** also signs out the other browsers that came in that way. The last way in stays.

**Two accounts of one person become one** when somebody who is signed in connects a way, or adds an address, that belongs to another account of theirs. They have shown that both are theirs. When the two have different addresses, or different numbers for the same way, they stay apart and the page says so. An account without an address, as Steam makes one, gets the confirmed one that comes with Google or Discord.

**The address gets a mail whenever a way in is added** or a new password is chosen, so that nobody else can do it unnoticed.

### Links in mails

On shutdown the site retries waiting mail at once. After ten seconds it stops, even if a mail is still waiting. Ask for a new link if it never comes.

- **The token stands after the `#`.** A browser never sends that part, so it is in no log. The page takes it out of the address bar at once.
- **In the browser that asked for it, a link signs in at once.** In any other one somebody has to press "Sign in" first. So a mail program that opens links ahead of its reader uses nothing up.
- **A password that was chosen while signing up counts only in that same browser.** Otherwise somebody could type in your address with a password of their own, and wait for you to open the mail. The browser is known by a cookie that the server has signed.
- **Each works once, for 30 minutes.** The database has only a hash.

### Steam

Steam speaks OpenID 2.0, which better-auth doesn't. [`steam.ts`](../core/accounts/steam.ts) does it. It asks Steam itself whether the answer is real, and takes only a number from `https://steamcommunity.com/openid/id/`. The answer has to be for this address and for the visit that began in this browser, less than five minutes old, and new.

“Connect Steam” on Games for you and Your games imports games once. It does not add Steam as a way to sign in. The [route](../app/routes/steam-games.ts) reads an existing signed session and its connected Steam number without refreshing it. Otherwise each press starts its own five-minute Steam OpenID trip. A signed HttpOnly cookie binds its random state to this browser, origin and catalog. Two tabs can return in either order. The import worker takes each state once before confirmation and refuses repeated OpenID nonces. This trip signs nobody in and creates no account. Only the ordinary list sync saves the result for a signed-in player.

Valve puts the number in its return query. The server immediately redirects with just the random trip selector, with no referrer and no caching. A fresh cookie for that trip lets the returning page claim the call once. Only the worker holds the number, for up to 30 seconds before the call. Both POSTs check the tab’s catalog stamp. The tab also checks the GoodPlay visit it left with, in case another person signed in while it was away. [Deployment and limits](going-online.md#importing-steam-games).

The [imported group](taste.md#connect-steam) is separate from opinions and states. A guest keeps catalog game numbers, minutes and import dates in `goodplay.steam`. For a signed-in player this entry is a copy of the account’s library. Signing out or changing accounts clears it. Disconnecting Steam clears the import. Deleting the account deletes its list.

[Every write](../core/accounts/imported.ts) names the library revision the player saw. The server checks it under the list row lock. A new import replaces the library. A guest’s import adds games, keeping the latest import of each game. The server drops ineligible games and refuses more than 50,000. Without the Steam key it still shows and removes saved games.

The browser shows the server’s answer. A stale write gets the current library. A lost answer leaves the copy alone until the next ordinary read. No Steam write is retried. Only the tab and visit that received confirmation of a removal can undo it, at that exact revision.

The normal list reader and [AI apps](mcp.md) see only the ordinary list. An app’s opinion or state hides a game from the imported group. Removing the last word reveals it again. Backups use the same IGDB numbers as for opinions, to survive a catalog replacement.

## One list on every device

A catalog first migrated before 26 December 2026 UTC keeps the original browser keys. This way an older tab and a new one still share changes, including those waiting to be sent. A fresh catalog gets its own keys from the time of its first migration. The site remembers this stamp until restart and rejects changes from another catalog. During an outage the browser uses its last known catalog. Accounts get their saved list back from the server after recovery.

The browser's copy is the one that the pages use, with or without an account. [`app/taste/list.ts`](../app/taste/list.ts) keeps it and what the account hasn't heard yet. [`app/account/sync.ts`](../app/account/sync.ts) sends that and gets what is new. It comes with every page, so that a word said right before leaving still goes out. The same code handles joining, signing out and a change of account, even if a later file never loads. [`core/accounts/list.ts`](../core/accounts/list.ts) answers.

- **Every word is a change of its own**, with its time. The later word about a game counts, whichever device it came from. Two devices can say something about different games at once, and both count.
- **A long list goes in parts**, 500 words at a time. The browser sends the next part once the last one has arrived, and goes on from there after a break. The server takes no more than that in one question.
- **Lists take turns.** One account has one turn at a time, and all of them together a quarter of the connections to the database. The others are for pages. Whoever has far too much waiting is asked to come back later. [`turns.ts`](../core/accounts/turns.ts) does it, for each running server.
- **A page asks** when it opens, when somebody comes back to it, after each word, and every 20 seconds while it is in sight. The answer has only what is new since the revision that the device knows.
- **Without a connection** the changes wait in the browser, also when the page is closed.
- **A clock can be wrong.** Every question says what time it is on the device. A difference of more than 10 seconds is taken off.
- **Something that was taken back leaves a mark for 90 days**, or a device that was offline would bring it back.
- **What somebody thinks of a game and where they are with it are two words.** The later one counts for each, so "Finished" on the phone and "Loved it" on the computer both stay.
- **A server or a page from before there were states** goes on with the four words that it knows ([taste.md](taste.md#what-is-said-about-a-game)). States wait in the browser until a server answers that knows them, which it says with `states: true`.
- **"Undo" takes back one's own step.** What another device has said about the same game since then stays.

**Signing in with a list in the browser** joins it with the one in the account. Nothing is lost and nothing is asked: of two opinions about one game the newer one counts, and of two states as well, and the note at the lower edge has "Undo".

After the opinions join, the tab that joined them offers the guest’s Steam games once. The browser has already replaced them with the account’s copy. If the offer fails, the player can import again. A Steam trip still running is cancelled on an account change. Joining two accounts also combines their libraries and keeps both accounts intact if the result exceeds 50,000 games.

**Signing out empties the browser**, because the next person at it may be somebody else. Every sign-in has its own mark in browser storage, so a late answer belongs only to the sign-in that asked. What the account hasn't heard yet is sent first. A word said while signing out waits for the same account to come back. Without a connection the page says so and nobody is signed out. When a session ends from somewhere else, the list goes too, and changes that weren't sent wait until the same person is back, also when their account has become part of another one. When somebody else signs in first, they are gone.

**Two tabs can hear of each other late.** A press belongs to the visit the page showed. Tabs ask for the same Web Lock while reading the browser’s copy, checking the visit and writing. The lock lets them take turns, but Firefox and WebKit can still show a tab an older copy and lose a simultaneous write. A server answer takes its own turn after the request finishes. If the visit has changed, a press just brings the page up to date. Signed-in forms name their owner so that a form arriving before its account cannot look like guest games.

If the lock is unavailable, refused or more than half a second away, the page still keeps the list and checks its owner, but writes can overlap. After a timeout it goes on without waiting until the lock answers. When a page hides or closes, it finishes any outstanding presses immediately with the same owner check, also without waiting for a lock. This leaves the same small race on exit. Steam writes never take this path.

**A page can be out of date**, because another tab has signed in as somebody else. So whoever changes or deletes an account also says which one the page showed. When that isn't the one that is signed in, nothing happens and the page shows the right one.

Expired counts of tries are removed on every sign-in and by weekly upkeep.

**Deleting an account** deletes everything about the person at once: the account, their list, every session, links that are still on their way and the counts of their tries. Other devices empty their copy the next time they ask.

[Connected apps](mcp.md) ask separately to read and to change the list. Signing out elsewhere disconnects them too. Their grants and temporary undo receipts stay out of backups.

## What is stored

| Table | What is in it |
|---|---|
| `accounts` | The address, when it began, and the numbers of accounts that have become this one. Somebody without an address has a stand-in that ends in `.invalid` |
| `account_ways` | The number at Google, Steam or Discord, or a hash of the password (scrypt) |
| `account_sessions` | One row for each browser that is signed in, until 90 days after the last visit, and which way it came in |
| `account_proofs` | Hashes of links that were sent, for 30 minutes, and visits to Google and the others that aren't finished |
| `account_tries` | How often something was tried, under a keyed hash. No address and no network can be read from it |
| `account_lists`, `account_verdicts`, `account_states`, `account_leanings` | What they think of games, where they are with them, what they corrected and their Steam import |

Names, pictures, network addresses, the name of the browser and the keys that Google and Discord hand out are dropped before anything is stored.

**No import and no rebuild touches these tables.** They hold our own numbers of the games. A database that is built from nothing has other numbers, so bring accounts over with a backup, which uses IGDB's.

## Backups

None of this can be fetched again.

```sh
npm run accounts -- backup              # writes to backups/. `npm run upkeep` does it every day, too
npm run accounts -- restore <file>      # adds missing accounts and fails if a game was missing
```

- **The file has addresses and hashes of passwords.** Only its owner can read it. Keep it like a password.
- **Daily backups expire after 28 days.** If a write fails, cleanup still removes deleted accounts. A file with only remaining accounts can stay for manual recovery until a new copy succeeds. On the server the tables also stay for a week after a migration that came without a backup, and after another catalog was put in. So backups of the whole database may stay for 21 days, and all of it is gone after 30.
- **Restoring brings back whoever has deleted their account since.** Restore only what was lost, and delete those people again.
- **Nobody stays signed in through a backup**, and links that were on their way no longer work.

### Keep the accounts when another catalog comes

`--replace` takes the accounts made online away together with the catalog. For newer fingerprints it isn't needed: `--fingerprints` only adds them. When it has to be:

1. At home `npm run upkeep`, so that this catalog knows the newest games, too.
2. In Coolify **Stop** the site. Whoever signed in or changed something from here on would lose it.
3. In upkeep's **Terminal** `npm run accounts -- backup /kept/backups/accounts.gz`
4. At home `npm run online -- you@server goodplay.gg --no-accounts --replace`. It says how to go back: keep that line.
5. In upkeep's **Terminal** `npm run accounts -- restore /kept/backups/accounts.gz`
6. **When it says that 0 were there already, and nothing about games that are missing**, type `rm /kept/backups/accounts.gz` there, and **Deploy** the site. Everybody signs in once more.

**When it says anything else, or something fails**, keep the file and change nothing more. Go back with the line of step 4, which brings the old catalog with all accounts, and **Deploy** the site.

- **Don't accept a doubtful backup before the accounts are back.** Upkeep looks again by itself within a quarter of an hour.
- **A forgotten file goes by itself after 28 days**, because upkeep clears that folder.

## What keeps it safe

[`test/accounts.test.ts`](../test/accounts.test.ts) and [`test/accounts-safety.test.ts`](../test/accounts-safety.test.ts) check all of this through the site's real addresses, with made-up versions of Google, Discord, Steam and a mailbox ([`made-up/fake-ways.ts`](../made-up/fake-ways.ts), [`made-up/fake-mailbox.ts`](../made-up/fake-mailbox.ts)).

- **Nobody can find out who has an account.** An address with one and an address without get the same text, the same status and the same work, so it takes as long. Only the mail differs.
- **Tries are limited** for each address and each network, also for addresses that nobody has an account with. [`limits.ts`](../core/accounts/limits.ts) has the numbers. Somebody whose password is being guessed can't use it for a quarter of an hour, but all other ways stay open. Whoever has used up their own tries uses up nobody else's. A network is one IPv4 address, or everything behind the first three groups of an IPv6 one.
- **The whole site sends 300 links an hour** and then no more, whoever asks. The page says so, and Google, Steam, Discord and passwords go on working. Mails that only tell somebody about their own account always go out.
- **Another site can't act for somebody.** Every change has to come from our own pages, cookies are `HttpOnly` and `SameSite=Lax`, and on a public address `Secure` with the `__Host-` prefix, so a browser takes them from that very address alone.
- **After signing in one only gets to a page of GoodPlay**, see [`path.ts`](../app/account/path.ts).
- **A new password ends all other sessions**, and the address gets a mail about it. It also gets one when Google, Steam or Discord opens the account from now on, however that came about.
- **One account can't reach another's list.** No address and no question names an account that is taken at its word: the session alone says whose list it is.
- **The server's log has the time, the path, the status and how long it took.** What comes after a `?` is left out. An error logs its name, its code and the place in our own code, and never what it says. [`app/serve.ts`](../app/serve.ts) is a server of our own for that reason.

- **A page runs only our own scripts.** Each answer has a policy with a new word that every script on the page has to carry ([`policy.ts`](../app/policy.ts)), so nobody can smuggle one in. On the real site the one that counts visits runs too ([`visits.tsx`](../app/visits.tsx)).

## A public site

[Going online](going-online.md) sets all of this up. By hand it is:

1. Set `GOODPLAY_URL`, such as `https://goodplay.example`. Links in mails and the way back from Google lead there, whatever a request claims. Without it no form works behind a proxy that ends the encryption. Browsers then ask for https only, for a year and **for all names below this one too**, such as `blog.goodplay.example`. So each of them needs https as well.
2. Set `GOODPLAY_SECRET` to at least 32 random characters. Without it there are no accounts. A new one signs everybody out.
3. Set `SMTP_URL` and `MAIL_FROM`. Without them the ways that need mail stay hidden. With them `/privacy` needs `GOODPLAY_MAILED_BY`, the company that sends the mails, and isn't there without it. If your mail service sends fewer than 300 an hour, lower "mails of all" in `limits.ts`.
4. Register `https://goodplay.example/sign-in/callback/google` with Google, and the same with `discord` at the end with Discord.
5. Behind a proxy, set `GOODPLAY_PROXY_HEADER` to the header to which it adds the visitor's address, such as `X-Forwarded-For`. The last address in it counts. The one that Cloudflare names counts only with `GOODPLAY_CLOUDFLARE_KEY` ([going-online.md](going-online.md#rarely)). Without the header all visitors count as one network and share its limits, and one of them can take every place in the queue for finding by feel.
6. Let `npm run upkeep` run every hour, or make a backup every day in another way ([upkeep.md](upkeep.md#let-it-run-by-itself)).

`npm run accounts -- status` says what is still missing.

## Custom lists

The editor keeps ordered games, notes, tiers, a title and a design in the catalog’s browser storage. Signing in brings guest lists along. On /lists and game pages the browser fetches missing revisions. The game page reads list names only in the browser. The existing account check catches up on focus, on reconnect and every twenty seconds while visible. Edits are queued locally and sent one list at a time. A browser lock protects writes across tabs. Offline devices send a base revision, merge independent changes on a conflict and retry. A deletion beats a stale edit. For conflicting edits of one field, the later edit wins.

When a guest chooses Sign in and publish, the browser keeps a random reference, the approved edit stamp and a 30-minute expiry on the local row. Only the random reference goes into the return address. The browser checks the server receipt and claims the request once under the same lock used for edits. This lets a second mail tab return to the same list. Only the first saved revision can be published this way. Going back to the guest list cancels the request, as does changing the draft. The sign-in page also offers registration and preserves the same return address. Ordinary sign-in syncs drafts without publishing them.

The account owns each row, including a deletion marker for 90 days. Account removal cascades, taking back everything clears the books, and joining accounts moves their lists too. Export all lists as JSON from My lists, or just the open list from Options in the editor. Account backups use IGDB identifiers, preserve order and moderation decisions, and deliberately restore lists as private. This keeps withdrawn links from returning after recovery.

The request ceiling is one MB per edit. Each account can keep up to 999 lists including recent deletions. The eight MB check counts uncompressed JSON text, recorded in `book_bytes` by PostgreSQL. Replies page through missing revisions in roughly one MB batches. The submitted list always comes first, even on a conflict. The browser sends the revisions it has just stored to fetch the next batch.

Each submitted edit has a random stamp. Migration 029 keeps the 32 most recent accepted stamps per list. The browser keeps the current submission and up to eight earlier unanswered submissions for the same revision. A returned stamp identifies the exact base to use after a lost reply. Without a match, the browser keeps the last confirmed base. A merge treats a new game’s tier and note independently. A permanent refusal (400 or 413) leaves that draft on this device and lets the others sync. Editing or retrying the affected list clears the refusal. Sign-out names the problem and waits for a fix or explicit removal. The editor can export the local copy first.

A signed-in owner can turn a link on and off for up to 1,000 games. At 1,000 games, adding or restoring a game requires first turning the link off or making room. If concurrent additions exceed the limit, the combined draft stays on the device until the owner trims it or turns off sharing. As a last safeguard the server revokes a link on an oversized or empty save. Private lists have no game count limit. Links contain 24 random bytes. Each publication gets a new address. The page and the picture check access independently and use no-store. Chat services can keep copies. To remove a reported list, run `npm run accounts -- unshare`, paste the URL on standard input and press Enter then Ctrl-D. This blocks future publication of that list. Reports send only the link through the site's mail queue. Check that the owner address and outgoing mail are configured before enabling sharing.

The editor uses `/lists?edit`. The chosen list stays in browser history state so the address never exposes a private title or identifier.

### Public discovery

Migration 030 leaves all old addresses unlisted. A missing audience on a book means the owner has yet to decide. Every new list starts as a draft. Ordinary sign-in never publishes it. Only an explicit publication can list it on game pages. Moving back to drafts removes the address. A link-only decision preserves an existing link and never creates one. Publication needs a nonblank title, 1–1,000 games and passing the English and German word filter on titles and tier labels. A tier board also needs a name for each tier and a tier for each game. Other designs keep the same ranks without requiring them. Existing unlisted links keep their earlier rules. Publication counts against the limits even on automatic publication. A filtered or incomplete save withdraws the previous version and returns the list to drafts. The title field of a public list saves no empty title and shows the last one again when it is left. Filling it in again requires a new publication. Old notes stay in sync and owner exports. The public reader clears them for both pages and images. Nobody has a public name in this version. Backups restore without an audience or a link.

The directory at /lists?browse=0 and the game section ask /public-lists without credentials. A trigger maintains an ordered index in the same transaction, including deletion and withdrawal. Five games earn full length credit, an assigned tier breaks ties, then recency decides. No opening history is kept. The browser matches link tokens locally for the owner mark. The directory, individual page and composed picture are served with no-store. Never add list URLs to the sitemap.

A network can contribute one report per address per hour, five overall. Three counted reports hide a list. Paste the reported URL on standard input to `npm run accounts -- unshare` to hide it manually or `npm run accounts -- restore-list` to restore it after review. Restoring resets the counter and never republishes an owner's private list. A deletion removes the moderation address too.

Local query check for 030 on an isolated database with all 350,219 catalog IDs and cover flags: 100,000 synthetic lists of 12 games each, 10,000 containing game 126. Run `discover` on a single connection for 100 warm calls after the first connection. The three previews for game 126 took 0.37 ms median and 0.94 ms p95. The first page of 12 took 0.48 ms median and 1.48 ms p95. At offset 6,000 the p95 was 9.04 ms. These measurements exclude page rendering and the network to the viewer.
