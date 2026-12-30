# Where game data and scores can come from

Checked on 23 December 2026, from each source's own terms on that day. GoodPlay shows no ads and sells nothing. If that changes, read every row again.

**Allowed** means that the written terms cover storing, showing and combining a value. **Permission** means that they forbid it or ask for an agreement. **Unclear** means that a sentence is missing, and that is no permission.

"Known games" are the 14,089 best known of the 355,991 listed ones, with a popularity of 10 or more. These counts are from before the critics on Wikipedia came in. Since then 14,350 of 350,067 listed games have a critic score instead of 5,678, and 310,223 have no vote at all.

## From best to worst

| Source | What a reader gets | Our games | May we | Needs | Effort |
|---|---|---|---|---|---|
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

- **Terms.** [Free for non-commercial use](https://api-docs.igdb.com/). Commercial use needs the partnership at partner@igdb.com. The [FAQ](https://api-docs.igdb.com/#faq) prefers that we "store and serve the data to your end users", and asks for a static, visible credit. So we do that with the pictures, too ([`core/pictures/`](../../core/pictures/)). Covers, artworks and screenshots are parts of one API under the same terms, and nothing is said about the publishers' rights. IGDB's own server drops a picture 30 days after it was removed or replaced ([Images](https://api-docs.igdb.com/#images)). Ours goes no later, and a page must look right without it.
- **Shared links.** Covers may appear in our own composed picture of a page. We do not offer individual covers or sheets as files for other sites. Every page keeps its visible link to IGDB.
- **Limits.** 4 requests a second, 8 open, 500 rows each. None is named for the pictures, which come from a server of their own. We ask that one for 20 a second at most over time. Daily dumps and webhooks belong to the partnership.
- **Scores.** `rating` is from its players, `aggregated_rating` from critics it doesn't name. `total_rating` mixes both, so it isn't used.
- **Languages, age ratings and playing together** are in use. They come with the same request as the rest of a game, and add an eighth to its size:
  - **Playing together:** of 253,500 games IGDB says that one can play alone, and of 57,600 that others can join. For 23,100 of those it names a place, and for 12,900 how many can play. Of the 13,744 known games it is 6,500, 4,000 and 2,850. A "no" or a 0 there mostly means that nobody filled it in, and "offline" can also mean several handhelds or a network.
  - **Languages** have voices, subtitles and menus apart. Voices are often missing. Where at least five languages are named, nearly all are: only 23 of 1,084 known games with a German age rating lack German there.
  - **Age ratings** of seven boards. 29% of the known games have a German one. The boards' logos are trademarks, so a page writes their names.
  - What changes there: 2,000 rows of languages a day. The other two have no change date and come with their game or the weekly full import.
- **[Videos](#youtube-videos-on-a-game-page)** came with 28% of listed games and 88% of known ones in two samples of 5,000. Of 94 names, 85 point to one kind.
- **Not used yet**, measured on 5,000 random listed and 5,000 random known games:

| Field | Listed | Known | A sample of 30 |
|---|---:|---:|---|
| Hours to finish | 2% | 36% | Plausible, but 71% rest on one person. 1,490 games have three or more |
| Engine | 28% | 54% | Right, and of little use to a player |


Its popularity numbers are visits to IGDB and Steam's own counts, so they are no new opinion. Its 1,021 events are shows and streams.

### Steam

See also [what a PC game needs](system-requirements.md), including the four Steam hardware ratings.

- **Terms.** The [Web API terms](https://steamcommunity.com/dev/apiterms) let us "distribute Steam Data to end users for their personal use via your Application", with 100,000 calls a day, Valve's disclaimers and links without `nofollow`. When Valve ends it, all copies go. Combining the share of positive reviews into another score isn't named. Ask Valve before GoodPlay is public.
- [**Played games**](../taste.md#connect-steam) come from [GetOwnedGames](https://partner.steamgames.com/doc/webapi/IPlayerService#GetOwnedGames), once on request. The key goes in a header. Only verified matches with positive lifetime minutes reach that player. The server stores neither the library nor its matches.
- **Totals** come from [GetAppReviews](https://partner.steamgames.com/doc/webapi/IUserReviewsService), without a key. Set `languages=["all"]`, because the default is English.
- **Parts of the totals** are in use too. The totals follow the filters of the call, so nobody's review has to be read:
  - `date_range_start` and `date_range_end`: 24 of 29 known games had ten or more reviews in the last 90 days. One fell from 64% to 11%. With only one of the two, Steam counts all reviews.
  - `primarily_steam_deck` counts people who played mostly on a Steam Deck. 14 of 29 had ten or more. Valve's own mark "Verified" is in no documented method.
- **Ages and German descriptions** come from `IStoreBrowseService/GetItems`, without a key, 50 apps a question, with `country_code: DE`, `language: german` and `include_ratings`. Valve's pages don't describe it. Tried on 27 December 2026 with 570 games:
  - 88% have an age. It is the USK's, or Steam's own from what the maker has answered, which Germany's shop has demanded since November 2024. Both use 0, 6, 12, 16 and 18. One in ten isn't shown in Germany.
  - Half have a German text. Where the maker wrote none, Steam sends the English one without saying so, and [`german.ts`](../../core/steam/german.ts) tells them apart.
- **Not used:**
  - Hours played stand only beside a person, so we leave them.
  - The [number of players](https://partner.steamgames.com/doc/webapi/ISteamUserStats) is one moment, and 14 of 30 known games had ten or fewer.

### Wikidata

- **Terms.** "All structured data … is released into the public domain under Creative Commons Zero" ([licence](https://www.wikidata.org/wiki/Wikidata:Licensing)). The [query service](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual#Query_limits) allows 60 seconds of computing a minute.
- **In use.** 156,526 of its 193,769 items are one of our games: 42% of the listed ones and 93% of the known ones. 49 of 50 matches were right. It adds some 121,000 names, and links for 58,909 games. Queries need `hint:Query hint:optimizer "None"`.
- **Left out.** Main subjects (0.4% have one), series (IGDB lacks 1,174), copies sold (1,167 games, publishers' claims of different years), and age ratings, where IGDB has more. Shops, because IGDB has nearly all of those links: none would reach more than 1.9% of the games. 24,650 items are games that IGDB lacks, mostly small ones.
- **Awards** (P166) are in use too: 1,546 for 746 of our games, 666 of them known ones, each with its year. The code names 202 awards of eleven givers. Left out are 1,000 others: joke awards such as the "Vidya Gaem Awards", awards for unfinished games, and small givers. It isn't complete, and for one evening in spring some people enter the year of the game and some that of the show.
- **Review scores** (P444, by P447) are in use too, from twelve magazines that the code names, because OpenCritic has the most of them. They are 6,278 scores, 4,891 of them from Génération 4, which has 1,567 games that no table on Wikipedia has. Scores without a scale don't count.
  - CriticDB (3,158) and Kritikanstvo (2,272) are averages of critics that agree with IGDB's (correlation 0.88 and 0.80). Neither site states terms, and Wikipedia brings more.

### Wikipedia

English articles have a [table of reviews](https://en.wikipedia.org/wiki/Template:Video_game_reviews), such as "IGN 8.4/10, Famitsu 32/40, Crash 81%", with a footnote that usually links to the review. It is strongest where we are weakest, with old and console games. Wikidata leads from the article to our game.

- **Terms.** The text is under CC BY-SA 4.0. For facts the [terms of use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) go further: "Where you own Sui Generis Database Rights covered by CC BY-SA 4.0, you waive these rights. As an example, this means facts you contribute to the projects may be reused freely without attribution." We credit the article anyway.
- **In use.** On 23 December 2026, 16,836 articles had a table, and 15,919 of those a critic's score: 126,664 scores from 2,055 magazines and sites, half of the articles with six or more. 98.9% can be read as numbers, and 85% have a link. The others are words such as "Recommended", or numbers without a scale.
  - 15,199 articles are one of our games. Two samples of 50 were all right. 150 of the games came out more than two years after what the article is about, so its scores don't count for them.
  - 8,791 games got a critic score, because IGDB has fewer than three critics for them. **Games with a combined score went from 4,791 to 8,381**, those of the 1990s from 20 to 1,246.
  - For 3,867 games both have three critics or more. Their averages agree: 74.1 here and 74.5 on IGDB, correlation 0.86.
- **Never taken:** the rows of Metacritic, GameRankings and OpenCritic, and scores whose footnote leads there. They are dropped in memory, before anything is stored.
- **Limits.** [10 requests a minute](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits) for a program without contact details, 200 with them, counted for everything at one address. A request brings 50 articles, so all of it takes about 45 minutes.
- **Not used yet:** tables in other languages. Many repeat the English one: Russian 6,321, Spanish 3,578, German 3,569, French 2,979, Japanese 2,257, Polish 1,411, Italian 1,172.

## Allowed and not used yet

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

## YouTube videos on a game page

Checked 30 December 2026. The chosen filmstrip shows trailers, early gameplay and short reviews. Keep “What it feels like” first. Choose short reviews by the conservative rules below. Leave other Shorts out. No review text, votes or scores enter the catalog.

### How far a name gets us

One request through the IGDB client for `videos.name` and `videos.video_id`. We took 30 deliberately varied games with videos, then compared all 94 names with titles and channels from YouTube oEmbed without a key. All 94 answered. This measures labels, not playback or the rate of correct matches in the catalog.

- 75 names said trailer alone, 10 gameplay video or demo, 5 both (“Gameplay Trailer”), 4 neither (two Resident Evil clips and Chrono Trigger’s commercial and preview). That gives 85 straightforward labels out of 94.
- Even those miss. Fez’s gameplay is titled [Gameplay Trailer](https://www.youtube.com/watch?v=eMAPjplSoYs), Inscryption’s trailer a [developer overview](https://www.youtube.com/watch?v=bWfaY4g3gwE), Silent Hill 2’s gameplay [part 10 of a walkthrough](https://www.youtube.com/watch?v=I4hvoQPwpnE). Portal 2 has three identically titled uploads from the same channel. Use the label to shortlist, then review. Leave mixed names undecided.
- Sample by IGDB slug: a-short-hike, amnesia-the-dark-descent, animal-well, baba-is-you, balatro, braid, cave-story, celeste, chrono-trigger, dead-space, disco-elysium, doom, doom--1, downwell, elden-ring, fez, half-life, hollow-knight, inscryption, inside, journey, limbo, outer-wilds, pac-man, papers-please, portal, portal-2, quake, resident-evil-7-biohazard, silent-hill-2.
- A keyless search for Stray returned HTTP 403. With a key, one page of 10 results for `Stray 2022 cat game review #shorts -ending -walkthrough -spoilers -boss` (short duration, English preference, Germany, strict safety, embeddable and syndicated) had four titles explicitly saying “review” or “reviews”. Others included real cats and cute moments. None of those filters proves format, relevance or spoiler safety.
- The prototype uses hand-picked videos including a [short review](https://www.youtube.com/shorts/nScgN4CZi7o). Chrono Trigger deliberately has no pick. A single videos.list batch on 30 December returned all ten original candidates (including the nine retained picks) public, embeddable, not marked Made for Kids, with no YouTube age restriction or DE/US region block reported. This snapshot needs refreshing by 29 January 2027 or removal. It says nothing about later removals or spoilers.

### Search check on 30 December 2026

Inspected the metadata of 100 results from four searches of 25, using the game title and “review #shorts” with the exclusions below. Stray and Minecraft in English, Elden Ring and Hollow Knight with a German preference. Even strict search returned Stray Kids, food, mods, later games and videos in another language. We added “game” to the query and require a gaming clue in the title or channel. Only one of the original 100 passed the final checks, a Stray review tagged for the game. No obvious mismatch among accepted titles, too few to estimate precision. We did not watch every video.

The [videos API](https://developers.google.com/youtube/data/reference/rest/v3/videos) gives no definitive Shorts flag. We require a vertical embed (request maxWidth to get the dimensions), at most 60 seconds, an explicit #shorts, matching declared audio or default language and an exact normalized game name with review wording. Skip same-name games, unknown dimensions, suspected spoilers and walkthroughs. This trades coverage for confidence. A title cannot guarantee what the footage contains. Remove a bad pick with `npm run videos -- --remove=VIDEO_ID`.

### Finding a video

| Route | What it brings | Cost by default |
|---|---|---|
| [IGDB game videos](https://api-docs.igdb.com/#game-video) | Game, name and YouTube id, with gaps on smaller games | No YouTube searches. Include the fields in our usual IGDB request |
| [YouTube search](https://developers.google.com/youtube/data/reference/rest/v3/search/list) | Candidates across channels | 1 search per page. Up to 100 games a day, 50 for separate reviews and Shorts, 25 for both in two languages |
| Trusted channels | Read each [uploads playlist](https://developers.google.com/youtube/data/reference/rest/v3/channels#contentDetails.relatedPlaylists.uploads) separately. Misses other creators | 1 ordinary unit per channel lookup and 1 per [page of up to 50 uploads](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/list). No guaranteed games per day |
| Search on request | Spend quota only on requested titles. Somebody still has to check the hits | Same search limit across all visitors. Share recent results per game and language. Fall back to a link |
| Link to YouTube search | Every game, no control over results or spoilers. Send only the public game title and kind on click | No key, API calls or embedded player |

[Current quotas](https://developers.google.com/youtube/data/determine_quota_cost) give search its own 100 calls per day, resetting at midnight Pacific time. Other reads share 10,000 units a day. [Check up to 50 ids for 1 ordinary unit](https://developers.google.com/youtube/data/reference/rest/v3/videos/list) with a server key, outside page requests. The player itself needs no Data API key.

- Search for title, edition, year and kind, with `type=video`, `videoEmbeddable=true`, `videoSyndicated=true`, `safeSearch=strict`, region and language. Exclude endings, bosses and walkthroughs in both languages. [Shorts](https://support.google.com/youtube/answer/15424877?hl=en) can be square or vertical and up to three minutes. The duration filter alone also finds wide videos. Confirm the Short and orientation on YouTube.
- When auditing picks, check the channel, game, edition, title, thumbnail and footage by hand. Skip uncertain matches, surprises and late scenes. Even official trailers can spoil a game. YouTube’s own recommendations remain outside our control.
- Require public, embeddable and region-available [videos](https://developers.google.com/youtube/data/reference/rest/v3/videos). Skip missing ids, `ytAgeRestricted` and, for simplicity, child-directed or unknown audience status. YouTube [requires a Made for Kids check](https://developers.google.com/youtube/data/guides/made_for_kids_status) for every embed. Recheck regularly and drop failed entries, including the whole section when empty.

### Showing it

- [API terms](https://developers.google.com/youtube/terms/api-services-terms-of-service) and [policies III.C, E, F and I](https://developers.google.com/youtube/terms/developer-policies) apply even to embeds. Keep limited public API results only as needed, **refresh or delete within 30 calendar days** and reflect removals promptly. Never copy video files. Preserve search results as returned if displayed. Keep editorial picks distinct. Show [linked YouTube branding](https://developers.google.com/youtube/terms/branding-guidelines), original title and channel. Leave controls, attribution, links, related videos and ads intact. [Player minimum](https://developers.google.com/youtube/terms/required-minimum-functionality) is 200 × 200 with room for controls. Keep every overlay outside it.
- **Before Play** use a text button or our own game art from [the IGDB picture cache](../../core/pictures/), explicitly as game art. No iframe, external image, script, preconnect or prefetch. A server proxy could fetch the API thumbnail URL and serve unchanged bytes locally with short expiry and removal checks. [YouTube’s guidance](https://developers.google.com/youtube/terms/developer-policies-guide) requires unmodified thumbnails and titles. The metadata retention rule gives no clear licence to rehost image files. Get confirmation before proxying. Let the real player show its own preview after consent.
- **After Play** load only the chosen [privacy-enhanced player](https://support.google.com/youtube/answer/171780?hl=en), with autoplay off. [Embedded ads](https://support.google.com/youtube/answer/132596?hl=en) may appear, non-personalized in this mode. GoodPlay gets no share and cannot suppress them. Check with sources requiring ad-free use before launch. A strict promise of no ads anywhere calls for links only.
- **Headers.** Add only `frame-src https://www.youtube-nocookie.com` to [the page policy](../../app/policy.ts), including documents from which a game opens by client navigation. Keep `frame-ancestors 'none'`, existing script, image and connection restrictions and `strict-origin-when-cross-origin`. YouTube requires the referring origin. Set no referrer override that suppresses it.

### Privacy in both languages

The ad wording and YouTube disclosure are in [Contact and privacy](../../app/texts/privacy.tsx). Under [III.A](https://developers.google.com/youtube/terms/developer-policies), obtain agreement to the privacy policy before enabling the feature, link [Google’s privacy policy](https://policies.google.com/privacy) and [YouTube’s terms](https://www.youtube.com/t/terms), and state in our terms that using the feature binds viewers to YouTube’s terms. Explain [device access](https://policies.google.com/technologies/partner-sites), purposes, transfers and how to stop sharing. Draft wording for review:

- **English.** GoodPlay sells no ads. We use YouTube API Services. Only when you press Play does your browser connect to YouTube (Google, USA). Google receives your IP address, browser details, the video you chose and our site’s address to provide and protect playback. It may use cookies or local storage and show non-personalized ads. We earn nothing from them. Close the player to stop sharing through it.
- **Deutsch.** GoodPlay verkauft keine Werbung. Wir nutzen die YouTube-API-Dienste. Erst wenn du auf „Abspielen“ drückst, verbindet sich dein Browser mit YouTube (Google, USA). Google erhält deine IP-Adresse, Angaben zum Browser, das gewählte Video und unsere Internetadresse, um das Video abzuspielen und Missbrauch zu verhindern. Google kann Cookies oder lokalen Speicher nutzen und nicht personalisierte Werbung zeigen. Wir verdienen daran nichts. Schließe den Player, um die Datenübertragung über ihn zu beenden.

## Where to buy or play · 30 December 2026

A link can identify a game without saying whether a shop sells it today. [IGDB](https://api-docs.igdb.com/) supplies websites, external ids and platforms under its non-commercial terms. Keep the visible credit. No affiliate links, paid placement or commission. [Upkeep](../upkeep.md) checks changes every six hours and reads everything weekly. Neither tells us when the destination last worked. A language is no evidence of a buyer's country.

- **Free to play.** [Wikidata's CC0 facts](https://www.wikidata.org/wiki/Wikidata:Licensing) can identify the [business model](https://www.wikidata.org/wiki/Q1414510). Community edits have no guaranteed refresh or country coverage. Confirm the exact platform on the publisher's page. A [free weekend](https://partner.steamgames.com/doc/marketing/discounts/freeweekends) ends.
- **Browser.** IGDB's Web browser platform (82) is a lead. Check that the exact publisher or [itch.io HTML5 page](https://itch.io/docs/creators/html5) launches the game. [itch.io offers browse feeds](https://itch.io/docs/api/overview), with no country or uptime guarantee. Link directly, never embed the player.
- **Demo.** [Steam demos](https://partner.steamgames.com/doc/store/application/demos) have their own app ids, optional pages and can be disabled. Verify the base game, country and active demo together. Our German Steam import refreshes after 90 days and covers ages and descriptions only. No live demo claim from it.
- **Subscriptions and streaming.** [Xbox](https://www.xbox.com/en-US/cloud-gaming) varies by [country](https://www.xbox.com/en-US/regions/), plan, device and time. Some streams require owning the game. [PS Plus](https://www.playstation.com/en-gb/ps-plus/games/) changes monthly games separately from its catalogue and trials. [PS5 streaming](https://www.playstation.com/en-us/ps5-game-cloud-streaming/) includes Germany and the US, with title differences. No permission found to republish either catalogue ([Microsoft](https://www.microsoft.com/en-us/legal/terms-of-use), [Sony](https://www.playstation.com/en-gb/legal/website-terms-of-use/)). [Cloudbase](https://cloudbase.gg/how-we-track/) checks every two hours but warns of country differences. Ask for a licence and regional coverage before importing. No automated badges yet.
- **Prices, for later.** [IsThereAnyDeal's API terms](https://docs.isthereanydeal.com/) list no fee for standard key access (normally 1,000 calls per five minutes with verified email). They allow subsets, forbid altering prices or stripping affiliate tags and exclude competitors. Skip tagged URLs. Its Game Pass example in `/games/subs/v1` gives no assurance of regional freshness. Prices default to US. Require licensed offers by country, currency, tax, platform and edition, with membership conditions, checked time and expiry. Hide stale offers. Direct shop rights and costs need individual confirmation.
- **Names throughout.** [Valve §3](https://steamcommunity.com/dev/apiterms) allows branding on Steam Data pages under [conditions](https://partner.steamgames.com/doc/marketing/branding) and forbids `nofollow`. [Sony](https://www.playstation.com/en-gb/legal/website-terms-of-use/) requires written consent for logo links. [Apple's badge licence](https://developer.apple.com/app-store/marketing/guidelines/) concerns promoting your own apps. Use ordinary text links without frames, tracking or advance requests.

### What the game page already has

Local catalog, 30 December 2026. **350,219 listed**, including **14,009 known** (popularity ≥ 10, as above). Count each page once per destination, including [same-name ports](../../core/matching/counts.ts), excluding folded editions. Use [the loader's rules](../../core/catalog/game.ts) for external ids with a URL (unchecked or verified). The two inputs overlap. A candidate is neither a verified product nor evidence of stock, a particular device or a current subscription.

| Destination | Websites | External ids | Either | Known with either |
|---|---:|---:|---:|---:|
| Steam | 162,856 | 161,267 | 164,163 | 8,598 |
| GOG | 6,896 | 6,838 | 7,133 | 2,968 |
| Epic Games Store | 6,243 | 5,689 | 6,337 | 2,102 |
| itch.io | 35,661 | 24,883 | 35,778 | 769 |
| PlayStation | 16,449 | 15,691 | 16,501 | 4,087 |
| Xbox / Microsoft | 10,723 | 10,790 | 13,781 | 4,480 |
| Nintendo | 21,650 | 0 | 21,650 | 3,388 |
| App Store (iPhone or iPad) | 19,824 | 8,778 | 25,260 | 1,841 |
| Google Play | 17,374 | 2,960 | 19,014 | 1,359 |
| Amazon retail | 0 | 3,512 | 3,512 | 1,861 |
| Official site | 116,703 | 0 | 116,703 | 9,940 |

Xbox includes Microsoft and Xbox Marketplace ids, so check the device. Separate service ids with URLs (listed / known) include Utomik 1,573 / 439, Kartridge 912 / 128, Amazon ADG 614 / 445, Xbox Game Pass Ultimate Cloud 522 / 464, Luna 95 / 48 and Focus 89 / 62. Combining both inputs also finds Game Jolt 1,519 / 89 and Meta 1,277 / 78. [Hades](https://goodplay.gg/game/104016-hades--1) alone has 14 Amazon URLs. Taking the first by name loses the country and edition.

### Opening 40 URLs

Purposeful sample around the examples, one GET per URL following redirects from Germany. Checked destination, title and edition, without signing in or buying. Five official, five Steam, four each Epic, GOG and itch.io, three each Apple, Google, Xbox, PlayStation, Nintendo and Amazon. Classify once, in this order.

- **2 unusable.** [Hades Netflix](https://apps.apple.com/app/hades-netflix/id6450063142) returned 404. [P.T.](http://www.konami.jp/pt/certification.php5) landed on Konami's Japanese homepage with HTTP 200.
- **7 inconclusive.** Four Epic 403s and three Amazon challenges (Hades US, DE and ES). Indexed pages corroborate [Hades](https://store.epicgames.com/en-US/p/hades) and [Total War](https://store.epicgames.com/en-US/p/total-war-warhammer-3). A block doesn't mean a dead link.
- **11 US storefronts for a German visit.** All nine console pages, plus Among Us and Monument Valley on Apple. This measures the landing region only. Separately checked German product pages for [Bloodborne](https://store.playstation.com/de-de/concept/200520), [Hades on PS](https://store.playstation.com/de-de/concept/10002648), [Hades on Xbox](https://www.xbox.com/de-de/games/store/hades/9P8DL6W0JBB8) and [Monument Valley](https://apps.apple.com/de/app/monument-valley/id728293409).
- **2 need edition labels.** [Vampire Survivors](https://poncle.itch.io/vampire-survivors) describes its web version as a demo. [Monument Valley](https://store.steampowered.com/app/1927720) describes the Panoramic Edition. No confirmed unrelated game among readable listings.
- **18 other title matches.** These include prerelease pages. Only say [free to play](https://store.steampowered.com/app/570) or [play in the browser](https://www.nytimes.com/games/wordle/index.html) with direct evidence. Never infer absence from a missing link.

### Decision for the game page

The reader chose **B, a visible row of shop names**, from the three layouts on the game page in commit `51629791` on `prototype/w17-play`. Put reviewed links beside the platform information. Show matches for chosen platforms first, then sort alphabetically within each group. Keep the destination and any country or edition visible. When no shop is known, say so without claiming the game is unavailable.

[The first release](../../app/shops.server.ts) narrows the counts above. Steam needs a verified match with the same app id in its URL. For PlayStation, Xbox, GOG, itch.io, Epic and mobile, compare the product in the external id with the website. Nintendo has no external id here, so require a Switch release and an exact title slug in the product path. Leave out ambiguous products and Amazon listings. Of several verified Steam pages, take the one with most reviews. A match between two IGDB fields reduces mistakes but cannot prove a link still works. The game page makes no availability requests.
