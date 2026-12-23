# A table, a migration, a command

First decide what the table is, because that decides everything else:

| The table | Example | Rule |
|---|---|---|
| **Stores** what a source, a writer or a person said | `observations`, `fingerprint_answers` | Can't be made again. Nothing deletes from it by the way |
| **Is calculated** from those | `game_scores`, `similar_games`, `catalog` | Can be thrown away at any time. One function fills it, and `npm run rebuild` runs that |

## A calculated table

**Copy from:** `game_scores`, with [`core/scoring/rebuild.ts`](../../core/scoring/rebuild.ts).

1. **Make the migration:** `npm run new -- migration <name>`. It takes the next number that no branch and no worktree here has. If somebody was promised one, pass yours with `--number=`. *Done when* `npm run demo` applies it.
2. **Write one `rebuild…(tx, …)`** that brings the table to what it should be: insert, update what differs, delete what is gone. *Done when* the test "rebuilding again changes nothing" covers it.
3. **Put it into `rebuildAll`** in [`core/rebuild.ts`](../../core/rebuild.ts), after everything that it reads. Everything there is one transaction, so pages never see half of it.
4. **Think of what changes a single game.** A Steam run calls `rescoreGames` and `refreshCatalogScores` for one game. If your table follows from scores, it has to follow there too.

## A column in `catalog`

`npm run new -- migration <name> --alter=catalog`, then fill it in [`core/catalog/rebuild.ts`](../../core/catalog/rebuild.ts) in **three** places: the `select`, where a new column is the last one, so its value stands after `scoreColumns`; the `on conflict` list; and `refreshCatalogScores` if it follows from scores. What IGDB said about a game is in `games`, and the ids of its terms are in [`core/igdb/terms.ts`](../../core/igdb/terms.ts). *Done when* a test changes the value there, rebuilds, and reads the new one.

## A stored table

- Give each row the time when it was said, and the source. Keep the raw value.
- A table without a reference to `games` has to be named in `emptyDatabase` in [`test/support/database.ts`](../../test/support/database.ts).
- Every table has a place in `TABLES` in `core/backup/parts.ts`, a calculated one too. If nothing could bring its rows back, it gets an entry in `PARTS` too, and that before it gets a page.

## A command

**Copy from:** [`cli/steam.ts`](../../cli/steam.ts).

1. `npm run new -- command <name>`. The command reads arguments and says what happened. The work is in `core/`.
2. **Long work stops at a safe point.** Look at `signal` between two steps, and store each step before the next begins. *Done when* a test aborts it halfway, and the next run ends with the same data.
3. **Two runs at once** are kept apart with `withLock` and a number of its own in [`locks.ts`](../../core/db/locks.ts).
4. Add it to the table in [README.md](../../README.md), with how long it takes.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| A command that only reads ran in a new worktree without `.env`, and would have put its migration into the real catalog | Only a command that brings a catalog up to date passes `migrates` to `run`. [Give the worktree a `.env`](README.md#before-the-first-command) all the same | commands |
| An applied migration was edited, so databases differ | The next number | `npm run verify` |
| Two branches took the same number | `npm run new` looks at all branches and worktrees | `npm run verify`, after merging |
| A new column was added to the `insert` and not to `on conflict`, so it never changed again | All three places | A test that changes the value |
| A command didn't end on Ctrl+C, because connections stayed open | Use `run` from `cli/run.ts` | By eye |
| `delete … cascade` would have taken hours of writing along with a game | No cascade on what can't be made again | fingerprint-safety |
