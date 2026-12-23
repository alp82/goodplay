# Speed with 400,000 games

Measured on 22 December 2026 with `npm run bench -- --fill`. The games are generated and marked as made up. They live in a database of their own, `goodplay_bench`.

- 400,000 games, of which 339,878 are listed and the rest are editions and add-ons
- 598,673 names to search, 1.6 GB in total
- Postgres 18 in Docker with 2 processor cores and 2 GB of memory, on a desktop computer that was busy with other work at the time

Each time covers the database queries of one page, without rendering it.

| Page or query | Runs | Median | 95% under | Slowest |
|---|---:|---:|---:|---:|
| Start page | 40 | 65 ms | 77 ms | 81 ms |
| Game page | 74 | 2 ms | 6 ms | 14 ms |
| Catalog, each order | 24 | 3 ms | 5 ms | 20 ms |
| Catalog, last countable page | 8 | 10 ms | 18 ms | 18 ms |
| Catalog, one filter | 20 | 10 ms | 17 ms | 17 ms |
| Catalog, several filters | 16 | 2 ms | 19 ms | 19 ms |
| Search, full name | 74 | 45 ms | 123 ms | 129 ms |
| Search, first letters | 74 | 17 ms | 364 ms | 537 ms |
| Search, words run together | 74 | 31 ms | 72 ms | 81 ms |
| Search, two typos | 74 | 56 ms | 103 ms | 129 ms |
| Search, common words | 20 | 90 ms | 351 ms | 351 ms |
| Search with filters | 74 | 36 ms | 134 ms | 153 ms |

Calculating everything again takes about three minutes. Most of that is finding similar games. On the real catalog of 355,991 games it took 2 minutes 45 seconds on 23 December 2026, of which similar games were 2 minutes 30 seconds.

## Whole pages with the real catalog

Measured on 22 December 2026 against `npm start` with 355,991 real games, on the same busy computer. Each time covers a whole answer, 24 runs each: queries, choosing the size and place of every cover, and rendering.

| Page | Median | 95% under | Slowest |
|---|---:|---:|---:|
| Start page | 58 ms | 73 ms | 76 ms |
| All games | 11 ms | 25 ms | 25 ms |
| All games, best first | 12 ms | 27 ms | 41 ms |
| All games, one filter | 16 ms | 32 ms | 62 ms |
| Search | 20 ms | 55 ms | 59 ms |
| Nothing found | 42 ms | 52 ms | 55 ms |
| Game page | 8 ms | 22 ms | 32 ms |

## Search with the names from Wikidata

Wikidata brings the names to search from 535,445 to about 657,000. Measured on 23 December 2026 on two copies of the real catalog, one without and one with these names, database queries only.

| Search | Runs | Median before | Median after | 95% under before | 95% under after |
|---|---:|---:|---:|---:|---:|
| Full name | 60 | 29 ms | 27 ms | 102 ms | 122 ms |
| First letters | 60 | 5 ms | 6 ms | 57 ms | 48 ms |
| Words run together | 60 | 47 ms | 65 ms | 96 ms | 155 ms |
| A letter missing | 60 | 55 ms | 66 ms | 126 ms | 139 ms |
| Common words | 10 | 48 ms | 50 ms | 300 ms | 293 ms |

The first game found stayed the same for all full names, and for 57 of 60 first letters and misspelled names.

## What keeps it fast

- **`catalog` holds one flat row per listed game.** Every order has an index that ends in `game_id`, so a page of results is read straight from it.
- **Rare filters are applied before sorting.** Walking the popular games in order until 24 for the Vectrex turn up would read the whole catalog. `terms.game_count` tells how rare a filter is.
- **Counting stops at 10,000.** Beyond that the page says "More than 10,000 games".
- **A search tries the cheapest reading first.** Names as typed come from a trigram index, and names typed without their spaces from an ordinary one. Only when they are few are misspelled words looked up in `search_words`, and only after that are whole names compared by how many groups of three letters they share.

## Where it is slow

A single very common word, such as "the" or "a", matches more than 100,000 names, and all of them are ranked. That takes up to half a second here. A search that names the game doesn't have this problem.

## Measure again

```sh
npm run bench -- --fill   # generates the games, about 6 minutes
npm run bench             # measures only
```

Do this after changing a query, an index or a table that the pages read. Real names spread differently than generated ones, so try the change on an imported catalog too.
