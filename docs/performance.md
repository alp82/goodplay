# Speed with 400,000 games

Measured on 23 December 2026 with `npm run bench -- --fill`. The games are generated and marked as made up. They live in a database of their own, `goodplay_bench`.

- 400,000 games, of which 339,876 are listed and the rest are editions and add-ons
- 598,671 names to search, 1.6 GB in total
- Postgres 18 in Docker with 2 processor cores and 2 GB of memory, on a desktop computer that was busy with other work at the time

Each time covers the database queries of one page, without rendering it.

| Page or query | Runs | Median | 95% under | Slowest |
|---|---:|---:|---:|---:|
| Start page | 40 | 1 ms | 5 ms | 33 ms |
| Game page | 74 | 2 ms | 6 ms | 22 ms |
| Catalog, each order | 24 | 2 ms | 4 ms | 31 ms |
| Catalog, last countable page | 8 | 9 ms | 16 ms | 16 ms |
| Catalog, one filter | 20 | 8 ms | 17 ms | 17 ms |
| Catalog, several filters | 16 | 2 ms | 12 ms | 12 ms |
| Search, full name | 74 | 50 ms | 125 ms | 195 ms |
| Search, first letters | 74 | 32 ms | 156 ms | 177 ms |
| Search, words run together | 74 | 35 ms | 77 ms | 136 ms |
| Search, two typos | 74 | 60 ms | 107 ms | 154 ms |
| Search, common words | 20 | 64 ms | 132 ms | 132 ms |
| Search with filters | 74 | 42 ms | 129 ms | 150 ms |

Calculating everything again takes about three minutes. Most of that is finding similar games. On the real catalog of 350,067 games it took 3 minutes 48 seconds on 23 December 2026, of which similar games were 2 minutes 45 seconds.

## Whole pages with the real catalog

Measured on 23 December 2026 against `npm start` with 355,991 real games, on the same busy computer. Each time covers a whole answer, 24 runs each: queries, choosing the size and place of every cover, and rendering.

| Page | Median | 95% under | Slowest |
|---|---:|---:|---:|
| Start page | 9 ms | 12 ms | 12 ms |
| Start page, critics or players picked | 10 ms | 15 ms | 36 ms |
| All games | 11 ms | 14 ms | 15 ms |
| All games, best first | 10 ms | 13 ms | 14 ms |
| All games, best first for critics or players | 10 ms | 16 ms | 19 ms |
| All games, one filter | 15 ms | 23 ms | 24 ms |
| Search | 12 ms | 18 ms | 19 ms |
| Nothing found | 33 ms | 41 ms | 50 ms |
| Game page, with or without a scene | 8 ms | 12 ms | 22 ms |

Picking a side on a page that is open takes no answer from the server, except for the highest scores first and for "At least … points". There the list itself changes.

## Finding by feel

