# Goodplay

A catalog of all video games with one score from critics and players. [README.md](README.md) has the setup and every command.

Read before you change:

- the meaning of a term, or a word on a page: [CONTEXT.md](CONTEXT.md)
- a source, or what we may show from it: [docs/research/game-data-sources.md](docs/research/game-data-sources.md)
- a page's look, its motion, or the size of a cover: [docs/look.md](docs/look.md)
- fingerprints: [docs/fingerprints.md](docs/fingerprints.md)
- finding by feel, how alike two games are, or a number in `core/feel/`: [docs/feel.md](docs/feel.md)
- how a taste is learned, or a number in `core/taste/`: [docs/taste.md](docs/taste.md)
- signing in, somebody's stored list, or a table whose name begins with `account`: [docs/accounts.md](docs/accounts.md)
- a query on `catalog` or `search_names`: [docs/performance.md](docs/performance.md)

## Checks

`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. One file: `npx vitest run test/scoring.test.ts`. Tests need `npm run db:up`.

## Structure

- `core/`: import, matching, scoring, similarity and catalog queries. Plain TypeScript on Postgres.
- `cli/`: the commands. They only read arguments and call `core/`.
- `app/`: the pages, on React Router. Loaders call `core/catalog/`.
- `app/wall/`: how big a cover is and where it hangs. Plain TypeScript, the same on the server and in the browser.
- `core/feel/`: finding games by how they feel, and how alike two games are. Pages import from its `index.ts`.
- `core/taste/`: what follows from what somebody said about games. `app/taste/store.ts` keeps what they said, in their browser.
- `core/accounts/`: signing in, on better-auth, and somebody's list on the server. `app/account/` keeps the list in a browser and the one in the account the same.
- `made-up/`: invented games, and fake IGDB, Steam and Wikidata servers for tests and the demo. `fake-ways.ts` plays Google, Discord and Steam for signing in, and `fake-mailbox.ts` a mail service.
- `app/serve.ts`: the server of the finished site.

`core/`, `cli/` and `made-up/` stay free of the web framework. Lint enforces it. Node runs their `.ts` files directly, so imports end in `.ts` and syntax that needs compiling, such as enums, doesn't work.

## Data flows one way

1. `core/igdb/`, `core/steam/` and `core/wikidata/` store what a source said: `games`, `external_ids`, `observations`, `wikidata_items`, `wikidata_names`, `wikidata_links`.
2. `core/rebuild.ts` calculates the rest: the decisions in `external_ids`, `foldings`, `game_scores`, `catalog`, `search_names`, `search_words`, `similar_games`.

Fingerprints have a flow of their own: writers' answers are kept in `fingerprint_answers`, and `core/fingerprint/settle.ts` calculates `fingerprints` from them. No code there knows a particular trait. `core/feel/` does: its words, blends and weights name traits, and `npm run feel` lists those that a new list no longer has.

People and their lists are apart from all this: no import and no rebuild touches the tables whose names begin with `account`, and those refer to nothing in the catalog.

Pages read the calculated tables. To change a score, change the rule in `core/scoring/score.ts` and run `npm run rebuild`. To change which reasons a similar game can have, change `core/similarity/vocabulary.ts` and rebuild too. An observation keeps the raw value: a new value ends the old row and adds one.

## Rules

- **OpenCritic and Metacritic data never enters**, not even through another source. Their terms forbid it. Wikidata has their ids and scores, so `core/wikidata/items.ts` names every property it asks for, and theirs are not among them.
- **From a Steam review answer only the totals are kept.** Its text and author are personal data, and `core/steam/client.ts` drops them before anything else sees them.
- **What somebody says about games is stored only in their account, and never logged.** Without an account their browser keeps it and sends it in the body of a `POST` to `/taste/…`, and nothing learned about somebody outlives the request. It never stands in an address, because addresses end up in logs. That is also why `react-router.config.ts` sends all routes at once: otherwise the browser asks for them with the address of every link on the page. The answer is `no-store`, and an error logs no more than its name. It is gone with the account. `test/taste-pages.test.ts` checks this, so a new answer about somebody's own games goes into `app/routes/taste.ts` and into that test.
- **An address that nobody has confirmed opens, joins and makes no account**, whichever way it came in. Whoever adds a way to sign in adds it to `test/accounts.test.ts` and `test/accounts-safety.test.ts`.
- **Only a number and an address are stored of somebody**: no name, no picture, no token of Google or Discord, no network address. The tables have no column for them, and stay that way.
- **`accounts` and the tables that belong to it can't be fetched again.** Make a backup with `npm run accounts -- backup` before anything that could touch them.
- **A page never explains how it works.** If it needs a sentence for that, change the page. See [docs/look.md](docs/look.md#nothing-needs-explaining).
- **How well a game fits somebody is said in words**, never as a number or in the ring. Those belong to critics and players.
- **A combined score needs both sides.** `combined` is null otherwise. `rank` is for sorting only and is never shown.
- **A made-up score always says so.** A database holds either real or made-up games (`catalog_origin`), and `<Score>` adds the label. Put `<MadeUp />` beside any score shown without it.
- **Every page credits IGDB with a link**, and Steam's numbers stand beside Steam's credit and link. Links to both stay without `nofollow`.
- **IGDB allows 4 requests a second and 8 open ones, for all programs together.** Go through `IgdbClient`, and run one import at a time. Steam allows 100,000 calls a day.
- **Wikidata gets one question at a time**, and a rest after each. Go through `WikidataClient`. It names the program and no person.
- **IGDB leaves out empty fields**, so a missing field means empty or unknown, not an error. Its ids can point to games that don't exist.
- **`fingerprint_answers` can't be fetched again.** Make a backup with `npm run fingerprint -- backup` before anything that could touch it.
- **An applied migration is never edited.** Add the next number in `core/db/migrations/`.
- **The repository is public.** Credentials belong in `.env` or in files outside the project.

A real catalog takes an hour or more to rebuild from nothing. Work on `npm run demo` data or in a test, and leave the `goodplay` database in place.
