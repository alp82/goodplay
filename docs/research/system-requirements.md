# Will it run on my computer?

**Yes for finding less demanding games. No for three promises about speed.** Start with [the computer trait](#how-often-the-fingerprint-agrees) as a hint and a link to the publisher. Ask Valve about [the bulk call](#what-steam-has) before collecting anything. For an exact comparison I'd try a few games with published frame rates and a small checked table of parts. Always keep “unknown”.

| Way | What the visitor supplies | What we can say |
|---|---|---|
| Rough | Any computer, old laptop, average PC or strong gaming PC | A guess for [13,484 of 195,755 Windows games](#what-we-counted), including 8,641 of the 10,045 known games. Good for ordering suggestions. Don't hide everything else. |
| Fixed device | Deck, Machine or Frame, and for Frame whether playing standalone | [Valve's rating](#one-computer-we-know) for that device. Coverage here unclear. |
| Exact parts | OS and version, desktop or laptop, CPU and GPU models, video memory, RAM, free space and drive type. For speed also resolution, settings and desired frames a second. Check headset and graphics features where needed. | Compare with stated requirements. Only predict speed where there is [evidence at those settings](#what-we-could-promise). |

[Our sample](#what-we-counted) puts a CPU, GPU and RAM at both levels within reach for roughly 2,600 of 8,309 known Windows games with Steam ids and 33,000 of 136,307 less-known ones. That's 66 of 210 and 12 of 50 applied separately. The second estimate is particularly uncertain. Reject RAM below 128 MB as suspect and those 12 become 10, or about 27,000 games. Both are counts of readable fields before checking parts, rights or performance. I wouldn't promise all three verdicts for any of them from those fields alone.

## What we counted

26 December 2026. One read-only snapshot for the sample. [Listed games](../../core/catalog/rebuild.ts), Windows in `catalog.platform_ids` (6), one direct verified numeric Steam id per game (lowest if several). No borrowing another edition's id. Within each group sorted by `md5('gp2612:' || game_id)`, first 210 and 50 respectively. These are two samples with different sampling fractions. Don't project the pooled percentage.

| Popularity | Windows games | With Steam | With a computer fingerprint | With both |
|---|---:|---:|---:|---:|
| 10 or more | 10,045 | 8,309 | 8,641 | 7,203 |
| Below 10 | 185,710 | 136,307 | 4,843 | 4,067 |

One [store request](https://store.steampowered.com/api/appdetails?appids=1030300&cc=us&l=english) per game, English, US, no sign-in, one at a time at least 2.1 seconds apart. Kept only the three requirements fields. Missing answers count against coverage. Removed tags, headings, the 64-bit boilerplate and simple TBA/TBD placeholders. Even a single remaining field counts as content. The second test is stricter. In labelled fields look for at least one model-shaped name (Core i plus number, Ryzen plus number, FX, Core 2 E/Q or Phenom II X, GeForce, Radeon, Intel HD, UHD, Arc and similar prefixes with digits) and a number in MB or GB of system memory. Ignore clock speeds alone and explicit series. Keep suffixes. No checking whether the part exists.

| What we could read | Known, of 210 | Less known, of 50 |
|---|---:|---:|
| Minimum with content | 208 (99%) | 49 (98%) |
| Recommendation with content | 142 (68%) | 26 (52%) |
| Minimum GPU | 117 (56%) | 29 (58%) |
| Minimum CPU | 78 (37%) | 18 (36%) |
| Minimum RAM amount | 196 (93%) | 45 (90%) |
| All three at minimum | 76 (36%) | 17 (34%) |
| All three at both levels | 66 (31%) | 12 (24%) |
| Minimum present but too vague or incomplete for all three | 132 (63%) | 32 (64%) |
| None of the three, including missing answers | 14 (7%) | 3 (6%) |

All 260 requests returned HTTP 200. Only 78 Mac and 50 Linux minima passed the content test. Two recommendations gave only Windows 10 and one suggested a controller. Require at least one separately labelled processor, graphics or memory field instead and the recommendation counts fall to 136 and 25. This also loses four combined Graphics/CPU fields.

[ProtonDB's 1 November 2026 archive](https://github.com/bdefore/protondb-data/tree/master/reports) had 400,906 reports across 41,068 distinct Steam app records. Counting by `app.steam.appId` alone, 188 of 210 and 6 of 50 had a report. Only 98 and zero had ten. No text or user details needed.

### Fifty read by hand

First 25 in each group, interleaved. I checked the minimum fields and whether the recommendation contained anything. One unavailable game, [Planetary Annihilation](https://store.steampowered.com/api/appdetails?appids=233250). No disagreement on block presence. On the other 49, counting a recognisable family with a model number as a name, I found these problems.

- Two CPU hits I'd reject as families. [Koikatsu Party](https://store.steampowered.com/api/appdetails?appids=1073440) says “i3-4000 Serise”. [ZCrew](https://store.steampowered.com/api/appdetails?appids=1386650) gives Skylake i3 or FX-6000. Neither pins down a processor. No missed whole CPU or GPU field that I could read as a named model. That is a check on presence only.
- At least two lost alternatives. [Bad Magpie](https://store.steampowered.com/api/appdetails?appids=4278970) spells Ryzen “Rizen”. [Merchants of Kaidan](https://store.steampowered.com/api/appdetails?appids=294020) gives HD2600/3600. The parser drops the second half. [Into the Core](https://store.steampowered.com/api/appdetails?appids=1081160) says GeForce 960 without the product line. Don't silently turn that into a specific desktop card.
- Three correctly read but suspect quantities. [Stress Ball](https://store.steampowered.com/api/appdetails?appids=2572100), [Volotic](https://store.steampowered.com/api/appdetails?appids=807570) and [The List](https://store.steampowered.com/api/appdetails?appids=1586820) each say 4 MB RAM. Never silently change that to GB. [Open Country](https://store.steampowered.com/api/appdetails?appids=1192010) illustrates a recommendation with only the 64-bit line.

## How often the fingerprint agrees

[The four answers](../../verify/traits.json) are judgments. There is no measured frame rate to grade them against. In [the sample](#what-we-counted) 175 known games and just one less-known game had an answer. Two deliberately simple checks, pooled. Leave out missing RAM and anything below 128 MB to avoid obvious unit trouble. The cutoffs are mine.

| Fingerprint | Minimum up to 2 GB | Over 2 to 4 | Over 4 to 8 | Over 8 |
|---|---:|---:|---:|---:|
| any | 34 | 5 | 2 | 0 |
| old_laptop | 17 | 14 | 2 | 1 |
| average | 10 | 26 | 38 | 4 |
| strong | 0 | 0 | 5 | 2 |

- **RAM alone.** Read the columns as the same four classes in order. 88 of 160 agree (55%). Split after old laptop and 119 agree (74%). Of the 75 called easy, five ask for more than 4 GB.
- **Also require a GPU name.** Keep those bands but require at least average if the graphics line mentions none of Intel, UHD or integrated. This assumes a separate card is too much to ask of an old laptop. 65 of 92 agree (71%), 74 on the two-way split (80%). But **16 of the 20 called easy fail that check**. Calling everything average already gets 64 of 92 right on four classes. The subset favours games specifying a card. Neither check measures playability.
- [Diceomancer](https://store.steampowered.com/api/appdetails?appids=2501600) gets old laptop despite a 16 GB minimum and GTX 1050 or RX 560. [Loretta](https://store.steampowered.com/api/appdetails?appids=1592540) gets any despite specifying a GTX 550 Ti. [Noel](https://store.steampowered.com/api/appdetails?appids=850000) gets any despite 8 GB. All three are bad promises to somebody with a 2 GB laptop. In the other direction, [Magicka 2](https://store.steampowered.com/api/appdetails?appids=238370) gets average despite 2 GB. Its graphics line shows why RAM alone can be wrong.

## What Steam has

- **One at a time.** [Stardew Valley](https://store.steampowered.com/api/appdetails?appids=413150&cc=us&l=english) gave 2 GHz, 2 GB RAM, 256 MB video memory and shader model 3.0 or better in a separate check on the same day. No CPU or card model. In [our sample](#what-we-counted), `appdetails` needed no key. Inside `data`, look for `pc_requirements`, `mac_requirements` and `linux_requirements`. Each can give `minimum` and `recommended` as HTML. Allow absent values, empty arrays and empty lists. Asking for just `requirements` with `filters` gave empty data on [Silksong](https://store.steampowered.com/api/appdetails?appids=1030300&filters=requirements&l=english) on 26 December. Small to fetch, considerable work to read. At two seconds each even the known games take over four and a half hours per pass. No requirement change date there.
- **Several at once, in the schema.** Valve's [Steam client messages](https://github.com/SteamDatabase/Protobufs/blob/master/steam/steammessages_storebrowse.steamclient.proto) (extracted source mirrored by SteamDB) say yes. `IStoreBrowseService/GetItems` takes repeated `ids`, a context and `data_request`. Set `include_extra_details` for `store_items[].extra_details.system_requirements.platforms[]`. Windows is 1, Mac 2, Linux 3 and Android 4. Each has minimum and recommended, 64-bit and Apple silicon flags. Memory and storage have separate amount and unit strings. OS, processor, graphics, DirectX, sound, VR and notes are strings. Allow `legacy_bbcode`. This saves HTML work, still leaves “2 GHz”. Discard everything else immediately, including unrelated review fields. No need for reviews.
- **What we could check.** [Robots](https://api.steampowered.com/robots.txt) disallows the API host. No live bulk test. Public access to those fields, key, batch size, completeness, update lag and throttling all unclear. I found neither call in Valve's [reference](https://partner.steamgames.com/doc/webapi). The documented [GetAppList](https://partner.steamgames.com/doc/webapi/IStoreService) gives ids and change hints, no requirements or guarantee that a requirements edit advances the hint.
- **Permission first.** The [Web API terms, §§1–3 and termination](https://steamcommunity.com/dev/apiterms) tie the grant to the documentation and registered application. They contemplate storage with disclosure, personal use by end users, disclaimers, links, 100,000 calls a day and deletion on termination. Coverage of either call, permission to retain and show these publishers' words and permission to derive a verdict are **unclear**. Don't spend that quota on the assumption it applies. The [subscriber agreement §4.C](https://store.steampowered.com/agreement/#4) restricts automation. A public response is no grant to collect the catalog. Ask Valve for a permitted feed, what to keep, how to credit it and how to hear of corrections.

### One computer we know

`include_platforms` asks for the four fields below. The [field types](https://github.com/SteamDatabase/Protobufs/blob/master/steam/steammessages_storebrowse.steamclient.proto) and [numbered enums](https://github.com/SteamDatabase/Protobufs/blob/master/steam/enums.proto#L335-L353) matter. Three share one scale. In Valve's [review](https://partner.steamgames.com/doc/steamhardware/compat), 0 Unknown means review incomplete, 1 Unsupported means it doesn't work on that device, 2 Playable means it works but might need manual steps, 3 Verified means it passes all checks out of the box. Even bringing up a keyboard can cost the last step.

| Field | What the test says about speed |
|---|---|
| `steam_deck_compat_category` | [Verified](https://partner.steamgames.com/doc/steamhardware/compat) calls for 30 fps at 800p by default. |
| `steam_machine_compat_category` | [Verified](https://partner.steamgames.com/doc/steamhardware/compat) calls for 30 fps at 1080p. Valve carries Deck Verified over to Machine. Don't count two independent tests. |
| `steam_frame_compat_category` | [Standalone](https://partner.steamgames.com/doc/steamhardware/steamframe/compat), without streaming. Verified calls for at least 30 fps at 1280 × 720 in 2D and 72 fps at 1728 × 1728 in VR during normal play. Playable can mean turning down settings to get there. |
| `steam_os_compat_category` | [Separate enum](https://github.com/SteamDatabase/Protobufs/blob/master/steam/enums.proto#L335-L339). 0 Unknown, 1 Unsupported, 2 Compatible. No 3. This covers other SteamOS devices. Compatible indicates OS compatibility. The precise software checks are unclear. No speed promise for a particular PC. |

Better still for a Deck owner, [Valve's 9 November announcement](https://steamcommunity.com/app/593110/allnews/?l=english) describes actual averages and frame rate histograms. Default frame limits only, 60 for LCD and 90 for OLED. Players can change in-game settings. A good reason to link to Steam. Coverage, a licensed export and how often the figures change are unclear.

## Where else to look

[Our counts](#what-we-counted) for the other shops and Wikidata are Windows games with an external id, even unchecked. An upper bound for joining directly, no evidence of a filled-in field. I found no guaranteed refresh interval for any game's requirements. **Unclear** means we lack a sentence covering the use. Don't import on that basis.

| Source | What we could get | May we, and at what cost |
|---|---|---|
| [PCGamingWiki](https://www.pcgamingwiki.com/wiki/Template:System_requirements) | Best second look. Editors separate OS, CPU, RAM, GPU, drive and notes into minimum, recommended and even alternative columns. Still words. Coverage unclear. | [API](https://www.pcgamingwiki.com/wiki/API) 60 requests a minute. Cargo queries need an account and bot password. No account made. [CC BY-NC-SA unless excepted](https://www.pcgamingwiki.com/wiki/PCGamingWiki:Copyrights) allows noncommercial copies and adaptations with credit and share alike. Scope for copied publisher text and a combined verdict database unclear. Medium effort. Ask for a requirements-only export. |
| [RAWG schema](https://api.rawg.io/docs/?format=openapi) | Game platforms have `requirements.minimum` and `recommended` strings. Source per value, independence from Steam and coverage unclear. | [Key required](https://api.rawg.io/docs/), [20,000 calls a month on free, audience caps and backlinks](https://rawg.io/tos_api). [No redistribution](https://rawg.io/apidocs). Display under plan, keeping a permanent copy and deriving labels unclear. Medium effort. |
| [ProtonDB](https://github.com/bdefore/protondb-data) | Linux play reports by Steam app id, timestamp, responses and system info including CPU, GPU, driver, RAM, OS and kernel. [November export](#what-we-counted) below. No comparable Windows minimum. | [ODbL](https://opendatacommons.org/licenses/odbl/1-0/) and [DbCL](https://opendatacommons.org/licenses/dbcl/1-0/). Can keep, show and derive with credit and database share alike where applicable. Keep separate. One archive per snapshot, no per-game calls. High effort to separate builds and settings. |
| [Wikidata](https://www.wikidata.org/wiki/Property:P306) | 118,742 ids. OS as an item. I found no dependable pair of hardware profiles. | [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) permits all three. [Query budget](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual#Query_limits) 60 compute seconds a minute. Small for ids, poor return on further work. |
| [IGDB](https://api-docs.igdb.com/#game) | Platform ids, no per-game CPU, GPU or RAM fields found in the documented game schema. | [Existing agreement and limits](game-data-sources.md#igdb). Twitch credentials, four requests a second, eight in flight. Storage and credited noncommercial display covered, hardware verdict unclear. No extra call worth making. |
| [GOG](https://www.gog.com/en/game/cyberpunk_2077) | 6,531 ids. Store text in two columns, including DirectX and drive type. This listing says Windows 11 where [CD Projekt](https://support.cdprojektred.com/en/cyberpunk/pc/sp-technical/issue/1556/cyberpunk-2077-system-requirements) says 10. Keep the edition and shop. | [Agreement](https://support.gog.com/hc/en-us/articles/212632089-GOG-User-Agreement). Ask for a feed. |
| [Epic](https://store.epicgames.com/en-US/p/alan-wake-2) | 5,418 ids. OS, processor, memory and graphics by platform and level. [Publishers enter them](https://dev.epicgames.com/docs/epic-games-store/store-presence/store-config). | [General terms exclude the store](https://legal.epicgames.com/epicgames/tos). [Store software licence](https://legal.epicgames.com/store/eula) doesn't settle listing data. |
| [Microsoft](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msi/system-requirements) | 7,609 ids. Optional required and recommended hardware in MSI/EXE submissions, including DirectX, dedicated GPU memory, processor and graphics. Doesn't establish availability for Xbox PC titles. | [Store terms](https://www.microsoft.com/en-us/store/b/terms-of-sale). A publisher form gives us no read access. |

For the last three, public bulk method, quota, storage, display and derivation all unclear. High effort for three more sets of names. Link out. Never take critic aggregates, including ones bundled into a response, from any of these sources.

## Which card or processor is faster

A name is the first half of the work. The other is what somebody measured. These are spot checks on names in the sample on 26 December 2026. A hit means I found the model in the source. It may have no result for the game. A blank in a search says little about the rest of the database.

| Source | What it compares | What we can use |
|---|---|---|
| [Blender Open Data](https://opendata.blender.org/benchmarks/query/?group_by=device_name) | CPU and GPU separately. [Cycles samples per minute](https://opendata.blender.org/about/) across rendering scenes. No game. | The [daily archive](https://opendata.blender.org/download/) says “The data in this archive is licensed under the CC0 - Creative Commons Zero license.” Storing, showing and deriving are fine. [Robots](https://opendata.blender.org/robots.txt) excludes snapshots, so no download here. |
| [PassMark](https://www.passmark.com/services/market-analysis.php) | Over 6,300 CPU models and 3,000 graphics cards. Daily averages of submitted tests. No frame rate for a given game. | Permission. It distinguishes background use from displaying a score, refuses sites mainly republishing benchmarks, and requires a subscription even for republication from its public charts. Ask about derived labels. |
| [UL, makers of 3DMark](https://support.benchmarks.ul.com/support/solutions/articles/44002125238) | Closest to our question. UL estimates frame rates from benchmarks and its own game tests. The [customer API](https://support.benchmarks.ul.com/support/solutions/articles/44002238427-api-documentation) covers over 50 games, with settings, resolution, desktop, notebook and Max-Q apart. | Contract, signed requests. Ask for the two model lists and rights to cache estimates and show verdicts locally. Don't send a visitor's hardware to the service. |
| [TechPowerUp](https://www.techpowerup.com/database-licensing/) | Desktop and mobile CPU specifications and a GPU index based on its own gaming benchmarks. | Free research subset without a key, licence for full JSON access. Reuse here unclear. The licensing page was available in search only. Overlap unknown. |
| [dbgpu](https://github.com/painebenjamin/dbgpu) | Over 2,000 GPUs from TechPowerUp. Memory, API support and floating-point operations per second. No game test. | MIT on the project. Rights to the underlying data unclear. [PyPI](https://pypi.org/project/dbgpu/) returned a browser challenge, so overlap unknown. |
| [detect-gpu](https://github.com/pmndrs/detect-gpu) | All four graphics names in the [6.0.36 package](https://registry.npmjs.org/@pmndrs/detect-gpu/-/detect-gpu-6.0.36.tgz). 1,998 distinct strings in the desktop files. At 1920 × 1080 the GTX 660 and GTX 1050 Ti tie, with the mobile 1050 Ti ahead of both. I wouldn't rank games by that. | MIT on the project. Its authors say GFXBench data stopped updating in December 2025. Rights to reuse that data unclear. |
| [PCI ID Project](https://pci-ids.ucw.cz/v2.2/pci.ids) | Device names, including mobile variants. Even the GTX 1060 has separate entries for 3, 5 and 6 GB. No speed. | BSD three-clause or GPL 2 or later on the file. Keep the notices. |
| [Wikidata](https://www.wikidata.org/wiki/Q65582574) | One of seven confirmed by name, the Ryzen 3 1200. Useful for identity. No comparable game results there. | [CC0](https://www.wikidata.org/wiki/Wikidata:Licensing) on structured data. |
| Wikipedia | [Nvidia](https://en.wikipedia.org/wiki/List_of_Nvidia_desktop_graphics_processing_units), [Intel](https://en.wikipedia.org/wiki/List_of_Intel_processors) and [AMD](https://en.wikipedia.org/wiki/List_of_AMD_Ryzen_processors) lists together with the [600 series](https://en.wikipedia.org/wiki/GeForce_600_series) name all seven. Models, clocks and variants. No common game test. | [Terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use) distinguish facts from text. Take individual facts. Credit and share alike for adapted text under CC BY-SA 4.0. |

I looked for these seven from the first games sampled. PassMark had all seven. Its own entries are [GTX 560 Ti and 660](https://www.videocardbenchmark.net/compare/18vs2152/GeForce-GTX-560-Ti-vs-GeForce-GTX-660), [GTX 1050 Ti](https://www.videocardbenchmark.net/gpu.php?gpu=GeForce+GTX+1050+Ti&id=3595), [Intel HD 3000](https://www.videocardbenchmark.net/gpu.php?gpu=Intel+HD+3000&id=26), [i3-3240](https://www.cpubenchmark.net/cpu.php?id=765), [i5-2500K](https://www.cpubenchmark.net/cpu.php?cpu=2500k) and [Ryzen 3 1200](https://www.cpubenchmark.net/cpu.php?cpu=AMD+Ryzen+3+1200&id=3029).

The public UL results also had all seven, across different tests and years ([560 Ti](https://www.3dmark.com/3dm06/15581421), [660](https://www.3dmark.com/3dm06/17052264), [1050 Ti](https://www.3dmark.com/pcm10eb/70863), [HD 3000 and i5](https://www.3dmark.com/3dm06/15814639), [i3](https://www.3dmark.com/fs/31530246), [Ryzen](https://www.3dmark.com/pcm10b/1639314)). Coverage in UL's game estimates is unclear. In indexed Blender results I could only confirm a [1050 Ti Max-Q](https://opendata.blender.org/devices/NVIDIA%20GeForce%20GTX%201050%20Ti%20with%20Max-Q%20Design/), which I wouldn't count as the desktop model. Archive coverage unclear.

One way to make a small table by hand is to keep the rows tied to a game. These are three of [Riot's targets for Valorant](https://playvalorant.com/en-us/specs/), with one choice from each column.

| Frames a second | Processor | Graphics |
|---|---|---|
| 30 | Core i3-540 | Intel HD 4000 |
| 60 | Ryzen 3 1200 | GeForce GT 730 |
| 144 or more | Core i5-9400F | GeForce GTX 1050 Ti |

Keep an integrated chip separate, and give mobile variants their own rows. Even the [RTX 4060 Laptop GPU](https://www.nvidia.com/en-au/geforce/laptops/compare/) spans 35 to 115 W. Leave a comparison open where the range crosses a boundary. Never carry the frame rates from one game to the next.

For processors, [Microsoft's Intel](https://learn.microsoft.com/en-us/windows-hardware/design/minimum/supported/windows-10-21h2-supported-intel-processors) and [AMD](https://learn.microsoft.com/en-us/windows-hardware/design/minimum/supported/windows-10-21h2-supported-amd-processors) lists include laptop processors. They describe support for Windows 10 21H2. No ranking. [Terms](https://learn.microsoft.com/legal/termsofuse) restrict reuse beyond personal noncommercial use by default.

### How small could a table be?

In [the sample](#what-we-counted), counting all alternatives, the same patterns with spaces and hyphens removed, HD Graphics shortened to HD and AMD HD and ATI HD grouped with Radeon HD gave 129 distinct graphics strings. Matching the same way against the PCI list dated 25 December found 105, against detect-gpu 98. At least one hit for 140 and 136 games respectively. The two Microsoft lists above matched 42 of 85 distinct CPU strings. These are spelling matches. A shared prefix can hide different chips.

**90% of all 260 games is impossible** from the parsed minimum GPU names alone. Only 146 have one. Keep just the first recognised choice per game, uppercase without spaces or hyphens. There are 74 different strings. In frequency order it takes 60 to reach 132 of 146 games. For known games alone, 52 of 63 reach 106 of 117. That's a planning count for a hand-made table, before checking aliases, rating a visitor's newer parts, resolving laptops or giving equal treatment to alternative vendors.

## What the visitor knows

Ask for a choice first. If somebody asks us to suggest a part, let them correct it. Download the same small table for everybody and compare in the tab. No hardware in a URL, log, account or analytics event. Offer to remember it on this device only. Don't ask for high entropy hints or try to undo a browser's privacy settings.

Desktop support, from the browser compatibility data for [adapter info](https://github.com/mdn/browser-compat-data/blob/main/api/GPUAdapter.json), [the WebGL extension](https://github.com/mdn/browser-compat-data/blob/main/api/WEBGL_debug_renderer_info.json) and [Navigator](https://github.com/mdn/browser-compat-data/blob/main/api/Navigator.json), checked on 26 December. Feature-test each one.

| Browser | WebGPU `adapter.info` | WebGL renderer | `deviceMemory` | `hardwareConcurrency` |
|---|---|---|---|---|
| Chrome, Edge (Chromium) | Chrome 127 on Windows, macOS and ChromeOS, 144 adds some Linux Intel devices. Edge follows Chromium in the table | Extension available | Approximate. Desktop Chrome from 147 reports 2, 4, 8, 16 or 32, earlier capped at 8 | Yes |
| Firefox | Windows from 141, Apple silicon on Tahoe from 145, older macOS from 147. Check Linux and Intel Macs before relying on them | Deprecated, can be withheld | No | Yes |
| Safari | From 26 | Extension available | No | From 15.4, [restricted to 4 or 8](https://webkit.org/b/233381) |

- [WebGPU](https://www.w3.org/TR/webgpu/#gpuadapterinfo) can give vendor, architecture, device and description of one adapter. Any can be empty. The [adapter choice](https://www.w3.org/TR/webgpu/#dom-gpu-requestadapter) is up to the browser. The game might use the other chip.
- [WEBGL_debug_renderer_info](https://developer.mozilla.org/en-US/docs/Web/API/WEBGL_debug_renderer_info) can give vendor and renderer strings. Firefox's resist-fingerprinting setting can suppress it. Treat it as a search suggestion. Neither interface promises a retail model or dedicated video memory.
- [Device Memory](https://www.w3.org/TR/device-memory/) rounds physical RAM to powers of two and clamps it. [HTML](https://html.spec.whatwg.org/multipage/workers.html#dom-navigator-hardwareconcurrency) permits fewer logical processors than the machine has. Neither identifies a processor, its speed or free memory.
- [Steam's hardware survey](https://store.steampowered.com/hwsurvey/) is monthly, optional and anonymous. It suggests choices such as 1080p, 16 GB of RAM, 8 GB of video memory and separate laptop GPUs. CPU counts and clock ranges won't identify a processor. The tables give shares by component. Joining the most common choices doesn't tell us how many people own the combination. No grant found to store the series, reproduce the charts or build a classifier from them in the [subscriber agreement](https://store.steampowered.com/agreement/#4) or [API terms](https://steamcommunity.com/dev/apiterms). Section 4.C restricts automation. Link to the survey and choose examples ourselves.

## What we could promise

[Cyberpunk 2077](https://support.cdprojektred.com/en/cyberpunk/pc/sp-technical/issue/1556/cyberpunk-2077-system-requirements) from update 2.0 gives both sides a meaning. At 1080p, low aims at 30 fps and high at 60. Both need a 70 GB SSD. [The publisher](https://www.cyberpunk.net/en/news/48271/update-to-pc-system-requirements) explicitly says dropping support for the old minimum doesn't mean the game stops working. Compare [Riot's targets](https://playvalorant.com/en-us/specs/). I found no common frame rate in Valve's [store review](https://partner.steamgames.com/doc/store/review_process).

- **Meets the recommendation** for the listed version, settings and resolution. Reserve “runs well” for measured play at the visitor's target. Keep the date, build and test conditions. Recheck after patches.
- **Meets the minimum** if all required parts check out. If there's no recommendation, that is still useful. It says nothing about “not so well”. If a part is vague or a laptop spans two tiers, leave it open.
- **Below the stated minimum** where there is a known shortfall. Say which one. Too little free space today is different from lacking SSD support. Reserve “won't run” for a confirmed blocker, such as a required headset the player lacks. [Frame's VR tests](https://partner.steamgames.com/doc/steamhardware/steamframe/compat) show why a flat-screen frame rate won't settle VR.
- **Unknown** stays visible and separate. No rounding up an uncertain match or treating missing data as a failure.
