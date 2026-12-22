# Game fingerprints

A list of traits comes in as a `definition.json`. Writers judge one game after the other by it. The commands hand out the games, check the answers, make one fingerprint out of several answers and keep everything safe. Nothing in the code knows a particular trait.

Run the commands in the project's folder. `npm run fingerprint -- <command>` works too.

## Put a list in place

```sh
node cli/fingerprint.ts check definition.json                          # finds mistakes, touches no database
node cli/fingerprint.ts start definition.json --games=5000 --twice=500
```

- `start` copies the list into the database and lines up the 5,000 best known games, the first 500 of them for two writers each.
- Run it again with other numbers to change that. Every answer stays.
- A list that somebody has worked with can't change under the same version. With a new version, both stand side by side, and writers get the one that was started last.

## Write

```sh
node cli/fingerprint.ts list                                           # all traits, and how to answer
node cli/fingerprint.ts next --writer=writer-1 --count=5               # the next games
node cli/fingerprint.ts submit answers.json --writer=writer-1          # hand them in
```

- **A writer has a name and keeps it**, also after a restart. `next` first gives back what the writer still has in hand, so a crash costs nothing.
- **Games go back after an hour** without a command from the writer. `next --keep-minutes=120` changes that. An answer that comes too late still counts.
- **`submit` takes** one answer, a JSON list, or several answers one after the other, also inside a code block. It stores the good ones and names every mistake in the others. Handing the same file in again changes nothing.
- **An answer that is stored stays.** A different one from the same writer is refused.

For scripts: `next` ends with 0 when there are games, 3 when nothing is left for this writer, and 4 when the last games are with others and it should ask again later. `submit` ends with 1 when something was refused.

## Which games

The best known ones, by popularity. Left out are games that aren't out yet and erotic ones. Editions and add-ons are folded in the catalog already. Ports, remasters and expanded versions share one fingerprint, written for the best known form of the game: IGDB files "Mega Man 2" under "Rockman 2: Dr. Wily no Nazo", and nobody knows that one. A bundle shares the fingerprint of the best known game in it, unless the bundle is better known than all of them. Remakes, mods and standalone expansions are games of their own. `fingerprint_families` holds which game stands for which.

## Several answers

| Kind | What counts |
|---|---|
| Score | The middle one, or halfway between two |
| Flag | More than half say yes. Exactly half: unknown |
| Choices | Each choice by itself, like a flag |

Who can't judge a trait has no say in it. Who barely knows the game doesn't count at all.

Two answers clash in a trait when the scores are five or more points apart, when only one sees a flag, or when their choices have nothing in common. From one clash in twenty traits that either of them found, a third writer gets the game. The limit comes from trials with a list of 400 traits: two writers clashed in one trait of a hundred, and answers about different games in thirty.

```sh
node cli/fingerprint.ts settle                                         # calculates all again, and shows where writers disagree
```

## Watch

```sh
node cli/fingerprint.ts status
```

It shows the games done, in work, refused and clashing, the speed of the last hour, the time left, and a line for each writer. Below that it names writers whose latest 40 answers look careless:

- a quarter of them are nearly the same as another one
- half of the scores are the same number
- they fill in less than half as much as the others
- they barely know far more games than the others
- they are much further off than usual on games that others judged too

## Keep it safe

Every answer is in the database as soon as `submit` says "stored". Stop and start whatever you like: only the games in hand have to be written again.

```sh
node cli/fingerprint.ts backup                                         # backups/fingerprints-<time>.jsonl.gz
node cli/fingerprint.ts restore <file>
```

A backup holds all lists, queues and answers, with the games by their numbers at IGDB. So it also fits a catalog that was built from nothing. `restore` only adds what is missing, and with a damaged file it changes nothing.
