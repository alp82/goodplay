# Verify

`npm run verify` says whether a change is fine. Run it before you hand over, and again after each fix, until the last line begins with `verify: ok`.

```sh
npm run verify                    # what differs from main, committed or not, and what builds on it
npm run verify -- --base=HEAD     # only what isn't committed yet
npm run verify -- --list          # what would run and why, without running it
npm run verify -- --all           # everything. Run it on main before a push
```

A small change takes 5 to 20 seconds. More than twelve test files are a big job. Where the computer has a queue for those (a program called `heavy`), they wait for their turn, and that time is told apart.

## What runs

| Row | What it checks |
|---|---|
| guards | The rules of [AGENTS.md](../AGENTS.md) and [look.md](look.md), always for the whole repository |
| lint | The files that you changed |
| types | The whole project, when code changed |
| build | How much each page weighs, when a page builds on the change. It builds into a folder of its own, so a site that runs from `builds/` goes on |
| tests | Every test that imports what you changed, over any number of steps, the nearest first |

The quick rows and the twelve nearest test files come first. The other tests wait until those are fine.

The tests have a database server of their own in memory. `npm run verify` starts it, and `npm run db:test` does the same for `npx vitest run test/scoring.test.ts`. They never touch your catalog. Each run begins by dropping the databases that killed runs have left there.

GitHub runs `--all` for every push and pull request, without secrets: [`.github/workflows/verify.yml`](../.github/workflows/verify.yml).

Whether `npm run new` still makes files that work shows with `--all`, and when `scaffold/` changes.

It doesn't look at pages. How something looks and moves is for your eyes, and [look.md](look.md) says what to look for.

## When it fails

Below a failed row stands every place, and how to mend it. More about some:

| It says | Do this |
|---|---|
| `complexity`, `max-depth` | Return early, or give the branches a function with a name of their own. A chain of `if` is often a table |
| `max-lines-per-function`, `max-lines` | Cut where the subject changes |
| `max-params` | Pass one object with names |
| `no-explicit-any`, `ban-ts-comment` | Use `unknown` and find out what it is |
| `no-non-null-assertion` | Handle the case that it's missing. `list[index]!`, `list.at(-1)!`, `list.pop()!` and `ref.current!` are allowed |
| `no-console` | A page logs nothing: a log could hold what somebody said about games. The server writes through `core/log.ts`, which names only the kind of an error |
| `no-cycle` | Move what both need into a third file |
| `goodplay(doors)` | Import from a door of that part of `core/`, or make the file one in `verify/doors.ts`. A new part has one door, its `index.ts` |
| `A page never explains how it works` | Change the page, not the sentence |
| `The scripts of … weigh …` | Look at what came along. Often one import brings a whole part |
| `The guard looks in the wrong place` | What it guards was renamed. Teach the guard the new name |
| `The database for tests can't be started` | Start Docker, or name another server in `TEST_DATABASE_URL` |
| A test that fails only sometimes | Find what it waits for. A test never sleeps: `steppedClock` in `test/support/world.ts` is a clock that it moves itself |

## Limits that only get better

Older code breaks some of the rules. How often is written down, and may only fall:

- `verify/lint-baseline.json`: by file and rule. A file that isn't in it breaks none. What was too large already may grow by a twentieth.
- `verify/budget.json`: the most that a page may weigh, in kB as it travels. `answers` are measured on the made-up catalog.
- `verify/texts-from-before.json`: older texts that explain the interface.
- `core/judged/lists/limit.json`: how good the recommendations are, by question. This one is the other way round, and must not fall by more than a point. `npm run judged -- save` writes it, see [judged.md](judged.md).

After you cleaned something up or moved a file, run `npm run lint -- --update-baseline`. It only lowers counts and takes out texts that are gone. The budget is edited by hand.

Sometimes a limit has to rise: a page got something that is worth its weight, or a branch from before these rules is merged. Then a commit says why in a line of its own, `Limit-Raised: the map on the start page`, and `npm run lint -- --accept-new` writes down what the code has now.

## Would a test notice?

```sh
npm run holes                          # breaks the lines that you changed, one at a time
npm run holes -- core/scoring/score.ts # every line of a file
```

It works in copies outside of the project: leaves out a condition or a call, turns a comparison round, makes a number a hundred times larger. Then it runs the nearest tests and names what none of them noticed. It never fails. Write a test where the line keeps a promise, and leave the others. Seven broken versions take half a minute, and it tries forty at most.

## Add a guard

A rule that a program can check belongs into `verify/guards/`, as an entry with three parts:

- `says`: what holds, as a sentence.
- `mend`: what to do about it.
- `find`: every place where it doesn't hold, each with the name of its file.

A rule about what a page shows is a test instead: `test/every-page.test.ts` opens each page of `app/routes.ts`.

Wrap what the guard looks at in `atLeast(…)`. Otherwise it goes silent when a name changes. Then prove it: break the rule, see it fail with words that would help you, and put it back.

When the list of traits changes, `node verify/save-list.ts` writes `verify/traits.json` from the database that `.env` names. It only reads there.
