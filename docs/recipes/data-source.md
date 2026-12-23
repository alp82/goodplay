# A data source

From its terms to its credit on the page.

**Copy from:** [`core/steam/`](../../core/steam/) for a source that is asked about one game after another, [`core/wikidata/`](../../core/wikidata/) for one that gives lists, [`core/wikipedia/`](../../core/wikipedia/) for one whose pages have to be read.

## Steps

1. **Read the terms before you write code.** What may we keep, show and calculate, for how long, and with which credit? A robots.txt is no permission. Write it into [game-data-sources.md](../research/game-data-sources.md) with links and the date. *Done when* somebody can read there why we may.
2. **Make the files:** `npm run new -- source <name> --title="…"`. It also makes the source known to upkeep, which asks it from then on. For a source that lists what it has, copy the import and the tables of `core/wikipedia/` over the ones it made. *Done when* its test passes.
3. **Fill in its entry** in [`core/sources.ts`](../../core/sources.ts). Everything that holds for all sources reads it there, and each field says what it is for. IGDB's number decides which ids in `external_ids` are the source's. *Done when* no `SCAFFOLD:` is left.
4. **Ask for no more than you keep.** A field that is missing means unknown, and not zero. Name every field in the question, and drop the rest in `client.ts`, before anything else sees it. Text and authors of reviews are personal data and never leave that function. *Done when* a test finds nothing else in any table.
5. **Keep to the limits, and stop politely.** Name the program and nobody behind it. Wait as long as the source says. End the run after a few refusals. *Done when* the fake server in `made-up/` has refused, broken off and lagged behind, and the test still ends right.
6. **Make a match, and doubt it.** Give the entry `matches`, and the types ask for a judge in [`core/rebuild.ts`](../../core/rebuild.ts): a function that reads what speaks for each id, and returns a decision with its reason. [`judgeSteamApps`](../../core/matching/rebuild.ts) is one for ids that IGDB knows, and [`judgeItems`](../../core/wikidata/rebuild.ts) one for ids that it doesn't. Everything else is done for it: storing, a person's decision, games that are gone, and votes that no longer count. Elsewhere take the ids from `sureIds` in [`counts.ts`](../../core/matching/counts.ts), because an id counts for a game only when it is verified. Two signs have to agree, such as the id and the name. Name and year alone only propose, and `npm run match` lets a person decide. A person's decision is never overwritten. See [`core/matching/`](../../core/matching/). *Done when* a test with a wrong id stays without a match.
7. **Calculate from it in `rebuildAll`**, after the matches. Nothing is calculated while importing, except what a single answer changes.
8. **Credit it.** The foot of every page and a game's page take the credit from the entry. "Our sources" in [`about.tsx`](../../app/routes/about.tsx) and "Data and credits" in [README.md](../../README.md) are written by hand. Links to a source stay without `nofollow`. *Done when* `npm run verify` says nothing about it.
9. **Run it on the real catalog** with a small `--limit`, and look at 50 matches by hand. Write down how many were wrong. Then `npm run rebuild` and `npm run audit`, which says what got worse.

## When it has scores

Give the entry `votes`, and call `recordObservations` for each answer. The score, how well a game is known, the table on a game's page and the one on "How the score works" follow by themselves.

- **A source of players** whose numbers run higher or lower than IGDB's is brought to one scale first, as Steam's shares are (`steamCalibration` in [`score.ts`](../../core/scoring/score.ts)). For another source of shares the types ask for it. For ratings they don't: compare both on the games that have both.
- **Of several sources of critics** only the longest list is heard for a game, because they quote the same reviews.
- **Store what was said** as it was written, and read it in the rebuild. Then a better reading needs no new import.

## Check

`npx vitest run test/<name>.test.ts test/scoring.test.ts test/pages.test.ts`. Tests never contact a source.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| OpenCritic's and Metacritic's data can come in through another source | Name every field you ask for. Links to them are refused in `links.ts` | wikidata |
| One shared id joined two different games | A single id needs a second sign | wikidata, matching |
| A site's own table names collectors in three ways: a field, a name in the text, and a footnote | Refuse all three before anything is stored (`isFromCollector`) | wikipedia, critics |
| An outage looked like "everything is gone" | An error changes nothing, and a list that lacks a good part of what we know is not believed | import, wikidata |
| A server lagged behind and sent an older version | Keep the version, and ask again another day | wikidata |
| Most links to one store were dead | Keep a link only if it works and adds something | By eye, on a sample |
| IGDB leaves out empty fields, and its ids can point to games that don't exist | Neither is an error. Take what is there | import |
| Asked again and again for the same broken item | Each item once a run, then a longer wait | steam |
