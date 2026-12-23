# Speed with 400,000 games

Measured on 23 December 2026 with `npm run bench -- --fill`. The games are generated and marked as made up. They live in a database of their own, `goodplay_bench`.

- 400,000 games, of which 339,876 are listed and the rest are editions and add-ons
- 598,671 names to search, 1.6 GB in total
- Postgres 18 in Docker with 2 processor cores and 2 GB of memory, on a desktop computer that was busy with other work at the time

Each time covers the database queries of one page, without rendering it.

| Page or query | Runs | Median | 95% under | Slowest |
|---|---:|---:|---:|---:|
| Start page | 40 | 1 ms | 2 ms | 24 ms |
| Game page | 74 | 2 ms | 13 ms | 33 ms |
| Catalog, each order | 24 | 2 ms | 4 ms | 45 ms |
| Catalog, last countable page | 8 | 9 ms | 47 ms | 47 ms |
| Catalog, one filter | 20 | 7 ms | 21 ms | 21 ms |
| Catalog, several filters | 16 | 2 ms | 18 ms | 18 ms |
| Search, full name | 74 | 50 ms | 155 ms | 251 ms |
| Search, first letters | 74 | 26 ms | 126 ms | 152 ms |
| Search, words run together | 74 | 33 ms | 85 ms | 130 ms |
| Search, two typos | 74 | 75 ms | 128 ms | 178 ms |
| Search, common words | 20 | 62 ms | 117 ms | 117 ms |
| Search with filters | 74 | 42 ms | 153 ms | 181 ms |

Calculating everything again takes about three minutes. Most of that is finding similar games. On the real catalog of 355,991 games it took 2 minutes 45 seconds on 23 December 2026, of which similar games were 2 minutes 30 seconds.

## Whole pages with the real catalog

Measured on 23 December 2026 against `npm start` with 355,991 real games, on the same busy computer. Each time covers a whole answer, 24 runs each: queries, choosing the size and place of every cover, and rendering.

| Page | Median | 95% under | Slowest |
|---|---:|---:|---:|
| Start page | 46 ms | 60 ms | 63 ms |
| Start page, critics or players picked | 50 ms | 71 ms | 81 ms |
| All games | 11 ms | 14 ms | 15 ms |
| All games, best first | 10 ms | 13 ms | 14 ms |
| All games, best first for critics or players | 10 ms | 16 ms | 19 ms |
| All games, one filter | 15 ms | 23 ms | 24 ms |
| Search | 12 ms | 18 ms | 19 ms |
| Nothing found | 33 ms | 41 ms | 50 ms |
| Game page, with or without a scene | 8 ms | 12 ms | 22 ms |

Picking a side on a page that is open takes no answer from the server, except for the highest scores first and for "At least … points". There the list itself changes.

## Finding by feel

The server keeps all fingerprints in memory, because a search compares every one of them. Measured on 23 December 2026 with the built server on the same busy computer. The 20,000 were made from the real ones, with the scores changed a little.

| Fingerprints | First search after the start | Memory | At most | A search, median | Slowest of 42 |
|---:|---:|---:|---:|---:|---:|
| none | 0.3 s | 105 MB | 139 MB | 8 ms | 20 ms |
| 1,400 | 0.8 s | 199 MB | 269 MB | 32 ms | 118 ms |
| 20,000 | 3.9 s | 396 MB | 443 MB | 104 ms | 197 ms |

- **All other pages answer before the fingerprints are there.** They share the server with the reading, so with 20,000 a list took 0.8 s in the first seconds. Until then similar games go by genre and keywords only.
- **New fingerprints are taken in every ten seconds** while pages are served. With 20,000 and a new one every two seconds, 95% of the searches took less than 185 ms, the slowest took 358 ms, and memory reached 536 MB.

## Somebody's own taste

Everything about a taste is worked out for each question, because nothing about a person is kept. Measured on 23 December 2026 with 2,400 real fingerprints and the built server, on the same busy computer: 24 invented lists of 10 to 100 games, none of them asked before.

| Question | Median | Slowest of 24 | Answer |
|---|---:|---:|---:|
| Games for you: portrait, wall and reasons | 126 ms | 206 ms | 98 kB |
| The next games at the start | 94 ms | 160 ms | 14 kB |
| How well one game fits | 68 ms | 117 ms | 1 kB |
| Finding by feel, for somebody | 91 ms | 145 ms | 27 kB |

- **Most of it is comparing games.** The server keeps the last 400 games it compared with all others, so for 60 games it calculates 160 ms the first time and 35 ms after that. New fingerprints make all comparisons necessary again.
- **Memory:** 269 MB after the start, and 322 MB after 140 such questions. In a minute with 1,175 of them, while new fingerprints arrived, it was 411 MB at most. Each game with a fingerprint takes 5 kB more than for finding by feel. With 20,000 fingerprints (made from the real ones, as above) that is 100 MB, and the kept comparisons and all the rest took another 56 MB.
- **It takes turns with all other pages.** Somebody with 200 games keeps the server busy for 0.3 s, and with 20,000 fingerprints for 2.4 s. So it goes on with other answers after each game that is compared and each reason. A list that takes 11 ms alone took 63 ms while people with 200 games asked without a break. Before, it took 380 ms.

## What keeps it fast

- **`catalog` holds one flat row per listed game.** Every order, and the highest scores of each side, has an index that ends in `game_id`, so a page of results is read straight from it.
- **Rare filters are applied before sorting.** Walking the popular games in order until 24 for the Vectrex turn up would read the whole catalog. `terms.game_count` tells how rare a filter is.
- **Counting stops at 10,000.** Beyond that the page says "More than 10,000 games".
- **The start page counts nothing.** The rebuild writes its two numbers into `catalog_counts`.
- **A search tries the cheapest reading first.** Names as typed come from a trigram index, and names typed without their spaces from an ordinary one. Only when they are few are rare words looked up in `search_words` as misspelled ones, and common words only when that found nothing either. Last, whole names are compared by how many groups of three letters they share.
- **Words like "the" are looked for in 20,000 games only**, the first in the order that was asked for. That is when all typed words have three letters at most and more than 10,000 names have them. The first pages are the same as if all names had been put in order, and the page says "More than … games".

## Where it is slow

Every search that takes more than a tenth of a second has to compare many names: a name that hardly any game has, two typos, or a piece that thousands of names contain. The worst was a common word alone. On the real catalog "the" took 190 to 400 ms, depending on what else the computer did. Looked for in 20,000 games only, it takes 70 to 170.

## Measure again

```sh
npm run bench -- --fill   # generates the games, about 6 minutes
npm run bench             # measures only
```

Do this after changing a query, an index or a table that the pages read. Real names spread differently than generated ones, so try the change on an imported catalog too.
