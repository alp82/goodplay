# GoodPlay

A catalog of all video games with one score from critics and players, found by name, by feel or by somebody's own taste. [README.md](README.md) has the setup and every command.

| Before you | Read |
|---|---|
| add something | its page in [docs/recipes/](docs/recipes/README.md). `npm run new -- page <name>` makes the usual files |
| look for something | [docs/map.md](docs/map.md): the parts, the flow, and what newcomers break |
| build what people see | [docs/liked.md](docs/liked.md), then the part of [docs/look.md](docs/look.md) that you change |
| change a number | [docs/numbers.md](docs/numbers.md) |
| change what counts as one game, a score, a search, or correct a game by hand | [docs/catalog-quality.md](docs/catalog-quality.md). `npm run audit` says what got worse |
| use a term, or write a word on a page | [CONTEXT.md](CONTEXT.md), and [docs/recipes/language.md](docs/recipes/language.md): each text stands in English and in German |
| change how games are found or compared | [docs/feel.md](docs/feel.md), [docs/taste.md](docs/taste.md) or [docs/fingerprints.md](docs/fingerprints.md). `npm run judged` says whether the results got worse, and [docs/judged.md](docs/judged.md) which questions nobody may read |
| put it online, or change how the server runs | [docs/going-online.md](docs/going-online.md) |
| touch signing in or an `account…` table | [docs/accounts.md](docs/accounts.md) |
| change how often a source is asked, or what is backed up | [docs/upkeep.md](docs/upkeep.md) |
| show something from a source | [docs/research/game-data-sources.md](docs/research/game-data-sources.md) |

## Check

`npm run verify` says whether a change is fine: it runs what the change can have broken, and says how to mend it. Run it before you hand over. A new rule that a program can check goes there too ([docs/verify.md](docs/verify.md)). One test: `npx vitest run test/scoring.test.ts`, after `npm run db:test`.

**In a new worktree, first write a `.env` whose `DATABASE_URL` names `goodplay_demo`.** Without it no command starts. Only `db:migrate`, `import`, `demo` and `upkeep` apply migrations, and one that reached `goodplay`, the real catalog, stays there. `fingerprint_answers` and the `account…` tables in it can't be fetched again: before anything that could touch them, make a backup from the checkout of `main`, with `npm run fingerprint -- backup` and `npm run accounts -- backup`.

## Rules that a program can't check for you

- **OpenCritic and Metacritic data never enters**, not even through another source. Their terms forbid it.
- **Of a Steam review only the totals are kept.** Text and author are personal data.
- **What somebody says about games is stored only in their account, and never logged.** It never stands in an address, because addresses end up in logs. Without an account the server forgets it with the answer.
- **Of a person only a number and an address are stored.** An address that nobody has confirmed opens, joins and makes no account.
- **A page never explains how it works.** If it needs a sentence for that, change the page.
- **How well a game fits somebody is said in words**, never as a number or in the ring. Those belong to critics and players.
- **A combined score needs both sides**, and is null otherwise. `rank` only sorts and is never shown.
- **A made-up score says so.** `<Score>` does it. Put `<MadeUp />` beside any score shown without it.
- **Every page credits IGDB with a link**, and Steam's numbers stand beside Steam's credit. No `nofollow`.
- **Sources have limits for all programs together.** Go through their clients in `core/`, one import at a time. They name the program and no person.
- **An applied migration is never edited.** Add the next number.
- **After a change to a rule, `npm run rebuild` applies it.** Until then pages show what the old one gave.
- **The repository is public.** No keys, names, mail addresses, local paths or cover art.
- **A recipe that is wrong gets mended** in the commit that shows it.
