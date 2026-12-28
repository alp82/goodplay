# Verify

`npm run verify` says whether a change is fine. Run it before you hand over, and again after each fix, until the last line begins with `verify: ok`.

```sh
npm run verify                    # what differs from main, committed or not, and what builds on it
npm run verify -- --base=HEAD     # only what isn't committed yet
npm run verify -- --list          # what would run and why, without running it
npm run verify -- --all           # everything here, including all browser looks
npm run verify -- --all --part=code # one of the parts that GitHub checks at the same time
```

A small change takes 5 to 20 seconds. More than twelve test files and all browsers are a big job. Where the computer has a queue for those (a program called `heavy`), they wait for their turn, and that time is told apart.

## What runs

| Row | What it checks |
|---|---|
| guards | The rules of [AGENTS.md](../AGENTS.md) and [look.md](look.md), always for the whole repository |
| lint | The files that you changed |
| types | The whole project, when code changed |
| build | How much each page weighs, in English and in German, and that none sends a text of the other language, when a page builds on the change. It builds into a folder of its own, so a site that runs from `builds/` goes on |
| tests | Every test that imports or reads what you changed, over any number of steps, the nearest first |
| browser | The affected pages and journeys, unless the change reaches every page |

When a change reaches every page, local `npm run verify` runs guards, lint, types, the build and the selected tests. It lists the browser looks without opening a browser and prints `SKIPPED browser` with the count left to GitHub. A local `verify: ok` then covers only the checks run here. Use `npm run verify -- --all` to include every look locally, or `npm run test:browser` for just the browsers. Explicit parts still run exactly their share.

The quick rows and the twelve nearest test files come first. The other tests and the browsers wait until those are fine.

The tests have a database server of their own in memory. `npm run verify` starts it, and `npm run db:test` does the same for `npx vitest run test/scoring.test.ts`. They never touch your catalog. Each run begins by dropping the databases that killed runs have left there.

Nothing else of your own reaches them either. [`test/support/server.ts`](../test/support/server.ts) sets every name of `.env.example` and of your `.env` for all tests, the browsers too: made-up keys for Google, Discord and mail, and nothing for the sources. So pages are weighed with all buttons, as people get them online. Only `TEST_DATABASE_URL` counts.

GitHub runs `--all` for every push and pull request, without secrets: [`.github/workflows/verify.yml`](../.github/workflows/verify.yml). It cuts it into the parts of [`verify/parts.ts`](../verify/parts.ts) and gives each a computer of its own: `code` is everything without a browser, and each browser has shares of the looks, such as `firefox-1`. The job `verify` comes last and is fine only when all of them are. What goes online waits for that one. Pictures of what fails lie at the run as `pictures-firefox-1` and so on.

A part should need less than half of its limit there, 600 seconds for looks. When one comes near it, raise `SHARES` and name the new parts in the workflow. A guard compares the two.

Whether `npm run new` still makes files that work shows with `--all`, and when `scaffold/` changes.

## In a browser

[`test/pages.ts`](../test/pages.ts) lists every page with each way that it can look, and [`test/browser/journeys/`](../test/browser/journeys/) has what people do on them. [A recipe](recipes/browser-test.md) says how to add one.

```sh
npm run test:browser                              # everything, about 16 minutes on a busy six-CPU slot
npm run test:browser -- --grep @feel              # one page, and the journeys through it
npm run test:browser -- journeys/feel --headed    # to watch it
```

Each page is opened in Chromium, on a computer and on a phone with "reduce motion". It fails when:

