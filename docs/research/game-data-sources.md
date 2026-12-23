# Where game data and scores can come from

Checked on 23 December 2026, from each source's own terms on that day. Goodplay shows no ads and sells nothing. If that changes, read every row again.

**Allowed** means that the written terms cover storing, showing and combining a value. **Permission** means that they forbid it or ask for an agreement. **Unclear** means that a sentence is missing, and that is no permission.

"Known games" are the 14,089 best known of the 355,991 listed ones, with a popularity of 10 or more. Today 5,700 listed games have a critic score, and 320,331 have no vote at all.

## From best to worst

| Source | What a reader gets | Our games | May we | Needs | Effort |
|---|---|---|---|---|---|
| [Wikipedia's review tables](#wikipedia) | Single critics' scores with links to the reviews, from about 1980 on | 15,893, of them 11,675 without a critic score. About 8,700 of those would get one | Allowed | Nothing. An address for contact makes it 20 times faster | Medium |
| [Steam: last 90 days, and Steam Deck](#steam) | "64% positive, but 11% lately", and what Deck players say | 8,275 known ones are on Steam. In a sample 83% had enough new reviews, 48% enough from the Deck | Allowed | Nothing | Small |
| [Magazine scores in Wikidata](#wikidata) | Génération 4, Canard PC, Gameblog and others | Génération 4 alone: 3,520, of them 2,300 without any score | Allowed | Nothing | Small, after Wikipedia |
| [Awards in Wikidata](#wikidata) | "BAFTA for Best Game, 2011" | 1,194, of them 952 known | Allowed | Nothing | Small |
| [IGDB's unused facts](#igdb) | Languages, age ratings, playing together | 82%, 79% and 22% of the known games | Allowed as today | Nothing | Small |
| [VNDB](#open-databases-with-a-condition) | Players' rating of visual novels | About 1,800, of them 1,400 without any score | Allowed, not in the combined score | A decision | Small |
| [ZXDB](#open-databases-with-a-condition) | Scores of printed British magazines | 1,655 of 2,502 for the ZX Spectrum, 1,519 without any score | Allowed, not in the combined score | A decision | Medium |
| [IFDB](#smaller-ones) | Stars for text adventures | About 800, of them 700 without any score | Allowed | Nothing | Medium |
| [RAWG](#waiting-for-somebody) | Players' ratings, small and mobile games | Not measured | Unclear | A key, on its way | Medium |
| [MobyGames](#waiting-for-somebody) | Critics and players, old games | Not measured | Permission | An agreement | Medium |
| [Apple's App Store](#waiting-for-somebody) | Stars and number of ratings | An id for 25,233, of them 22,258 without any score | Unclear | A yes from Apple | Medium |
| [Sega Retro](#waiting-for-somebody) | Scores of the 1990s' console magazines | Not counted | Licence allows it, the site refuses programs | A file from its operators | Medium |
| [Nintendo Life, Push Square, Pure Xbox](#critics-own-sites) | Critics' scores for consoles | Not counted | Permission | Access to their API | Small |
| [Bangumi](#waiting-for-somebody) | Players' rating, Japanese and Chinese games | 17,863 of its games have ten votes or more | Unclear | One answer | Medium |
| itch.io | Stars and number of ratings | 36,176, of them 33,937 without any score | Unclear, and no way to read them | A file from itch.io | Medium |
| Google Play and the other shops | Players' stars | Up to 19,012 | Permission | A licence each | – |

## Sources in use

### IGDB

- **Terms.** [Free for non-commercial use](https://api-docs.igdb.com/). Commercial use needs the partnership at partner@igdb.com. The [FAQ](https://api-docs.igdb.com/#faq) prefers that we "store and serve the data to your end users", and asks for a static, visible credit. Covers, artworks and screenshots are parts of one API under the same terms, and nothing is said about the publishers' rights. A removed picture is kept for 30 days, so a page must look right without it.
- **Limits.** 4 requests a second, 8 open, 500 rows each. Daily dumps and webhooks belong to the partnership.
- **Scores.** `rating` is from its players, `aggregated_rating` from critics it doesn't name. `total_rating` mixes both, so it isn't used.
- **Not used yet**, measured on 5,000 random listed and 5,000 random known games:

| Field | Listed | Known | A sample of 30 |
|---|---:|---:|---|
| Languages, with voices and texts apart | 62% | 82% | Good. Voices are often missing |
| Age ratings of seven boards | 20% | 79% | Good. 29% of the known ones have a German one |
| Playing together: how many, on one sofa or online | 5% | 22% | Good where it is |
| Hours to finish | 2% | 36% | Plausible, but 71% rest on one person. 1,490 games have three or more |
| Engine | 28% | 54% | Right, and of little use to a player |
| Videos | 28% | 88% | On YouTube |

Its popularity numbers are visits to IGDB and Steam's own counts, so they are no new opinion. Its 1,021 events are shows and streams.

### Steam

- **Terms.** The [Web API terms](https://steamcommunity.com/dev/apiterms) let us "distribute Steam Data to end users for their personal use via your Application", with 100,000 calls a day, Valve's disclaimers and links without `nofollow`. When Valve ends it, all copies go. Combining the share of positive reviews into another score isn't named. Ask Valve before Goodplay is public.
- **Totals** come from [GetAppReviews](https://partner.steamgames.com/doc/webapi/IUserReviewsService), without a key. Set `languages=["all"]`, because the default is English.
- **Not used yet.** The totals follow the filters of the call, so nobody's review has to be read:
  - `date_range_start` and `date_range_end`: 24 of 29 known games had ten or more reviews in the last 90 days. One fell from 64% to 11%.
  - `primarily_steam_deck` counts people who played mostly on a Steam Deck. 14 of 29 had ten or more. Valve's own mark "Verified" is in no documented method.
  - Hours played stand only beside a person, so we leave them.
  - The [number of players](https://partner.steamgames.com/doc/webapi/ISteamUserStats) is one moment, and 14 of 30 known games had ten or fewer.

### Wikidata

- **Terms.** "All structured data … is released into the public domain under Creative Commons Zero" ([licence](https://www.wikidata.org/wiki/Wikidata:Licensing)). The [query service](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual#Query_limits) allows 60 seconds of computing a minute.
- **In use.** 156,526 of its 193,769 items are one of our games: 42% of the listed ones and 93% of the known ones. 49 of 50 matches were right. It adds some 121,000 names, and links for 58,909 games. Queries need `hint:Query hint:optimizer "None"`.
- **Left out.** Main subjects (0.4% have one), series (IGDB lacks 1,174), copies sold (1,167 games, publishers' claims of different years), and age ratings, where IGDB has more. Shops, because IGDB has nearly all of those links: none would reach more than 1.9% of the games. 24,650 items are games that IGDB lacks, mostly small ones.
- **Awards** (P166): 2,549 for 1,194 of our games, nearly all with the year. All 30 in a sample looked right. It isn't complete, and joke awards such as the "Vidya Gaem Awards" are in it, so the code must name the awards we show.
- **Review scores** (P444, by P447). OpenCritic has the most of them. It, Metacritic and GameRankings never leave Wikidata: ask only for reviewers named in the code.
  - Magazines and sites, mostly with the platform and some with a link: Génération 4 (3,520 of our games, 3,433 without a critic score), Gameblog (310), Canard PC (301), GameSpot (168), Jeuxvideo.com (137), Gamekult (100), IGN (93).
  - CriticDB (3,158) and Kritikanstvo (2,272) are averages of critics that agree with IGDB's (correlation 0.88 and 0.80). They have 847 and 571 games without a critic score. Neither site states terms, and Wikipedia brings more.

## Allowed and not used yet

### Wikipedia

16,836 English articles have a [table of reviews](https://en.wikipedia.org/wiki/Template:Video_game_reviews), such as "IGN 8.4/10, Famitsu 32/40, Crash 81%", with a footnote that usually links to the review. It is strongest where we are weakest, with old and console games. Wikidata leads from the article to our game.

- **Terms.** The text is under CC BY-SA 4.0. For facts the [terms of use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) go further: "Where you own Sui Generis Database Rights covered by CC BY-SA 4.0, you waive these rights. As an example, this means facts you contribute to the projects may be reused freely without attribution." We credit the article anyway.
- **A random sample of 600 articles** has 4,497 scores. 95% can be read as numbers, most others are letters such as "B+". 86% have a link. 77% of the articles have three critics or more, and half have six. Where IGDB has critics too, the averages agree: 75.2 against 75.0, correlation 0.76, 139 games.
- **What it changes.** 4,109 known games with a table have no critic score, and 79% of them would get one (give or take 7). Of 7,566 others it is 72% (give or take 5). About 3,700 games would go from players only to a combined score.
- **Never taken:** the rows of Metacritic, GameRankings and OpenCritic, and scores whose footnote leads there (9 in the sample). They are dropped in memory, before anything is stored.
- **Limits.** [10 requests a minute](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits) for a program without contact details, 200 with them, counted for everything at one address. A request brings 50 articles, so all of it takes about 40 minutes.
- **Other languages** have tables too, and many repeat the English one: Russian 6,321, Spanish 3,578, German 3,569, French 2,979, Japanese 2,257, Polish 1,411, Italian 1,172.

### Open databases with a condition

These are under the [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/): credit them, and offer a database derived from them under the same licence (4.4, 4.6). IGDB's and Steam's values can't be passed on like that. **Unclear** is whether a stored score mixed from all of them is such a database. It is avoided by keeping their values in tables of their own that anybody can download, and by showing them by name beside our score, not in it.

- **[VNDB](https://api.vndb.org/kana)**, visual novels: 15,668 titles with ten votes or more, "free for non-commercial use", no key, 200 requests in 5 minutes. 10% name IGDB's page, and Wikidata knows more. Leave out its pictures, descriptions and single votes.
- **[ZXDB](https://github.com/zxdb/ZXDB)**, the ZX Spectrum: one file of 27 MB, made with the consent of its sources. 9,169 overall scores from Crash, Sinclair User, Your Sinclair and ten more. 1,115 of our games have three or more. Leave out the reviews' texts.
- **[ProtonDB](https://github.com/bdefore/protondb-data)**: players' reports about Steam games on Linux, without a verdict, which we would have to calculate.

### Smaller ones

- **[IFDB](https://ifdb.org/copyright)**, text adventures: CC BY 3.0 US, a dump four times a year, 3,701 games with five ratings or more. Most of our matches are by name and year only. Leave out covers and the reviews of Baf's Guide.
- **[AreWeAntiCheatYet](https://github.com/AreWeAntiCheatYet/AreWeAntiCheatYet)**: MIT, whether 1,167 online games run on Linux.
- **PCGamingWiki**: CC BY-NC-SA 3.0, facts about PC versions. Its queries need an account, and Metacritic and OpenCritic stand among them.
- **F-Droid**: AGPL-3.0, facts about free Android games, no ratings.

## Waiting for somebody

- **RAWG** has the broadest list: its [site](https://rawg.io/games) counts 901,935 games. Every request needs a key, 20,000 a month are free, and a list call brings 20 games. [Pricing](https://rawg.io/apidocs) says "Non-commercial projects only", and sections 4 and 6 of the [API terms](https://rawg.io/tos_api) restrict copies, so ask about storing and showing. Pages need an active link. Metacritic's score comes along and must be dropped.
- **MobyGames** has 342,753 games, the most old ones, and critics. We may store them, with "Data by MobyGames.com". But a product "Cannot compete directly with MobyGames", also with a [paid plan](https://www.mobygames.com/api/subscribe/). Scores begin at $99.99 a month, and free research access can be asked for.
- **Apple.** The [Lookup API](https://performance-partners.apple.com/search-api) needs no key and gives average and number of ratings for one country, at about 20 calls a minute, so 22 hours for our ids. Its terms allow content that promotes an app beside Apple's badge, and never mention ratings. The question: may a non-commercial catalog store both numbers, show them beside a link to the App Store, and count them in a combined score?
- **Sega Retro.** CC BY 4.0, but it answers programs with a bot check. Ask for an export.
- **Bangumi.** Its [terms](https://bgm.tv/about/copyright) allow websites on its weekly dump, but forbid handing data to others. Ask whether ratings may stand on a public page.
- **itch.io.** Its [terms](https://itch.io/docs/legal/terms) grant the ratings to itch.io only, and no API has them.
- **C64-Wiki.** Votes for 1,362 games, under a licence made for texts. Some votes come from other sites.
- **VideoGameGeek.** An application for a token. "You may not modify the data", so never in our score.
- **Shops that say no without an agreement:** [Google Play](https://play.google.com/intl/en-us_us/about/play-terms/), GOG ("free to contact us for permission", §11.1), [PlayStation](https://www.playstation.com/en-us/legal/website-terms-of-use/), [Microsoft](https://www.microsoft.com/en-us/legal/terms-of-use), [Nintendo](https://www.nintendo.com/us/terms-of-use/), Humble, Meta Quest, Huawei, TapTap, Aptoide, Roblox, Game Jolt, Newgrounds, Kongregate, Flathub. Epic refuses programs. Amazon allows stars for 24 hours, in a partner programme.
- **Players' sites that say no:** HowLongToBeat (its terms forbid programs and data sets), GameFAQs, Backloggd, Douban, Does the Dog Die, and speedrun.com, which is said to have dropped its open licence in October 2026. Grouvee, PSNProfiles, Lemon64, Lemon Amiga and Kultboy refuse programs. LaunchBox, TheGamesDB, GameBase64 and Atarimania state no licence.

## Critics' own sites

**Only one of them allows a program to take its scores**, and that one hardly gives numbers any more. A plain link to a review is fine nearly everywhere.

| Site | By program | What its terms or `robots.txt` say |
|---|---|---|
| 3DJuegos | Allowed | [CC BY-NC 3.0 ES](https://weblogs.webedia.es/condiciones-uso.html), a link without `nofollow`, no ads. New reviews have seals instead of numbers |
| Game Informer, Checkpoint Gaming, Press Start | Unclear | The score stands in the page for search engines, `robots.txt` is open, and no sentence speaks of either |
| FZ.se | Unclear | "Citering är tillåten om källan anges": quoting is allowed with the source |
| Digitally Downloaded, Multiplayer.it, ntower, M! Games, Gameswelt, Everyeye | Unclear | Nothing about scores or programs |
| Nintendo Life, Push Square, Pure Xbox | Permission | No storing in an "electronic retrieval system", but [their API](https://www.nintendolife.com/contact) can be asked for |
| The Guardian | Permission | Free key, but nothing older than 24 hours and no "aggregation" ([5 and 6](https://www.theguardian.com/open-platform/terms-and-conditions)) |
| IGN, IGN Brasil, Eurogamer, VG247, Rock Paper Shotgun | Not allowed | `robots.txt` forbids "creating data sets containing our content" |
| PC Gamer, GamesRadar+, Edge | Not allowed | No "text or data mining or web scraping … for any purpose" |
| GameSpot | Not allowed | The page of its API is gone. Fandom's terms forbid to "store in a database" |
| Giant Bomb | Not allowed | Its API hasn't come back since it became independent. Look again in 2027 |
| Polygon, TheGamer | Not allowed | Extracts with credit and link are, programs are not |
| Destructoid, Siliconera, The Escapist, Slant, Shacknews, RPGFan, Pocket Gamer, Adventure Gamers, Kotaku | Not allowed | Written permission |
| GameStar, PC Games, Jeuxvideo.com, Gamekult, Gameblog, Vandal, GRY-Online, StopGame, Gamereactor, Famitsu | Not allowed | Written permission or a licence. Gamekult names "extraction … répétée et systématique" |
| New York Times | Not allowed | Its APIs close in January 2027, says the press |

That is why Wikipedia matters. It has the same critics, collected by people, under terms that let us use the facts, and the reader still gets the link to the review.

- **Awards.** No award site offers its winners for reuse. Wikidata is the way.
- **The law** has no sentence about single scores. In the EU a repeated, systematic extraction even of small parts of a database can be forbidden ([96/9/EC](http://publications.europa.eu/resource/celex/31996L0009), article 7(5)), while mining "mere facts" needs no permission under copyright ([2019/790](http://publications.europa.eu/resource/celex/32019L0790), recital 9). In the USA "facts are not copyrightable" ([Feist](https://www.law.cornell.edu/supremecourt/text/499/340)).

## Never

- **OpenCritic.** Its [API terms](https://rapidapi.com/opencritic-opencritic-default/api/opencritic-api/pricing) say "Do not use OpenCritic's data to build another game or review aggregator."
- **Metacritic, and GameRankings, which became part of it.** No public API, and no terms that would allow it.
- Neither comes in through Wikidata, Wikipedia, RAWG or anybody else.
- **The text of a review or its author**, from any source.

## Matching

1. Use an id that a source states: IGDB's `external_games`, then Wikidata. IGDB's old `category` numbers are not today's source ids. Steam's packages and bundles have numbers of their own.
2. Name and year only propose. Reboots reuse names, ports come late, and editions share a year. For ZXDB they contradicted Wikidata in 90 of 876 cases.
3. Never carry a review of one version over to another by the name alone.
4. IGDB's critics, CriticDB, Kritikanstvo and Wikipedia's tables quote many of the same reviews. For one game only one of them may count.

## Open questions

- Valve: may the share of positive reviews count in a combined score on a public page?
- IGDB: which critics are in its average?
- Does a stored score that contains ODbL values have to be open itself?
- Apple, RAWG, MobyGames, Sega Retro, Bangumi and Hookshot (Nintendo Life and its sisters): the questions above.
