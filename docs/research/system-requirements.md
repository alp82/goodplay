# Will it run on my computer?

**Use the writer's estimates to sort games. Treat “runs well”, “just about” and “probably too demanding” as hints.** After [separating editions](#when-editions-need-different-computers), 9,241 of 10,045 known Windows games have all six numbers. Ask the visitor to pick a graphics card, processor and GB of memory or one of four example computers. Leave unknown games visible. The scale helps most with a modest PC and says very little at the top. On the old laptop preset, six of seven positive hints missed the mapped minimum among [53 fully comparable games](#when-editions-need-different-computers).

We won't seek a Steam feed. The saved texts serve only as an answer key. In [the whole-game check](#does-the-whole-game-fit), the first writer found 32 of 40 games within a modest graphics and memory budget, the fingerprint only 17. The writer also gave eight false yeses against three. Neither the key nor the writer proves playability.

| Way | What the visitor supplies | What we can say |
|---|---|---|
| Rough | Any computer, old laptop, average PC or strong gaming PC | A guess for [13,484 of 195,755 Windows games](#what-we-counted), including 8,641 of the 10,045 known games. Good for ordering suggestions. Don't hide everything else. |
| Fixed device | Deck, Machine or Frame, and for Frame whether playing standalone | Link to [Valve's rating](#one-computer-we-know) for that device. Coverage here unclear. |
| Exact parts | OS and version, desktop or laptop, CPU and GPU models, video memory, RAM, free space and drive type. For speed also resolution, settings and desired frames a second. Check headset and graphics features where needed. | Compare with stated requirements. Only predict speed where there is [evidence at those settings](#what-we-could-promise). |

As an answer key, [our sample](#what-we-counted) puts a CPU, GPU and RAM at both levels within reach for roughly 2,600 of 8,309 known Windows games with Steam ids and 33,000 of 136,307 less-known ones. That's 66 of 210 and 12 of 50 applied separately. The second estimate is particularly uncertain. Reject RAM below 128 MB as suspect and those 12 become 10, or about 27,000 games. Both are counts of readable fields before checking parts, rights or performance. I wouldn't promise all three verdicts for any of them from those fields alone.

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

## Can a writer do it from memory?

**A rough hint for familiar games at most.** On 26 December 2026 I asked for the patched Windows game from memory. No extra store calls. The [260 games above](#what-we-counted) supplied the test, with publisher minimum standing for “just playable” and recommendation for “comfortable”. [Those aren't standard performance targets](#what-we-could-promise). Matching a row tests recall or estimation of a requirement, never whether the game runs.

### What the writer got

[Like a fingerprint](../fingerprints.md), using [the same Claude settings](../../core/fingerprint/claude.ts). One signed-in account, `claude -p`, **claude-opus-5-6** checked in every reply, fresh calls from an empty directory with tools, web, MCP, settings and session persistence off. Only an arbitrary row number, name, release year and maker (developer, publisher as fallback) from the catalog. No requirements, popularity or earlier judgment. 32 makers and eight years were missing. Eight known and seven less-known games had a missing year or one after 2026. A request to consider patches can't give a writer knowledge of a new build.

First well, partly or barely known. Barely stops there. Otherwise two sets of graphics, processor and GB of system RAM, with resolution and frames a second for each. Lowest viable settings and ordinary comfortable play, without mods, ray tracing or frame generation. Also whether Iris Xe would suffice and whether SSD and headset were mandatory. Unknown allowed throughout.

I made this scale and a lookup table for the parts in both blocks **before seeing any game answers**. The anchors are my judgments, including the awkward boundary between fast integrated and dedicated graphics. They aren't benchmarks.

| Tier | Desktop graphics | Laptop graphics | Built in | Desktop processor | Laptop processor | RAM band |
|---|---|---|---|---|---|---|
| 1 | GT 730 | 820M | HD 4000, UHD 620 | E8400, i3-2100 | i5-5200U | Up to 2 GB |
| 2 | GTX 660, 1050 Ti | GTX 960M | Vega 11, Iris Xe 96EU | i5-2500K, Ryzen 3 1200 | i5-8265U | Over 2 to 4 |
| 3 | GTX 1060, RX 580 | RTX 3060 | Radeon 890M at low end | i7-8700, Ryzen 5 3600 | i5-10300H | Over 4 to 8 |
| 4 | RTX 3060, RX 6600 or faster | RTX 4070 | Radeon 8060S | i5-12400, Ryzen 5 5600 | Ryzen 7 7840HS | Over 8 |

First mapped choice per part in listing order. Skip unrecognised names and RAM outside 128 MB to 128 GB. Keep the mapping fixed even when the check below finds a problem. The [old trait](../../verify/traits.json) gets tiers 1 to 4 in order from any to strong. For year alone use through 2007, 2008–14, 2015–21, later. Both crude comparisons give every part at both levels the same tier. See also the stronger comparison below.

### Where it misses

Main run, low effort in batches of 20. 95 known games well known to the writer, 95 partly, 20 barely. Of the 50 less-known games, zero well, six partly, 44 barely. Six numeric answers for **189 of 210 and 6 of 50**. Requiring all flags and targets too leaves 177 and five. The key itself had all three minimum tiers for 74 and 14, all three recommended for 71 and 12, both for 65 and 10. **16 and five had no usable tier at all.**

Each cell counts comparisons in this order, **two or more too low / one too low / exact / one too high / two or more too high**. Too low risks recommending a game the visitor can't play. Key counts usable listings. Each method uses every available pair of answer and key, so the five counts can sum to less than the key. A dash means no pair.

| Known games | Key | Writer | Old trait | Year |
|---|---:|---|---|---|
| Just, graphics | 117 | 1/27/70/4/0 | 0/1/17/65/9 | 0/0/13/51/51 |
| Just, processor | 75 | 1/8/49/5/0 | 0/2/8/38/8 | 0/0/2/39/32 |
| Just, RAM | 194 | 4/11/125/33/2 | 3/11/87/48/10 | 2/4/52/86/47 |
| Comfortable, graphics | 98 | 0/11/55/20/0 | 0/6/49/20/3 | 1/3/36/39/17 |
| Comfortable, processor | 74 | 2/12/33/17/0 | 1/10/20/24/0 | 0/4/20/34/14 |
| Comfortable, RAM | 134 | 1/10/72/31/5 | 5/36/50/13/1 | 5/15/67/38/6 |

| Less-known games | Key | Writer | Old trait | Year |
|---|---:|---|---|---|
| Just, graphics | 29 | 0/0/2/0/0 | – | 0/0/2/13/12 |
| Just, processor | 17 | 0/0/1/0/0 | – | 0/0/1/7/8 |
| Just, RAM | 39 | 0/1/2/1/0 | 0/0/1/0/0 | 0/0/5/12/19 |
| Comfortable, graphics | 21 | – | – | 0/0/7/8/4 |
| Comfortable, processor | 13 | – | – | 0/0/4/9/0 |
| Comfortable, RAM | 21 | 0/0/1/0/0 | – | 0/1/8/7/3 |

- **Whole games.** Of 62 known games with three comparable minima, 33 matched all three and 20 had at least one underestimate. At comfortable, 18 of 61 matched and 16 had an underestimate. Only **12 of 55** matched all six, with 21 too low somewhere. No less-known game had a comparable triple. Even the RAM bands flatter the result. In actual GB only 90 of 175 minima and 62 of 119 recommendations matched for known games.
- **Same fields, same games.** On known games the writer beat the old trait 346 to 223 exact out of 522, but went too low 72 times against 70. Against year it won 398 to 167 out of 603, but went too low 88 times against 34. Among less-known games there was one shared trait comparison, a tie, and eight year comparisons, six exact against zero. Too little to decide.
- **A fairer challenge.** After the first run I also let each baseline choose the most frequent tier for that particular field among *other* games in its group, pooling both samples, ties down, no peers means skip. On known games the writer then won 346 to 315 out of 520 against the trait, 398 to 333 out of 602 against year. Underestimates were 71 against 112 and 87 against 110. This is exploratory. The six fields in one game aren't independent. There is **no clear win over both on safety** across these comparisons.
- **Trust the writer's confidence?** Well got 216 of 306 known-game fields right (71%), partly 188 of 303 (62%). But well went too low 46 times (15%), partly 42 (14%). Even restricting to well, 12 of 32 complete minima were too low somewhere, against 8 of 30 for partly. Barely abstained. There is no accuracy estimate for it.
- **Other promises.** The writer used 720p30 and 1080p60 together 139 times among 210 known games. It said Iris Xe sufficed 176 times, including four with tier 3 listed. Four minima explicitly required SSD. It caught Ark and Diablo IV, abstained on Solasta II and said no for Tales of Berseria Remastered. It caught the one literal “VR Required” in A Fisherman's Tale. Silence about a device doesn't mean it is optional. No reliable rate for those flags or frame rates.


### Thirty disagreements read by hand

I sorted each game's absolute tier gaps from largest to smallest, compared those lists in order and took the first 30, ties in sample order. Read the stored fields, alternatives, notes and the writer's raw numbers. **22 favour the maker as a statement of the published requirements, seven expose a weakness in the mapping or comparison, one has uncertain identity. Zero cases where I could prove the writer right over the maker.** An implausible minimum doesn't prove what a real PC can do. These are judgments after scoring. No scores changed.

| Which to believe | Games and reason |
|---|---|
| Maker, writer too low | Noel the Mortal Fate (2 and 4 GB against 8 and 16), Diceomancer (4 against 16 minimum), Azure Striker Gunvolt 2 (2 against 8), Pizza Possum and RaceRoom Racing Experience (4 and 8 against 8 and 16), Battle Teams 2 (comfortable understated on all three), Tales of Berseria Remastered (missed the explicit SSD requirement) |
| Maker, writer too high | System Shock 2 Anniversary (8 and 16 GB against 2 and 4), Sin Reloaded, Symphony of War, Angel Legion, Warstone TD, Schoolboy Runaway, Graven, Slasher's Keep and Realm of Ink all have lower listed RAM. Warstone's suspect clock units don't affect the 2 GB line |
| Maker, other differences | Star Overdrive states both targets and needs less at 720p. Beyond Two Souls matches the targets but asks for 4 and 8 GB against 8 and 12. A Fisherman's Tale explicitly requires VR but gives 4 GB at both levels. Phantom Brave, Hello Kitty Island Adventure and Dead Island 2 give specific parts and memory that disagree with the writer |
| Mapping or comparison | Capcom Beat 'Em Up Bundle's alternative CPUs span generations. Magicka 2 reverses our GPU tiers between levels. Wobbly Life puts 1060 and 1650 in the same broad band here. Diplomacy is Not an Option loses the 16 to 32 GB jump in the top band. Dragon Quest Builders gives alternatives crossing tiers and a separate Intel RAM demand. Lou's Lagoon lists CPUs either side of a boundary. Flintlock names a “GTX 2060 Super” and alternatives crossing tiers |
| Unclear edition | Resident Evil, Capcom, 2024. The writer said well and gave tier 1 for both parts and 2 GB. App 4249100 asks for GTX 1660, i5-8500 and 8 GB. Check the version before blaming either |

Three matches on all six tiers **and** both actual RAM amounts, in graphics / processor / GB order. Blood Strike went from 1/1/4 to 2/2/8, Gloomhaven and Hardspace: Shipbreaker both from 2/2/8 to 3/3/16. These are matches to the [saved sample](#what-we-counted), no play tests.

### Can it place the visitor's parts?

Two more independent low-effort passes, shuffled, up to 85 parts per call, same anchors. The 129 graphics and 85 processor strings from [the minimum fields](#how-small-could-a-table-be) plus 102 hand-picked parts including laptop RTX 30 to 50 series, integrated Radeon and Intel chips, mobile Ryzen and Core Ultra. This tests examples, not market share. I accepted rows that echoed the component type alongside the id and tier.

| Parts | Placed by both | Same tier | First run agrees with my earlier table |
|---|---:|---:|---:|
| Sample graphics | 127/129 | 119/127 | 103/126 comparable |
| Sample processors | 82/85 | 76/82 | 70/80 |
| Additional graphics | 58/58 | 56/58 | No key |
| Additional processors | 44/44 | 41/44 | No key |

**292 of 311** agree, every difference one step. Intel Arc 140V and RTX 2060 changed sides of a boundary. My table uses the same anchors, so this is no outside check of speed. I also expected no reversals among 35 adjacent same-generation pairs (19 RTX, four RX, twelve desktop Core i3 through i9) and eleven RTX laptop/desktop pairs with the same number, assuming ordinary power limits. Both runs passed, but **31 of 35 and 10 of 11 tied** in each. Four bands hide most distinctions. Use a writer to propose aliases and tiers for review. Don't make it the judge of a particular laptop.


### Does a second writer help?

Independent medium-effort pass, same 260 in a different order. This changes effort and neighbours together. Among known games, 177 of 210 familiarity answers agreed. Of 187 with all six numbers from both, **105 agreed on all six tiers**. The parts separately agreed 999 times in 1,122. Even when both passes gave the same three minimum tiers and we could check them, 12 of 45 still went too low. Only 26 matched all three. For less-known games both skipped the same 44. Four of the other six agreed on all six tiers, 34 of 36 fields.

On 597 known-game fields comparable across both passes, medium got 403 right against 396, with 91 underestimates against 85. Both got six of eight right for the rest. No clear benefit from spending more.

### What it costs

Six games tried both together and singly, one of them barely known. With low effort, one call used 1,382 input and 156 output tokens against 7,517 and 349 for six separate calls. It got 16 of 20 comparable fields right against 14. With medium, 1,382 and 156 against 7,517 and 331, 15 right against 14. Small pilot. No reason here to pay for a separate context per game.

For the full runs input includes cache reads and writes, output includes thinking, and the divisor includes abstentions. Projections assume the same mix, one pass in twenties. The two populations overlap. Don't add them.

| Effort | Measured input / output for 260 | Per game | Projected for 10,045 known | Projected for 13,484 with a computer trait |
|---|---|---|---|---|
| Low | 22,973 / 10,029 | 88 / 39 | 888k / 387k, 0.69% | 1,191k / 520k, 0.93% |
| Medium | 22,973 / 13,528 | 88 / 52 | 888k / 523k, 0.93% | 1,191k / 702k, 1.25% |

**Measured for the entire trial**, including the initial meter check, pilots and hardware, 49 calls, 79,029 input and 35,169 output. The seven-day reading stayed at **31% in every reply**. Zero visible movement, no overage. The actual fraction is too small to read directly.

**Projected weekly shares**, including about 0.06% for this trial, use [the fingerprint command's method](../../core/fingerprint/calls.ts). A read-only count on 26 December of 21,787 call records with weekly readings on 23 December gave 128 percentage points of movement across accounts for 71,764,217 written tokens, excluding the first reading per account. Multiply output tokens by that ratio. Other activity, caching, different input lengths and a different mix of abstentions can all change the result. Don't treat these as a quoted allowance.

### Does the whole game fit?

26 December 2026. Take the 89 known games with a mapped minimum graphics card and RAM, both trial writers giving those fields and a computer trait. Require **both** to fit. This first check ignores CPU, SSD and VR. Use the same RAM bands as above and treat the old trait as one step for both parts. Each pair counts **correct yes / false yes** out of the same 89. Subtract correct yes from the key to get missed games.

| Graphics step and RAM | Fit by the key | Old trait | Low effort | Seven, fixed targets | Seven, original wording | Full run |
|---|---:|---:|---:|---:|---:|---:|
| 1 and 2 GB | 5 | 2 / 2 | 4 / 2 | 4 / 4 | 4 / 2 | 4 / 3 |
| 2 and 4 GB | 40 | 17 / 3 | 32 / 8 | 33 / 9 | 31 / 7 | 30 / 8 |
| 3 and 8 GB | 84 | 80 / 4 | 80 / 2 | 79 / 2 | 80 / 3 | 80 / 2 |

I reran all 260 twice at low effort in the same batches. Kept the first two steps, split the third at GTX 1060 and GTX 1080 and divided the top into RTX 3060, 4070 and 4090. CPU anchors for the upper five were i5-8400, Ryzen 5 3600, i5-12400, Ryzen 5 7600 and Ryzen 7 7800X3D. Compared at steps 1, 2 and 4 to keep the original boundaries and the frozen key. The first seven-step prompt set 720p30 and 1080p60 itself and left out the integrated question. The second kept the original wording and changed only the scale. Two abstentions for the first, one for the second and one for the full run count outside the yeses.

**Keep four steps and actual GB.** I also compared all three components at both levels for the four presets below, counting each game four times. Compare seven at cutoffs 1, 2, 4 and 7 against four at 1, 2, 3 and 4 for both graphics and CPU. Keep games with a complete key and both answers in each comparison.

| Seven-step trial | Shared games | Same verdict as key, four vs seven | Too optimistic, four vs seven |
|---|---:|---:|---:|
| Fixed targets | 51 | 170 vs 169 of 204 | 24 vs 27 |
| Original wording | 53 | 178 vs 176 of 212 | 24 vs 23 |

Seven got slightly fewer right both times. These small differences could be chance. They don't clear the bar of doing at least as well. We didn't test distinctions between the fastest cards against a new key. A desktop RTX 3060 and RTX 4090 still tie.

### What the full run gave us

These are the original results before [the edition check](#when-editions-need-different-computers).

26 December 2026. Read only the [known Windows titles](#what-we-counted), including those without a store id, and their family and maker data. Ran [the new command](../../core/computer/write.ts) on a private copy. It reuses [the fingerprint call](../../core/fingerprint/claude.ts). Fingerprints have a different queue and ask about one game per call. This first run took the most popular eligible title per family, then lowest game id, and used the [four-step instructions](../../core/computer/writer.md) with the [anchors](../../core/computer/scale.ts). No Steam text or old trait enters the writer. Different batches and sometimes a different edition from the trial. A rerun needn't give the same numbers.

- 10,045 games, 9,693 answers by judged IGDB number. 463 titles pointed at another game, sometimes one outside the selection. No invalid rows. Checked a fresh restore of all 9,693 against the originals. A second restore added zero. A daily backup restored one missing row and left 9,692 alone. [Daily backups](../upkeep.md#computer-needs) include them. New writing is manual.
- Across games the writer said well for 5,058, partly for 4,246 and barely for 741. Leave the last group unknown. Another 54 lack at least one of the six numbers. The [comparison](../../core/computer/index.ts) checks for a known shortfall first. Meeting a complete comfortable set is sufficient for well. Meeting only the minimum gives enough. An SSD (94 yes) or a headset (36 yes) needs a separate warning. The three visitor numbers can't test those.
- 485 calls of up to 20 with ten in flight, about seven minutes. Same model and low effort. 421,110 output tokens plus 7,619 and 6,757 for the two seven-step trials of 13 calls each. Weekly readings stayed at 32%. About **0.78%** altogether by the [historical ratio](#what-it-costs). Actual share unclear.
- [Visitor parts](../../core/computer/parts.ts) include 167 desktop, 52 laptop and 41 integrated graphics choices and 162 desktop and 51 laptop processors. Checked recent names against [GeForce desktop](https://www.nvidia.com/en-us/geforce/graphics-cards/compare/) and [laptop](https://www.nvidia.com/en-us/geforce/laptops/compare/) through 5090, [Radeon](https://www.amd.com/en/products/graphics/desktops/radeon.html) including RX 9070 GRE, [Intel Arc](https://www.intel.com/content/www/us/en/products/details/discrete-gpus/arc/desktop/b-series.html) B570 and B580, [Ryzen](https://www.amd.com/en/products/processors/desktops/ryzen.html) 9850X3D and [Core Ultra](https://www.intel.com/content/www/us/en/products/sku/245692/intel-core-ultra-7-processor-270k-plus-36m-cache-up-to-5-50-ghz/specifications.html) 270K Plus. Placement is our estimate. [Tests](../../test/computer.test.ts) check spelling, some obvious orderings and the laptop 3060 against the desktop one.

**Against the saved key.** Of 260 games, the 50 less-known ones were outside the run. Of the 210 known, the writer abstained on 24. Across 591 comparable fields with RAM in the original bands, 402 matched, 101 were too low and 88 too high. All three minimum tiers matched for 26 of 60 comparable games and at least one was too low in 21. For comfortable those counts were 21 and 19 of 59. Only 13 matched all six in the 53 games with a complete key and answer. 145 of 210 lacked a complete mapped key and another 12 lacked the full answer.

Hardspace: Shipbreaker, MechWarrior 5: Mercenaries and Beyond: Two Souls matched all six bands. Hollow Knight: Silksong and Bayonetta both got graphics step 1 where the mapped minimum is 2. Tales of Berseria Remastered got 1 for both parts against 2 for graphics and 3 for CPU. All three of those misses favour the old laptop.

Now compare the **whole PC** for those 53 using actual GB and both steps, including CPU. Check minimum before comfortable even for a reversed key. “Too optimistic” includes just about instead of short as well as well instead of either lower result. Last column uses all 10,045 games, including partial answers, in [search order](../../core/catalog/computer.ts).

| Preset | Graphics, processor, GB | Same verdict | Too optimistic | Too strict | Well / enough / unknown / short |
|---|---|---:|---:|---:|---|
| Old laptop | 1, 2, 4 | 42 | 10 | 1 | 3,633 / 2,576 / 794 / 3,042 |
| Everyday computer | 2, 3, 8 | 37 | 10 | 6 | 6,809 / 1,936 / 794 / 506 |
| Gaming PC | 3, 3, 16 | 44 | 8 | 1 | 8,812 / 437 / 794 / 2 |
| Strong gaming PC | 4, 4, 32 | 53 | 0 | 0 | 9,251 / 0 / 794 / 0 |

Only **one of eleven** positive hints for the old laptop met the mapped minimum. At the other end, the strongest PC passed every complete key. Neither extreme gives much information. Games naming all parts are a selected group. Don't project this error rate to the catalog.

Timed [search and Top games](../../core/find/find.ts) locally with 350,000 catalog rows, padding the 10,045 with synthetic games and using synthetic scores. Loading the game needs took 105 ms. Ten first pages per preset in each order with those needs in memory took 11–44 ms per call. In a separate check, 34 scored pages including transitions and deep offsets matched an independent full sort. The slowest took 619 ms. No network, page rendering or concurrent visitors in those measurements. No visitor settings in a link, log or database.

### Forty answers read by hand

I chose familiar extremes and cases where the edition or equipment matters. Read the stored answers including their targets, without changing them. This is a plausibility check.

- **Fifteen demanding games.** Cyberpunk 2077, Black Myth Wukong, Starfield, Microsoft Flight Simulator 2024, The Last of Us Part I, Hogwarts Legacy, S.T.A.L.K.E.R. 2, Avatar Frontiers of Pandora, Red Dead Redemption 2, Monster Hunter Wilds, Elden Ring, Indiana Jones and the Great Circle, Forza Horizon 5, Clair Obscur Expedition 33 and Doom The Dark Ages. All ask for at least graphics step 3 and 16 GB for comfort. Flight Simulator and S.T.A.L.K.E.R. go to 32 GB. Cyberpunk gets the SSD but aims at 720p30 for the minimum, below [the publisher's target](#what-we-could-promise). Its Iris Xe yes is a reason for caution. Clair Obscur's 8 GB floor and identical 1080p60 targets for Indiana Jones deserve checking.
- **Fifteen light games.** Stardew Valley, Undertale, Celeste, Terraria, Balatro, *Papers, Please*, FTL, Baba Is You, The Binding of Isaac Rebirth, Into the Breach, Hotline Miami, Vampire Survivors, Super Meat Boy, Limbo and Among Us. All fit the old laptop comfortably by the writer. All give graphics step 1 and at most 4 GB. Only Vampire Survivors raises the comfortable processor to step 2. Undertale's answer assumes 480p30 at both levels.
- **Ten others.** A Fisherman's Tale flags a headset and 90 fps, Diablo IV flags an SSD. Diceomancer and Noel the Mortal Fate S1-7 say partly. Gloomhaven, RaceRoom Racing Experience and Hardspace Shipbreaker all move from graphics step 2 to 3. Ark Survival Ascended, the System Shock 2 anniversary remaster and Tales of Berseria Remastered shared answers with their earlier versions in this first run. An 8 GB minimum for both Arks and 1 GB for both System Shocks show the risk of [sharing by family](../../core/computer/read.ts). Check the edition before trusting the hint.

### When editions need different computers

26 December 2026. **Keep the three-year rule.** It catches later ports and collections even when IGDB doesn't call them remasters. It is a rule of thumb. We didn't tune the cutoff on the sample.

The [writer](../../core/computer/write.ts) now uses the title's own IGDB number for [remakes and remasters](../../core/igdb/terms.ts) regardless of date. Otherwise compare its catalog release year with the year of the game's [fingerprint representative](../../core/fingerprint/games.ts). Use a separate answer at three years or more **later**, except for plain packages such as Game of the Year editions and IGDB versions. Missing years can't establish a gap. A package name alone doesn't override an explicit remake or remaster. For shared answers, prefer the representative in the prompt when eligible. The [reader](../../core/computer/read.ts) takes the title's own answer first, including “barely”, which stays unknown. Only a missing row falls back to the family.

Of 10,045 known Windows titles, 463 previously shared. Wrote **362** separate answers, covering 214 remasters, one remake, 89 bundles, 46 expanded games and 12 ports. Another 175 remakes and 47 remasters already had individual answers. That leaves 101 titles sharing. All 9,693 earlier rows remain in the backup. Of 10,055 keys, this selection now uses 9,961. The other 94 were family answers with no remaining title in this selection.

- Same instructions, model and low effort as the [first run](#what-the-full-run-gave-us). 19 calls, 18,828 output tokens, no rejected rows. Weekly readings stayed at 33%, about **0.034%** of a week for this pass by the [historical estimate](#what-it-costs).
- **273 of 362** changed at least one of the six requirements, including ten new abstentions. In 263 cases a number changed to another number. Of these, 209 rose only, 52 fell only and two moved both ways. Six titles gained an SSD requirement and Skyrim VR gained a headset requirement. Across all games, 9,241 now have all six numbers. 751 are barely known and 53 have partial answers.
- Reconstructed the first prompts from the original selection and order. The first writer had already seen the same title for 94 of the 362, saving it under another game's number. Of those 94, 56 changed a comparable number even with the same game as input. For the other 268, 191 rose only and 16 fell only. A change can come from the writer varying between calls.
- A [fresh restore](../../core/computer/backup.ts) of the complete file matched all **10,055** stored rows. A second restore added zero. Restoring the old file first and the new one on top added 362 and gave the same result. Use just the new file for a fresh import. No change of schema or scale.

Changes among the 362, comparing only fields with a number on both sides. A graphics or processor unit is one step. Memory is in GB.

| Field | Higher | Lower | Same | No comparison | Largest rise |
|---|---:|---:|---:|---:|---:|
| Just, graphics | 69 | 10 | 269 | 14 | 2 |
| Just, processor | 74 | 3 | 271 | 14 | 2 |
| Just, memory | 154 | 24 | 169 | 15 | 15 |
| Comfortable, graphics | 116 | 11 | 221 | 14 | 3 |
| Comfortable, processor | 119 | 11 | 218 | 14 | 3 |
| Comfortable, memory | 149 | 22 | 176 | 15 | 28 |

**167 games changed a hint on at least one preset.** Thirteen of the 210 known games in the saved sample got individual answers in this pass. Across the same 591 comparable fields, exact matches rose from 402 to 405 and underestimates fell from 101 to 87. For the same 53 games with a complete key and both levels, the four presets together now agree 183 times out of 212, up from 176. The 89-game minimum check without a CPU above didn't change at any of the three cutoffs. The laptop still has six false positives out of seven positive hints in the full check.

| Preset | Exact before → after, of 53 | Too optimistic before → after | Current well / enough / unknown / short across 10,045 |
|---|---:|---:|---|
| Old laptop | 42 → 46 | 10 → 6 | 3,562 / 2,574 / 803 / 3,106 |
| Everyday computer | 37 → 39 | 10 → 8 | 6,760 / 1,965 / 803 / 517 |
| Gaming PC | 44 → 45 | 8 → 7 | 8,793 / 447 / 803 / 2 |
| Strong gaming PC | 53 → 53 | 0 → 0 | 9,242 / 0 / 803 / 0 |

#### Fifteen new answers read by hand

Each triple gives graphics step, processor step and GB. Both triples are the new answer. Comparisons with the key use only the [saved sample](#what-we-counted). Other observations compare the two sets of estimates.

| Title | Just / comfortable | What changed or still looks weak |
|---|---|---|
| Ark: Survival Ascended | 3 3 16 / 4 4 32 | Now matches all three minimum fields and both RAM amounts. Comfortable CPU one step above the key. Adds SSD |
| System Shock 2: 25th Anniversary Remaster | 1 2 8 / 2 2 8 | Swung from 1 and 2 GB to 8 twice. The key says 2 and 4 GB |
| Tales of Berseria Remastered | 2 2 8 / 2 2 8 | Graphics now matches. CPU still one step low at both levels and minimum RAM twice the stated 4 GB. Writer says partly |
| The Elder Scrolls IV: Oblivion Remastered | 3 3 16 / 4 4 32 | From 2 and 4 GB to 16 and 32. Adds SSD and assumes 1080p30 at minimum |
| The Last of Us Part II Remastered | 2 3 16 / 4 4 16 | Already named in the old prompt. Just the minimum CPU went up one step |
| The Elder Scrolls V: Skyrim VR | 3 2 8 / 3 3 16 | Headset now required. Targets 90 fps in place of 30 and 60 |
| Dead Island: Riptide – Definitive Edition | 2 2 4 / 3 2 8 | All six now match the key |
| S.T.A.L.K.E.R.: Call of Prypiat – Enhanced Edition | 1 1 4 / 2 2 8 | RAM doubled. All three minimum fields still too low |
| Horizon Zero Dawn Remastered | 2 2 16 / 4 3 16 | Minimum RAM doubled, comfortable graphics up one step. Adds SSD |
| Mass Effect Legendary Edition | 2 2 8 / 3 3 16 | From 2 and 4 GB for the family to 8 and 16 |
| The Stanley Parable: Ultra Deluxe | 1 2 8 / 2 2 8 | Minimum CPU up a step. Both RAM amounts doubled |
| Dark Souls: Remastered | 1 1 6 / 2 2 8 | Same steps, RAM rose from 4 GB at both levels |
| Ninja Gaiden II Black | 3 3 16 / 4 3 16 | Minimum RAM up from 4 GB. SSD now uncertain |
| Persona 5 Royal | 1 2 8 / 2 2 8 | Same title in both prompts. Minimum graphics fell one step |
| BioShock Remastered | 1 1 4 / 2 2 8 | Comfortable graphics and CPU rose one step. RAM doubled |

I also checked two existing individual answers. **Resident Evil 4 (2023)** has 2 2 8 / 4 3 16, distinct from 1 1 2 / 2 2 4 for the 2005 game. **The Last of Us Part I** has 3 3 16 / 4 4 16 and requires an SSD by this estimate. No separate Windows title named The Last of Us Remastered appeared in the selection.

## What Steam has

- **One at a time.** [Stardew Valley](https://store.steampowered.com/api/appdetails?appids=413150&cc=us&l=english) gave 2 GHz, 2 GB RAM, 256 MB video memory and shader model 3.0 or better in a separate check on the same day. No CPU or card model. In [our sample](#what-we-counted), `appdetails` needed no key. Inside `data`, look for `pc_requirements`, `mac_requirements` and `linux_requirements`. Each can give `minimum` and `recommended` as HTML. Allow absent values, empty arrays and empty lists. Asking for just `requirements` with `filters` gave empty data on [Silksong](https://store.steampowered.com/api/appdetails?appids=1030300&filters=requirements&l=english) on 26 December. Small to fetch, considerable work to read. At two seconds each even the known games take over four and a half hours per pass. No requirement change date there.
- **Several at once, in the schema.** Valve's [Steam client messages](https://github.com/SteamDatabase/Protobufs/blob/master/steam/steammessages_storebrowse.steamclient.proto) (extracted source mirrored by SteamDB) say yes. `IStoreBrowseService/GetItems` takes repeated `ids`, a context and `data_request`. Set `include_extra_details` for `store_items[].extra_details.system_requirements.platforms[]`. Windows is 1, Mac 2, Linux 3 and Android 4. Each has minimum and recommended, 64-bit and Apple silicon flags. Memory and storage have separate amount and unit strings. OS, processor, graphics, DirectX, sound, VR and notes are strings. Allow `legacy_bbcode`. This saves HTML work, still leaves “2 GHz”. Discard everything else immediately, including unrelated review fields. No need for reviews.
- **What we could check.** [Robots](https://api.steampowered.com/robots.txt) disallows the API host. No live bulk test. Public access to those fields, key, batch size, completeness, update lag and throttling all unclear. I found neither call in Valve's [reference](https://partner.steamgames.com/doc/webapi). The documented [GetAppList](https://partner.steamgames.com/doc/webapi/IStoreService) gives ids and change hints, no requirements or guarantee that a requirements edit advances the hint.
- **Permission first.** The [Web API terms, §§1–3 and termination](https://steamcommunity.com/dev/apiterms) tie the grant to the documentation and registered application. They contemplate storage with disclosure, personal use by end users, disclaimers, links, 100,000 calls a day and deletion on termination. Coverage of either call, permission to retain and show these publishers' words and permission to derive a verdict are **unclear**. Don't spend that quota on the assumption it applies. The [subscriber agreement §4.C](https://store.steampowered.com/agreement/#4) restricts automation. A public response is no grant to collect the catalog. We have ruled out this route.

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

Ask for a choice first. If somebody asks us to suggest a part, let them correct it. Download the same small table for everybody and compare in the tab. No hardware in a URL, log, account or analytics event. Keep the choice in memory only. Don't ask for high entropy hints or try to undo a browser's privacy settings.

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

- **Meets the recommendation** for the listed version, settings and resolution. A “runs well” hint can still miss the visitor's target. Promise a speed only with measurements. Keep the date, build and test conditions. Recheck after patches.
- **Meets the minimum** if all required parts check out. If there's no recommendation, that is still useful. It says nothing about “not so well”. If a part is vague or a laptop spans two tiers, leave it open.
- **Below the stated minimum** where there is a known shortfall. Say which one. Too little free space today is different from lacking SSD support. Reserve “won't run” for a confirmed blocker, such as a required headset the player lacks. [Frame's VR tests](https://partner.steamgames.com/doc/steamhardware/steamframe/compat) show why a flat-screen frame rate won't settle VR.
- **Unknown** stays visible and separate. No rounding up an uncertain match or treating missing data as a failure.