- the console has an error or a warning, a request fails, or the page asks anybody but us
- something sticks out sideways at 320, 390, 768, 1280 or 2560 pixels
- [axe](https://github.com/dequelabs/axe-core) finds something, such as words with too little contrast or a button without a name
- Tab doesn't reach something that can be pressed, or the focus can't be seen, or lies below something else
- something is lower or narrower than 24 pixels, or the next thing that can be pressed is nearer than a thumb is wide (40), or something moves although less motion was asked for

The journeys run in Chromium, Firefox and WebKit, which is what Safari is made of. So do the German pages, because their long words fill a place to the last pixel, and each browser sets type a little differently. They also cut the server off, hold answers back, and fill up or block the storage.

For German, each browser compares the English and German wording at 320, 390, 1440 and 2450 pixels. Once the German page stands still at a width, it checks both crowded words and sideways overflow before resizing.

A run looks at the finished build, on a server and a database of its own with the made-up catalog, and clears both away in whatever way it ends. The covers are drawn by the test. What fails is not tried again, with one exception: Chromium lets go of its connections when another program on the computer adds a network, as containers do. The browsers come once with `npx playwright install chromium firefox webkit`, in the version of `package-lock.json`.

WebKit comes ready for Ubuntu. Where it doesn't start, the run names the library that it lacks and leaves its journeys out, and GitHub still runs them. Put the library into `~/.cache/goodplay/webkit-libs` and they run here too, such as `libicudata.so.74`, `libicui18n.so.74` and `libicuuc.so.74` from Ubuntu 24.04.

Firefox draws [the planet](look.md#the-planet) only where there is a screen, also without a window. On a server without one it says `Exhausted GL driver options`, and `xvfb-run --auto-servernum npm run verify` gives it a made-up screen, as GitHub's check does. No graphics card is needed. On GitHub Chromium uses that screen, too, and lets Mesa draw: its own way takes four times as long for a planet.

**What it can't show.** A phone here is a small window with a finger. There is no keyboard that covers half of the page, no notch, no swipe to go back, and WebKit on Linux isn't Safari on an iPhone. A made-up controller presses like a real one, and nobody knows whether yours has the same buttons. Nothing says whether a page is pretty, or moves well: that is for your eyes, and [look.md](look.md) says what to look for.

## When the browser run stops early

A local run shares one build and one set of test servers across the three browsers. With `npm run verify -- --all` the browsers have 30 minutes together. A smaller local selection or a GitHub browser part has 10 minutes. Each look still has 90 seconds. Time in the queue is separate.

If the run stops after the looks have been listed, verify fails and gives the counts and the path to a JSON report in `node_modules/.cache/verify/`. Under `looks`, each entry names the browser, file and look. A look marked `running` started but never gave a result. One marked `never ran` hadn't started. The report also keeps the faults and commands to run them again. Successful runs remove their reports.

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
| `The styles of a page reach nothing on a page that goes without them` | The browser keeps the styles of a page that somebody has left. Two pages had a `.shelf`, and after the sign-in the one on For you had no height. Name one of them anew, or begin the selector with a class of its own page. The guard goes by names alone ([`style-reach.ts`](../verify/style-reach.ts)): it doesn't see a class that comes in a variable |
| `says it in one language` | [Write it in both](recipes/language.md) |
| `It says the same as in English` | The German page has an English text. A name that both share goes into `test/support/german.ts` |
| `needs … pixels and has …`, `are … pixels apart`, in German | Take a shorter word. German has less room than you think at 390 pixels |
| `The guard looks in the wrong place` | What it guards was renamed. Teach the guard the new name |
| `The database for tests can't be started` | Start Docker, or name another server in `TEST_DATABASE_URL` |
| `Picture: …` below `browser` | That is what stood on the screen. The line after it runs that test alone |
| `Tab never comes to …`, `… doesn't show that it has the focus` | Look at it with the keyboard alone. `:focus-visible` in `app/app.css` draws the frame, so something takes it away or covers it |
| `Exhausted GL driver options`, in Firefox only | `xvfb-run --auto-servernum npm run verify` |
| The same with `EGL_LOAD_3` | Install EGL: `libegl1` and `libgles2` on Ubuntu |
| `The browsers that look at the pages aren't on this computer` | `npx playwright install chromium firefox webkit` |
| `No end after 600 s` on GitHub | Run that part alone. If it ends here, GitHub has too much to look at on one computer: raise `SHARES` in `verify/parts.ts` |
| `outside of any test: …` | A program died, or an error came when nobody waited for it any more. The place below says where |
| A test that fails only sometimes | Find what it waits for. A test never sleeps: `steppedClock` in `test/support/world.ts` is a clock that it moves itself |

## Limits that only get better

Older code breaks some of the rules. How often is written down, and may only fall:

- `verify/lint-baseline.json`: by file and rule. A file that isn't in it breaks none. What was too large already may grow by a twentieth.
- `verify/budget.json`: the most that a page may weigh, in kB as it travels. `answers` are measured on the made-up catalog. `later` is what comes only after a page is there, and that nobody waits for: the light at the end of a page and the effects of the planet of words.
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

A rule about what a page shows is a test instead: `test/every-page.test.ts` reads what the server sends for each page, and `test/browser/every-page.spec.ts` looks at it.

Wrap what the guard looks at in `atLeast(…)`. Otherwise it goes silent when a name changes. Then prove it: break the rule, see it fail with words that would help you, and put it back.

When the list of traits changes, `node verify/save-list.ts` writes `verify/traits.json` from the database that `.env` names. It only reads there.
