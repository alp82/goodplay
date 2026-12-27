# A question to the catalog

A filter, an order, or a list that a page needs.

**Copy from:** the filter "at least … points": the field `score` in [`query.ts`](../../core/catalog/query.ts), its condition in `readFilter` in [`filter.ts`](../../core/catalog/filter.ts), its control in [`panels.tsx`](../../app/components/line/panels.tsx). For a yes or no, read `erotic` in the first two and `genre` in the third. For a list of a page's own, copy `getStartPage` in [`overview.ts`](../../core/catalog/overview.ts).

## What a row of `catalog` doesn't say

- **"2027" is stored as 1 January 2027.** `release_date` is the first day that a vague date can mean. `lastDayOf` in [`releases.ts`](../../core/catalog/releases.ts) gives the last one. A game is out when that day has passed: `readFilter` has the condition, for the order "newest".
- **Cancelled games and rumors are in it.** Their status is in `games.status_id`. "Isn't out yet" is worked out as `upcoming` in [`core/similarity/rebuild.ts`](../../core/similarity/rebuild.ts).
- **How it can be played** is in `ways_to_play`: a row for each way and place, with the most that can play. No number means that nobody says. IGDB names a place for 4 in 10 of the games that aren't only for one. **For a list, use `plays` in `catalog`**: it has the wishes of `PLAYS`, such as `two-on-one-screen`, and `perhaps-two-on-one-screen` where nobody knows. For multiplayer on a platform use the same wish prefixed with its platform ID and a colon. Without its own multiplayer record a platform inherits the game's wishes. A different record leaves the other ways under `perhaps-` unless a stated maximum rules them out. `canPlay` in [`ways.ts`](../../core/catalog/ways.ts) is the condition. `ways_to_play` in a list took 100 to 200 ms, and the column takes 10.
- **From what age a game is** is `age`: one of five steps, or null where nobody says. [`ages.ts`](../../core/catalog/ages.ts) makes it from all boards and Steam. The signs themselves are in `games.age_rating_ids`.
- **Languages** are only in `games`: `voice_language_ids`, `subtitle_language_ids`, `interface_language_ids`. A game without any says nothing about itself, and a missing language is only not known.
- **Whose eyes one sees through, and keywords** are only in `games`: `perspective_ids`, `keyword_ids`. `select id, name from terms where kind = 'perspective'` says what an id means.
- **A remake or a remaster is a row of its own**, beside the first game. `SAME_GAME` in [`core/similarity/rebuild.ts`](../../core/similarity/rebuild.ts) says which types count as the same game again.
- **Most of its 340,000 games are hardly known.** A list that the page chooses asks for some `popularity`, as `KNOWN` does.

## A filter or an order

1. **Does `catalog` have the column?** It is one flat row per listed game. If not, add it: [table-and-command.md](table-and-command.md#a-column-in-catalog). Joining another table for every row makes a list slow. If it relies on one of IGDB's ids, name the id in [`terms.ts`](../../core/igdb/terms.ts), and put it into `EXPECTED_NAMES` in [`check.ts`](../../core/igdb/check.ts).
2. **Name it in the address.** All games and Top games share it. `readCatalogQuery` and `writeCatalogQuery` both have to know the field, and nonsense is left out rather than refused. *Done when* the test "holds the whole query and leaves out defaults" has it.
3. **Write the condition in `readFilter`**, or the order in `ORDER`. An order ends in `c.popularity desc, c.game_id`. `/feel` and `/for-you` offer a shorter list of their own, `Among` in [`app/feel/query.ts`](../../app/feel/query.ts). They ask `readFilter` too, so a filter that `Among` names works there without another condition. Its control is the same pill, as `PlatformPill` is in [`among.tsx`](../../app/components/feel/among.tsx).
4. **Say how many games can match**, as `terms.game_count` does for genres. Then a rare filter is applied before sorting. A yes or no has no such count and needs none.
5. **Add the control** to a panel of the line in [`panels.tsx`](../../app/components/line/panels.tsx) and to [`without-scripts.tsx`](../../app/components/line/without-scripts.tsx), its slot in `slotsFor`, its words in `chosenFilters`, and its name in `FILTERS` of [`find.ts`](../../core/find/find.ts), so that it can be let go of when nothing is found. The age isn't there, because it is for a child. The words also make the page's title. The line has seven slots beside the computer and room for no eighth, so put it into one of them.
6. **Give it an index** if it sorts, or if it often leaves few games. An index ends in `game_id`. *Done when* the bench has the first page in 20 ms. A slower one reads the whole catalog, and `explain` says so with `Seq Scan`.

**Does a gap in the data say something else than "no"?** Then the list is not complete, and has to say so by its look. The games of which nobody knows are a list of their own, and the number below the title of Top games leads there: `perhaps` in `query.ts`, `Others` in [`found-count.tsx`](../../app/components/found-count.tsx).

## A list for one page

One function in `core/catalog/`, with a type that says what each field means. It takes `sql`, and `today` as an argument if it asks for dates, so that a test can choose the day. Erotic games stay out: `not c.erotic`.

## Check

- `npx vitest run test/catalog.test.ts`
- Speed: add your question to `cli/bench.ts`, and see in `made-up/generate.ts` that some games have what it asks for. Then `npm run bench -- --name=mine --fill` once, and without `--fill` after each change. It fills `goodplay_bench_mine` with 400,000 games in 6 minutes. Drop it when you are done. A page's queries take under 100 ms, see [performance.md](../performance.md)

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| The same search gave 68 games one time and 131 the next, because many were equally good | End every order with `game_id`, also inside a `limit` in the middle of a query | catalog |
| A filter was measured on made-up games that all lacked it, so its empty answer looked fast | See that your question finds games before you believe its time, and ask for something rare too: real data has years with three games | By eye |
| A rare platform read the whole catalog to fill one page | Filter first, then sort: `mostGames` | bench |
| Two conditions joined by `or` compared every item with every game, for minutes | Two joins and a `union` | By eye. Try it on real data |
| Right after an import Postgres planned with old counts and took minutes | `analyze` a table that you just filled | bench |
| "At least 80" left out games that show 80, because 79.6 is less | Compare with half a point less. Pages show rounded scores | catalog |
| The day early access began counted as the release of 6,258 games | Take dates from `releases.ts`, never from IGDB's first date | catalog |
