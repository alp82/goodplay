# Recipes

One page for each kind of thing that gets added. It names the example in our code to copy from, the steps, and what went wrong before. Read only the one you need.

| You add | Recipe | Scaffold |
|---|---|---|
| A page, or a new block on a page | [page.md](page.md) | `npm run new -- page <name>` |
| A text, or anything that somebody reads or hears | [language.md](language.md) | |
| A wall of covers, and why each game hangs there | [wall.md](wall.md) | comes with a page |
| A filter, an order, or any question to the catalog | [catalog-question.md](catalog-question.md) | |
| A table, a migration or a command | [table-and-command.md](table-and-command.md) | `npm run new -- migration <name>`, `… command <name>` |
| A source of data | [data-source.md](data-source.md) | `npm run new -- source <name>` |
| A reason why two games are alike, or a word that people search a feel with | [alike-and-words.md](alike-and-words.md) | |
| A trait or a group in the fingerprint | [fingerprint-trait.md](fingerprint-trait.md) | |
| An answer about somebody's own games | [own-games.md](own-games.md) | |
| Something that an account keeps | [account.md](account.md) | |
| Something that moves, or a pixel effect | [motion.md](motion.md) | |
| A browser test, for a page or for what people do on several | [browser-test.md](browser-test.md) | comes with a page |

Running what is there: [the daily update and its backups](../upkeep.md), [accounts](../accounts.md), [fingerprint writers](../fingerprints.md), and `npm run audit` for games and searches that have to be right.

## Before the first command

**Give your worktree a `.env`** with `DATABASE_URL=postgres://goodplay:goodplay@127.0.0.1:15473/goodplay_demo`. `npm run demo` makes that database, and makes it anew for everybody on this computer. Without the line no command starts. `npm run db:migrate`, `import`, `demo` and `upkeep` apply the migrations of their own folder, and all others stop at a database that lacks one. So never name `goodplay` there: your unfinished migration would be in the real catalog for good.

**`npm run feel` and `npm run taste` measure with real games.** On a branch without a migration of its own, put `GOODPLAY_DATABASE=goodplay` in front, and they only read. On any other branch make a copy with `pg_dump` first, and name that.

## How to use one

1. Read the recipe, then the example that it names. Copy how the example does it.
2. Start with the scaffold where there is one. `--dry` says what it would write. It marks everything that needs a thought: `git grep -n --untracked "SCAFFOLD:" -- app cli core test`.
3. A step is finished when its *Done when* is true, and the work when `npm run verify` passes.
4. **By eye** in the last column means that no program notices the mistake. Look for it yourself.

**A recipe that is wrong gets mended in the commit that shows it.** So does one that lacks the mistake you just made: add a row with what to do instead, and what catches it.

## Holds for all of them

- A dev server of your own needs another port: `npm run dev -- --port 15480`. Vite skips the generated folders at the project root, including the cover cache in `pictures/` and the database copies in `backups/`.
- One test file takes ten seconds to a minute: `npx vitest run test/catalog.test.ts`.
- The made-up catalog may lack what you need. Change its rows in your own test and rebuild. One more game in `made-up/catalog.ts` changes counts in many other tests.
- Real data is stranger than ours. When a rule depends on how data is spread, count it on the real catalog, reading only, with one connection. Write the count and its date beside the rule.
- A number that somebody else might want to change goes into [numbers.md](../numbers.md).
