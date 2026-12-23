# A data source

From its terms to its credit on the page.

**Copy from:** [`core/steam/`](../../core/steam/) for a source that is asked about one game after another, [`core/wikidata/`](../../core/wikidata/) for one that gives lists, [`core/wikipedia/`](../../core/wikipedia/) for one whose pages have to be read.

## Steps

1. **Read the terms before you write code.** What may we keep, show and calculate, for how long, and with which credit? A robots.txt is no permission. Write it into [game-data-sources.md](../research/game-data-sources.md) with links and the date. *Done when* somebody can read there why we may. Only then put its client and its site on the lists in `verify/guards/sources.ts`, or `npm run verify` stops at them.
2. **Make the files:** `npm run new -- source <name> --title="…"`. It takes the ids that IGDB knows for its games: the source's name in `external_ids` is IGDB's own, in small letters, and stays when IGDB changes it. Everything else enters it through its `index.ts`. For a source that lists what it has, copy the import and the tables of `core/wikipedia/` over the ones it made. *Done when* its test passes.
3. **Ask for no more than you keep.** A field that is missing means unknown, and not zero. Name every field in the question, and drop the rest in `client.ts`, before anything else sees it. Text and authors of reviews are personal data and never leave that function. *Done when* a test finds nothing else in any table.
4. **Keep to the limits, and stop politely.** Name the program and nobody behind it. Wait as long as the source says. End the run after a few refusals. *Done when* the fake server in `made-up/` has refused, broken off and lagged behind, and the test still ends right.
5. **Make a match, and doubt it.** An id counts for a game only when it is `verified` in `external_ids`. Two signs have to agree, such as the id and the name. Name and year alone only propose, and `npm run match` lets a person decide. A person's decision is never overwritten. See [`core/matching/`](../../core/matching/). *Done when* a test with a wrong id stays without a match.
6. **Calculate from it in `rebuildAll`**, after the matches. Nothing is calculated while importing, except what a single answer changes.
7. **Show it with its credit.** The places are below. Links to a source stay without `nofollow`. *Done when* every page that shows its data links to it.
8. **Run it on the real catalog** with a small `--limit`, and look at 50 matches by hand. Write down how many were wrong. Then `npm run rebuild` and `npm run audit`, which says what got worse.

## When it has scores

`Source` in [`observations.ts`](../../core/scoring/observations.ts), a migration for the check on `observations.source`, a rule in `SOURCE_RULES` in [`score.ts`](../../core/scoring/score.ts), and `recordObservations` for each answer. Whether its votes for an edition also count for the main game stands in [`votes.ts`](../../core/scoring/votes.ts). Two sources of players are brought to one scale first, as Steam's are. Two sources of critics quote the same reviews, so only one is heard for a game (`withOneListOfCritics`). Store what was said as it was written and read it in the rebuild: then a better reading needs no new import. Types lead you to the names in `about.tsx` and `game.tsx`.

## Where the credit goes

The footer in [`app/root.tsx`](../../app/root.tsx), "Our sources" in [`about.tsx`](../../app/routes/about.tsx), beside the numbers in `Sources` in [`game.tsx`](../../app/routes/game.tsx), and "Data and credits" in [README.md](../../README.md).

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