A search compares every fingerprint, so they all stay in memory: once in the thread that makes the pages, and once in each of the two workers that calculate ([the map](map.md#the-parts)). Measured on 23 December 2026 with the built server on the same busy computer, on a copy of the real catalog. The 20,800 were made from the real ones, with the scores changed a little.

| Fingerprints | First answer after the start | Memory after about 50 to 90 long lists | A search, whole page, median | Slowest of 42 |
|---:|---:|---:|---:|---:|
| 8,453 | 3.4 s | 650 MB | 21 ms | 73 ms |
| 20,800 | 4.8 s | 960 MB | 50 ms | 113 ms |

- **A worker takes about 190 MB** of that with 8,453 fingerprints, and 290 MB with 20,800. Sharing one copy was tried and left out: Node frees such memory late, and after 40 new copies of 50 MB it still held 2 GB.
- **All other pages answer before the fingerprints are there.** Until then similar games go by genre and keywords only.
- **New fingerprints are taken in every minute** while pages are served. After that everything has to be compared again.

## Somebody's own taste

Everything about a taste is worked out for each question, because nothing about a person is kept. Measured on the same day in the same way: 24 invented lists of 10 to 100 games, none of them asked before.

| Question | With 8,453, median | Slowest of 24 | With 20,800, median | Slowest of 24 | Answer |
|---|---:|---:|---:|---:|---:|
| Games for you: portrait, wall and reasons | 126 ms | 344 ms | 340 ms | 691 ms | 92 kB |
| The next games at the start | 129 ms | 177 ms | 286 ms | 445 ms | 12 kB |
| How well one game fits | 55 ms | 162 ms | 231 ms | 336 ms | 1 kB |
| Finding by feel, for somebody | 87 ms | 126 ms | 213 ms | 358 ms | 27 kB |

**A long list takes 0.2 ms for each of its games and each 1,000 fingerprints.** So 200 games take 0.4 s with 8,453 fingerprints and 0.7 s with 20,800. Up to half of that is comparing, at 0.08 ms. The rest is learning from it and choosing the wall. Each worker keeps the last 400 games that it compared with all others, so games that many people name cost nothing the second time.

A list holds up nobody else. Here eight strangers send lists of 200 different games, each the next one as soon as the last is answered. "Before" is one thread for everything, and a comparison that looked at every aspect of every game.

| While they ask | Before, median | Slowest | Now, median | Slowest | Nobody else there |
|---|---:|---:|---:|---:|---:|
| How the score works, 8,453 fingerprints | 1,104 ms | 8,683 ms | 11 ms | 37 ms | 8 ms |
| All games, 8,453 | 3,083 ms | 6,868 ms | 13 ms | 40 ms | 15 ms |
| One of their lists, 8,453 | 22,876 ms | 22,880 ms | 1,475 ms | 1,634 ms | 374 ms |
| How the score works, 20,800 | 2,788 ms | 2,995 ms | 11 ms | 48 ms | 6 ms |
| All games, 20,800 | 6,590 ms | 7,335 ms | 15 ms | 63 ms | 14 ms |
| One of their lists, 20,800 | no answer | | 3,213 ms | 4,361 ms | 674 ms |

**Ten questions find a place at once:** two that are worked out and eight that wait. All others get a 503, 95% of them within 5 ms, and the page offers to try again. When 24 strangers asked, 2,055 were turned away in 15 seconds, and "All games" still took 14 ms.

**One network has all places only while nobody else asks.** When 24 requests at once came from one, somebody from another network sent one list after the other. Before, 47 of their 53 were turned away. Now all 24 were answered, in 605 ms (median) and 1,059 ms at most. With nobody else there it was 435 ms.

## What keeps it fast

- **`catalog` holds one flat row per listed game.** Every order, and the highest scores of each side, has an index that ends in `game_id`, so a page of results is read straight from it.
- **Rare filters are applied before sorting.** Walking the popular games in order until 24 for the Vectrex turn up would read the whole catalog. `terms.game_count` tells how rare a filter is.
- **Counting stops at 10,000.** Beyond that the page says "More than 10,000 games".
- **The start page and the whole list count nothing.** The rebuild writes their numbers into `catalog_counts`. Without a search or a filter "All games" says the one from there, and still pages through 10,000 at most.
- **A search tries the cheapest reading first.** Names as typed come from a trigram index, and names typed without their spaces from an ordinary one. Only when they are few are rare words looked up in `search_words` as misspelled ones, and common words only when that found nothing either. Last, whole names are compared by how many groups of three letters they share.
- **The words of all names are in memory**, a quarter of a million of them in the order of their letters. A typed word is compared with all in a few milliseconds, because words with the same beginning are compared only once with it ([`known-words.ts`](../core/catalog/known-words.ts)). The database did it before, once for every word of a sentence and at every pause of typing. A suggestion for `/feel` took 204 ms then and takes 56 ms now, and two cores give 31 to 44 a second instead of 5. Both were measured on the same busy computer, right after each other.
- **Words like "the" are looked for in 20,000 games only**, the first in the order that was asked for. That is when all typed words have three letters at most and more than 10,000 names have them. The first pages are the same as if all names had been put in order, and the page says "More than … games".

## Where it is slow

Every search that takes more than a tenth of a second has to compare many names: a name that hardly any game has, two typos, or a piece that thousands of names contain. The worst was a common word alone. On the real catalog "the" took 190 to 400 ms, depending on what else the computer did. Looked for in 20,000 games only, it takes 70 to 170.

## Measure again

```sh
npm run bench -- --fill   # generates the games, about 6 minutes
npm run bench             # measures only
```

Do this after changing a query, an index or a table that the pages read. Real names spread differently than generated ones, so try the change on an imported catalog too.

```sh
npm run build && npm run load          # how the built site holds up while eight strangers ask, and somebody else from another network, half a minute
npm run load -- --strangers=24         # more than the queue holds
npm run load -- --fill=20800           # adds made-up fingerprints. Only on a copy
```

Do this after changing how games are compared, or anything in `app/calculating/`. It reads the database that `.env` names, and needs a few hundred fingerprints there.
