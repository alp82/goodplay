# Goodplay game data sources

**First slice.** Use IGDB for the catalog, edition graph, user ratings, critic averages and similar games. Add Wikidata IDs and verified Steam links. Pilot Steam review totals separately. Seek IGDB’s commercial agreement before monetizing and clear Steam aggregation before shipping a blend. Start with attributed scores and links to reviews. No verified license here covers a combined feed of third-party review text.

**Later.** Test RAWG for missing mobile and indie games and MobyGames for retro releases and licensed criticism, subject to written clearance. Pursue direct critic deals if excerpts are essential.

**Never under the current terms.** No OpenCritic-powered aggregator, scraped Metacritic scores, copied review bodies or indirect imports that bypass source restrictions.

## Comparison

Research snapshot, 22 December 2026. **RAWG has the largest observed listing.** No source demonstrates complete coverage of unique PC, console, mobile and retro games. Counts mix games, variants, add-ons and unreleased entries differently. The estimates cover the first list pass, excluding image downloads, retries, indexing and separately fetched relations. Evidence and pricing follow.

| Source | Observed scope | Main value and gap | First pass at stated limits | Refresh |
|---|---:|---|---|---|
| [IGDB](https://www.igdb.com/about) | 394,678 games | Cross-platform including mobile and legacy systems, rich types and relationships | 790 pages at 500, 4/s ≈ 3 min 18 s. Partner CSV time depends on size | Daily dumps, webhooks, updated timestamps |
| [RAWG](https://rawg.io/games) | 901,935 site rows, API advertises 500k+ | Broadest listing, weaker edition and cover guarantees | At 20/page, 45,097 calls across 3 free monthly quotas or 1 Business quota | Updated range, reconcile removals |
| [Steam](https://store.steampowered.com/search/?category1=998&infinite=1&count=1) | 180,300 store search results | Steam PC ecosystem, useful app IDs, no general console/mobile catalog | At 50k/page ≈ 4 keyed calls within 100k/day, no verified requests/s | Last app ID and modification time |
| [MobyGames](https://www.mobygames.com/info/api/) | 342,753 site games | Cross-platform historical releases and covers, restrictive competition clause | At 10/page, 34,276 calls ≈ 9 h 31 min Bronze or 2 h 23 min Silver | Recent changes by age |
| [Wikidata](https://www.wikidata.org/wiki/Q7889) | 181,979 direct instances | Cross-platform ID bridge, sparse imagery and varying granularity | 104.4 GB compressed full dump ≈ 2 h 19 min transfer at assumed 100 Mbit/s plus local scan | Recent changes and dump reconciliation |

## Catalog, scores and permissions

These are product decisions based on published terms. An endpoint returning data establishes availability. Storage, display, excerpts, commercial use and derived scores each need their own basis. Counts of reviewed games are unknown unless specifically stated. Catalog totals and numbers of votes or articles cannot substitute for them.

### IGDB

- **Count and access.** The indexed [About page](https://www.igdb.com/about) reported “394678 Total games”. A direct request hit HTTP 403 with “Just a moment...” and stopped there. Treat this as a published snapshot. Verify with authenticated `POST /v4/games/count` before sizing production. [Authentication and limits](https://api-docs.igdb.com/#rate-limits) require a Twitch client ID and app token, 4 requests/s and at most 8 open requests. [Pagination](https://api-docs.igdb.com/#pagination) allows 500 rows/request. Scan by ascending ID above the previous last ID. Budget each related table separately as ceil(rows / 500) / 4 seconds at best. The table’s estimate assumes the published count equals API rows.
- **Model.** The [game schema](https://api-docs.igdb.com/#game) exposes `cover`, platforms, genres, themes, keywords, alternative names, `first_release_date`, platform/region-specific `release_dates` and `involved_companies` with roles. Preserve date precision. Use `game_type`, `parent_game`, `dlcs`, expansions, bundles, `version_parent` and `version_title`. Keep ports, remakes and remasters as related records. Keep covers by image ID with attribution and rights information.
- **Refresh.** [Partnership](https://api-docs.igdb.com/#partnership) includes “Automatic data dumps every 24 hours.” [List dumps](https://api-docs.igdb.com/#data-dumps) via `GET /v4/dumps`, then fetch each endpoint’s schema and CSV URL. Validate schema versions before swapping snapshots. No dump size or download speed confirmed. Between snapshots, overlap `updated_at` windows and deduplicate by ID and checksum. [Webhooks](https://api-docs.igdb.com/#webhooks) cover adds, updates and deletes. Delete payloads contain only the ID.
- **Terms.** [Getting started](https://api-docs.igdb.com/) says “free for non-commercial usage”. For commercial use, arrange the partnership at **partner@igdb.com**. The [FAQ](https://api-docs.igdb.com/#faq) says “The API is free for both non-commercial and commercial projects.” It prefers local storage and serving data to users, allows retention after partnership termination and expects visible, static IGDB attribution. Link that credit and each game’s supplied URL. No mandatory link format verified. The [Twitch developer agreement](https://legal.twitch.com/legal/developer-agreement) generally restricts copying unless authorized, rights-controlled or temporarily cached for 24 hours without further sharing. Get IGDB-specific storage, public score display, artwork and derivative rights reflected in writing. Do not extrapolate the FAQ to unrestricted redistribution.
- **Artworks and screenshots have the same terms as covers.** Read in the [documentation](https://api-docs.igdb.com/) on 23 December 2026. `artworks` (“Official artworks (resolution and aspect ratio may vary)”), `screenshots` (“Screenshots of games”) and `covers` (“The cover art of games”) are three endpoints of one API under one agreement, and all three point to the same [image server](https://api-docs.igdb.com/#images). None of them has a condition of its own. So what we may do with a cover we may do with the wide art: show it with IGDB’s visible, static credit, and store it. The FAQ answers “Am I allowed to store/cache the data locally?” with “Yes. In fact, we prefer if you store and serve the data to your end users.” What is open for covers stays open for all three: the pictures belong to the games’ publishers, IGDB says nothing about their rights, and the written confirmation above should name artworks and screenshots too.
- **A picture can go away.** “Images that are removed or replaced from IGDB.com exist for 30 days before they are removed.” So a page must look right when its picture doesn’t load.
- **Scores.** Use [game fields](https://api-docs.igdb.com/#game) `rating` and `rating_count` for IGDB users, `aggregated_rating` and `aggregated_rating_count` for external critics. Avoid `total_rating` when combining them because it already mixes both. No verified critic source breakdown, review excerpt grant or general review-body endpoint. Measure coverage separately using the count endpoint with `where rating_count > 0;` and `where aggregated_rating_count > 0;`, then intersect with eligible base games. No authenticated counts measured here.

### RAWG

- **Breadth.** A keyless GET of the public [All Games page](https://rawg.io/games) returned HTML containing `"games":{"count":901935,"next":2,"results":["g-grand-theft-auto-v",…`. That is a site listing count. The [API offering](https://rawg.io/apidocs) advertises 500,000+ games across 50 platforms including mobile. Neither figure establishes a count of unique base games or guarantees API parity.
- **Fields and refresh.** The [official schema](https://api.rawg.io/docs/?format=openapi) lists `/games` with `page`, `page_size`, an `updated` date range and `exclude_additions`. Revisit overlapping days and reconcile disappearances separately. Use platforms, release dates, genres, developer/publisher filters, tags for themes, descriptions and paid `suggested` for similarity. Treat `background_image` as landscape artwork unless checked. No dedicated box cover, theme taxonomy or edition hierarchy confirmed. Follow `additions`, `parent-games` and `game-series` separately. Inspect paid store links for Steam app URLs. A store ID identifies the store. Game detail includes `metacritic_url` and `metacritic_platforms`.
- **Import budget.** Every API request requires a key. At an assumed 20/page, 901,935 rows take 45,097 list calls, spanning three free monthly quotas (20k each) or one Business quota ($149/month, 50k). One detail call per game brings that to 947,032, or 48 free / 19 Business quota periods before relationships. Enterprise offers a downloadable file and 1M calls/month by quote. No confirmed maximum page size, deep pagination guarantee or per-second rate, so elapsed hours are unknown.
- **Rights and scores.** [Pricing](https://rawg.io/apidocs) says “Non-commercial projects only” for Free, while [API terms §8.2.1](https://rawg.io/tos_api) say “free for commercial use” within the request cap and 100k monthly active users or 500k monthly page views. Require written clarification before relying on free commercial access. Credit and actively link RAWG on each page using its data. Sections 4 and 6 restrict redistribution and copying beyond express grants. Confirm persistent storage and public score use in writing. RAWG advertises 1.1M ratings, with `rating`, `rating_top`, `ratings_count` and `reviews_text_count` in the schema. Distinct rated games unknown. No review excerpt grant or independent right to republish Metacritic established.

### MobyGames

- **Breadth and model.** The [API page](https://www.mobygames.com/info/api/) showed 342,753 games and 736,756 reviews site-wide. Distinct scored games unknown. New clients should use v2. The [v2 documentation](https://documenter.getpostman.com/view/39086103/2sAY55Zci2) and its [public collection](https://documenter.gw.postman.com/api/collections/39086103/2sAY55Zci2?segregateAuth=true&versionTag=latest) list covers, descriptions, platforms, release dates, developers, publishers and categorized genres. Useful for retro discovery. The older documentation illustrates narrative themes and settings, but check category continuity in v2. Add-ons are included. No reliable parent/edition field confirmed. Use the `steam_app_id` filter for candidate matches and preserve `game_id` and `moby_url`.
- **Import.** Page `/v2/games` by offset with explicit `include` fields, then poll `/v2/games/recent` with overlapping `age` in days. At the example limit of 10, 34,276 requests take about 9 h 31 min at 1/s, 2 h 23 min at 4/s or 1 h 11 min at 8/s, excluding assets and retries. The published v2 collection gives no numeric maximum. Avoid carrying over v1’s 100-row cap and hourly limits.
- **Access.** [Monthly plans and FAQ](https://www.mobygames.com/api/subscribe/) list Hobbyist ($9.99, 1/s, Moby Score) “For non-commercial use only”, with free non-commercial research access by application. Bronze ($99.99, 1/s) says “Commercial use allowed” and adds critic and player scores plus platform release companies. Silver ($499.99, 4/s) adds identifiers, aliases, groups and critic reviews. Gold (quote, 8/s) adds player reviews.
- **Launch condition.** The FAQ explicitly recommends server storage and requires “Data by MobyGames.com” wherever used. Link that credit and use the provided game URL. No repackaging, resale or claiming ownership. “Cannot compete directly with MobyGames” could exclude Goodplay even on paid plans. Get written approval for the product, attributed score display, blending and any excerpts before purchase. The [site terms](https://www.mobygames.com/info/terms/) restrict automation and content reuse outside authorized access.

### Steam

**Catalog.** [IStoreService/GetAppList](https://partner.steamgames.com/doc/webapi/IStoreService) requires any Web API key. Valve documents the partner host. A keyless GET against the [public API host](https://api.steampowered.com/IStoreService/GetAppList/v1/) returned **403** with `Forbidden … Please verify your <pre>key=</pre> parameter.` The [public store search](https://store.steampowered.com/search/?category1=998&infinite=1&count=1) returned 200 and `"total_count":180300,"start":0`. Region, visibility and search filters can alter that count. Use it only to size the list, never as the import route.

The default list is games. Request DLC separately with `include_dlc` and disable `include_games` for that pass. Use `max_results=50000` (default 10,000), advance `last_appid`, then poll `if_modified_since` against `last_modified`, which can include price changes. Reconcile vanished apps periodically. Four list calls would take about four seconds at a self-imposed 1/s. The list contract does not establish covers, OS/platform detail, genres, themes, release dates, companies, edition hierarchy or DLC parentage. Source those from IGDB. No verified time for a complete rich Steam metadata import.

**Reviews.** Valve [deprecated the storefront endpoint](https://partner.steamgames.com/doc/store/getreviews). The old Portal 2 request returned 302 to the store homepage. Use [IUserReviewsService/GetAppReviews](https://partner.steamgames.com/doc/webapi/IUserReviewsService) instead. A publisher key for that app raises the shared anonymous limit. Valve gives no numeric anonymous rate here, mentions up to ten minutes of caching and returns 429 when throttled. Back off and prioritize verified active games. The 100k/day general ceiling would already require two daily quotas for one call per estimated listing. No guarantee anonymous access can sustain that pace.

Keyless GET [sample](https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/?input_json=%7B%22appid%22%3A620%2C%22languages%22%3A%5B%22all%22%5D%2C%22num_per_page%22%3A1%7D) returned HTTP 200. Only `response.query_summary` is reproduced.

```json
{"num_reviews":1,"review_score":9,"review_score_desc":"Overwhelmingly Positive","total_positive":389286,"total_negative":5025,"total_reviews":394311}
```

- Request page one with all review types to get totals. Set `languages=["all"]` explicitly. The [default English sample](https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/?appid=620&num_per_page=1) returned 175,616. Both used the default Steam purchase filter. Preserve purchase, language and off-topic filters. The example is 98.73% positive. The 9 is a category code. One review on the page says nothing about total coverage.
- For authorized review retrieval, page by cursor in Recent or Updated order, maximum 100 reviews/page. Otherwise discard bodies and author data immediately. No verified count of Steam games with reviews. Count successful matched apps with nonzero totals separately from errors and unqueried apps. IGDB’s [popularity API](https://api-docs.igdb.com/#how-to-use-popularity-api) also lists Steam positive, negative and total reviews. Check filters, freshness and rights before using it. Never count that signal twice.
- [Steam Web API terms §§1–4, 11](https://steamcommunity.com/dev/apiterms) say “Valve makes the Steam Web API available free” and allow distribution to “end users for their personal use” via the identified application. Limit 100,000 calls/day. Present data as supplied with required disclaimers and clear provenance. Links to Valve are licensed and must not use nofollow. Link the [game page](https://store.steampowered.com/app/620/) beside its score. Observe privacy, user request, storage disclosure and country requirements for user data. Termination provisions address deletion. No clear separate commercial fee, blanket archive right, excerpt license or approval to transform data into a paid aggregate found. Clarify anonymous application identification, aggregate retention and blending with Valve before launch.

### Wikidata

The [video game property guide](https://www.wikidata.org/wiki/Wikidata:WikiProject_Video_games/Properties) lists platform P400, genre P136, developer P178, publisher P123, publication date P577, expansion of P8646 and image P18. Read qualifiers for region and platform. Check [main subject P921](https://www.wikidata.org/wiki/Property:P921) for themes and [edition of P629](https://www.wikidata.org/wiki/Property:P629) for versions where present. Images may be screenshots, logos or absent. Check the [file license](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) separately. No dependable cover or complete edition tree.

A keyless [WDQS](https://query.wikidata.org/) GET returned HTTP 200 and `"value":"181979"` for this query. It excludes subclass-only items and can include variants. A wider cross-source count timed out locally after 25 seconds. No overlap percentage inferred.

```sparql
SELECT (COUNT(?g) AS ?n) WHERE { ?g wdt:P31 wd:Q7889 }
```

[Data access](https://www.wikidata.org/wiki/Wikidata:Data_access) describes structured data as CC0, “No rights reserved”. Free commercial and non-commercial storage, display and linking are possible. Keep provenance voluntarily. Linked review text and images have separate rights. Use [entity dumps](https://dumps.wikimedia.org/wikidatawiki/entities/) for bulk work. The directory listed `latest-all.json.bz2` at 104,412,760,500 bytes dated 15 December 2026. Transfer seconds ≈ bytes × 8 / effective bits per second. No fixed transfer rate verified. Stream-filter locally and consume Recent Changes, including redirects and deletions. [Query limits](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual#Query_limits) include 60 seconds/query, 60 processing seconds per client per minute and 30 errors/minute. Send a descriptive user agent and honor Retry-After.

**What Wikidata adds to the catalog.** Measured on 23 December 2026 against all 193,769 items that are a video game or carry an IGDB id, and 355,991 listed games. "Known" games are the 13,857 with ten or more votes.

| Part | What it adds | Taken |
|---|---|---|
| Matches by id | 156,526 items are one of our games: 121,365 by the IGDB and the Steam id, 34,259 by the IGDB id, 902 by the Steam id. That covers 42% of the listed games and 93% of the known ones | Yes |
| Names | About 121,000 names to search, for some 38,900 games, 10,200 of them known. Most are Hindi, English, Chinese, Japanese and Arabic | Yes |
| Links | 58,909 listed games get at least one, 10,300 of them known | Yes |
| Main subject | Stated for 696 items, 0.4% | No |
| Series | 12,627 games have one, and IGDB lacks it for 1,174 of them, 105 known | No |
| Games IGDB doesn't have | 24,650 items share no id with us and have a name we don't know | Counted only |

Links are only added when the page has none to that site. The number of games counts all listed ones. The shares in the last two rows come from the first 30,600 matched games. "Still there" says how many of 60 added links opened for a program, or of 15 in the last two rows.

| Site | Games that gain it | Still there | Taken |
|---|---:|---|---|
| PCGamingWiki | 44,067 | Refuses programs. A smaller sample opened | Yes |
| Wikipedia, 14 languages | 15,413 | 60 | Yes |
| Humble Store | 3,956 | 58 | Yes |
| Official website | 3,090 | 39, and 4 more refused or failed | Yes |
| StrategyWiki | 3,083 | Refuses programs. A smaller sample opened | Yes |
| itch.io | 2,595 | 25 of the 31 it answered for | Yes |
| Fandom | 2,428 | Refuses programs | Yes, without its general wikis |
| Google Play | 1,161 | 27 | No |
| App Store, PlayStation, Microsoft, Nintendo | 0.2% to 1.9% of games each | 6, 6, 6 and 10 of 15 | No |
| GOG, Epic | 0.1% of games each | GOG 15 of 15, Epic refuses programs | No |

- **The ids are reliable when both agree.** Of 50 random matches, 49 were right and one was the re-release of the game. The mistakes gather where only one id leads to a game, no name is shared and the years are more than one apart. Those 107 stay proposals.
- **Name and year alone** would propose 3,305 more items. They wait for a person.
- **The missing games** are mostly small. 8,809 have a Steam page we don't know, 7,753 have an article in one of the 14 Wikipedias, and 1,590 have one in English. 5,346 came out in the 2020s, and 13,413 have no year. In a sample of 500, 88% were plain video games and 5% were pachinko or pachislot machines. Examples are Da Capo (2002), Grow a Garden (2025) and Tokimeki Memorial Online (2006).
- **The query service is enough, no dump is needed.** Listing the versions of all items takes about two minutes, reading 500 items 1 to 3 seconds. It needs `hint:Query hint:optimizer "None"`, without which the same question runs into the time limit. Its servers don't all have the same state: 14 of 194,000 items came in an older version than listed.

### OpenCritic

**Exclude under standard terms, including for a free prototype.** [OpenCritic’s API terms §2 and plans on RapidAPI](https://rapidapi.com/opencritic-opencritic-default/api/opencritic-api/pricing) say “Do not use OpenCritic's data to build another game or review aggregator.” They also prohibit serving the data through our own API. A combined Goodplay score would need a separate written deal. [Owner Valnet describes a free API](https://insights.valnetinc.com/en/building-for-the-future-of-gaming-media/) and partners showing scores and snippets. Those examples establish a partnership route but give Goodplay no excerpt rights.

- One unauthenticated GET of the pricing page returned HTTP 200. Its HTML includes the provider’s `termsOfService` and visible `billingPlans`. BASIC is free with 200 requests and 25 searches/day at 4 requests/s. ULTRA lists 19/month with 2,000 requests and 4,000 searches/day at 20/s. Searches also fall under the all-endpoint cap. MEGA lists 50/month with unlimited monthly volume at 100/s. Currency was null in the page data. Monetization or app-store publication requires MEGA, with app-description credit for store listings.
- For eligible products, §§1–4 require nearby do-follow links to relevant pages wherever data appears. The Top Critic Average needs a game-page link and OpenCritic name or full logo beside it. Access is revocable. Delete all acquired data within 60 days of a demand. No unconditional archival right confirmed.
- [Valnet dates the service to 2015](https://www.valnetinc.com/en/opencritic). No verified count of scored games or guaranteed IGDB join. [Wikidata P2864](https://www.wikidata.org/wiki/Property:P2864) supplies numeric OpenCritic IDs for some games.

### Metacritic

- The [Metascore](https://metacritichelp.zendesk.com/hc/en-us/articles/14478499933079-How-do-you-compute-METASCORES) weights critic reviews on a 0–100 scale. The [User Score](https://metacritichelp.zendesk.com/hc/en-us/articles/14482674768791-Are-user-votes-included-in-the-METASCORE-calculations) averages visitor votes separately. Preserve platform and edition where known. [Wikidata P1712](https://www.wikidata.org/wiki/Wikidata:WikiProject_Video_games/Properties/identifiers) can contain paths like `game/pc/team-fortress-classic`. Treat old paths as candidates, never derive them from titles.
- [Metacritic says](https://metacritichelp.zendesk.com/hc/en-us/articles/14483031458967-How-do-you-determine-what-games-to-include-on-the-site) “We cover virtually every new game released in the United States and other English-speaking territories.” Neither scored-game count was verified. [Early Access](https://metacritichelp.zendesk.com/hc/en-us/articles/22278444453527-Why-are-Early-Access-reviews-not-scored-Why-can-t-I-submit-a-user-review-for-a-game-in-Early-Access) reviews do not contribute to final scores and user ratings wait for full release.
- The web reader reported robots.txt blocks for [Metacritic](https://www.metacritic.com/) and [Fandom](https://www.fandom.com/terms-of-use). [Official support](https://metacritichelp.zendesk.com/hc/en-us) provides methodology. I could not verify a public official API, pricing, quotas or quote reuse terms for either score. Free and commercial rights to store data, show scores, reproduce critic or user excerpts and deep-link remain unconfirmed. Keep both feeds disabled pending licensing, including scores supplied indirectly.

## Matching and score assembly

1. **Keep three levels.** Give Goodplay its own game ID. Attach edition or add-on records and platform/region releases. Store source, external identifier as text, scope, URL, evidence, confidence, decision and last verification separately. Allow multiple candidates in both directions. Keep a merge history so an incorrect match can be undone.
2. **Prefer an explicit cross-reference.** Resolve IGDB `external_games` through [External Game](https://api-docs.igdb.com/#external-game) and [External Game Source](https://api-docs.igdb.com/#external-game-source). Look up Steam by source name, take `uid` as the decimal app ID, check platform and game kind, and corroborate against the store URL. The old `category=1` for Steam is deprecated. Do not equate category numbers with current source IDs. Steam package and bundle IDs live in different namespaces. A MobyGames Steam filter or a RAWG store URL containing `/app/<id>` can corroborate an app.
3. **Bridge gaps with Wikidata.** Use the [game identifier directory](https://www.wikidata.org/wiki/Wikidata:WikiProject_Video_games/Identifiers/simple). Look for Steam P1733, IGDB numeric [P9043](https://www.wikidata.org/wiki/Property:P9043) or slug P5794, MobyGames numeric P11688 or former slug P1933, RAWG P9968, OpenCritic P2864 and Metacritic game slug P12054 or numeric P12078. Preserve legacy P1712 separately. No universal crosswalk or guaranteed direct IGDB-to-critic ID was established.
4. **Review conflicts.** A keyless [Portal 2 entity fetch](https://www.wikidata.org/wiki/Special:EntityData/Q279446.json) yielded these selected claim values, flattened. Missing claims mean unknown. Two MobyGames IDs require disambiguation before assigning a score.

```json
{"P1733":["620"],"P5794":["portal-2"],"P9043":[],"P9968":["portal-2"],"P11688":["51233","53417"],"P12054":["portal-2"],"P2864":[]}
```

5. **Use title and year only to propose matches.** Normalize Unicode and punctuation across aliases, retaining numerals and edition markers. Compare developers, platform-specific dates, region and type. Reboots reuse titles, regional launches cross years, ports arrive late and deluxe editions share the original’s year. Never attach a console review to a PC port by title alone. Queue uncertain matches and cache rejections with reasons and a recheck date.

Adapt the source separation and rejected-match history in GoodWatch’s `README.md`, `CONTEXT.md` and `docs/critic-scores.md`. Keep one observation per source, audience, game or release, filter set and timestamp. Record raw value, scale, vote count, canonical URL, display permission and expiry. Keep missing values null. Suppress stale or disputed observations and recompute after corrections.

For the first authorized blend, separate player and critic signals. Steam’s positive fraction measures approval, while IGDB averages ratings. Calibrate each against its own distribution on matched titles, shrink low-count results toward the source mean, then average eligible player signals with equal source weights as a starting hypothesis. Keep the critic result alongside. Show raw source values and counts, label single-source results and avoid mixing overlapping critic aggregates. Leave the composite off until rights, sample size and calibration are checked. Link out for review reading.

## Similar games without member history

- Seed candidates from IGDB [similar_games and metadata](https://api-docs.igdb.com/#game). Add games sharing keywords, themes, genres, modes, player perspectives, series or developer. Build an inverted index so games without precomputed neighbors still work.
- Rank by weighted overlap, giving rare keywords more weight than broad genres. Boost an explicit IGDB neighbor. Filter by requested platform and release status, collapse editions, omit the seed and unrelated DLC, and limit repeated franchises. Explain each result with shared traits.
- Later, if permitted, embed IGDB `summary` or licensed RAWG/MobyGames descriptions for semantic candidates. Avoid spoiler-heavy storylines and review text. Check processing, retention and third-party transfer rights first. Validate against metadata-only neighbors using a hand-reviewed sample spanning mobile, retro, console and PC. Track empty lists, duplicates and relevant results in the top ten.

## Open questions

- Will IGDB confirm persistent local storage, cover serving, critic attribution, derived scores and description embeddings for Goodplay in the commercial agreement? Which critics feed its aggregate?
- Will Valve approve the intended commercial display, retention and transformation of anonymous summaries? What sustained quota applies across unrelated apps?
- Can MobyGames authorize this discovery product and specific excerpts? Can RAWG clarify its conflicting free terms, bulk rights and maximum page size? Are direct critic licenses available?
- With authorized snapshots, how many unique base games, covers, dated releases and nonzero scores remain by platform family and decade? Measure unmatched IDs and false merges on a stratified sample before paying for enrichment. Benchmark the full joined import separately from the list pass.
