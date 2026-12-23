# Product

<!-- impeccable:product-schema 1 -->

Goodplay helps people find a video game worth playing. It is a sibling of [GoodWatch](https://goodwatch.app), which does the same for movies and shows.

## Platform

web

## Users

The primary user wants a new game and doesn't know which one. They may arrive with nothing but a mood, with a game they loved and want more of, or with one title they heard about and want checked. They play on particular machines, so a game that isn't on theirs is no answer.

A game asks for more than a movie does. It can take many evenings and it is usually bought, so people check before they commit: what kind of game is this, does it run on what I own, and do critics and players agree that it's good?

Many visitors will land on a single game page from a search engine or a shared link. That page has to stand on its own.

## Product Purpose

Take a person from "I want something to play" to one game they feel sure about.

- A catalog of all games, with old, small and mobile ones included, that can be narrowed by platform, genre, theme and year.
- One combined score from critics and players, with every source it came from shown beside it.
- Links out to where the reviews are.
- Similar games, each with the reason it is similar.
- Games by how they feel, and games for somebody's own taste, learned from a few games they have played.

Success is a person leaving with a game to play, not time spent on the site.

## Positioning

One score that shows its parts. Goodplay says how good a game is in one number, and in the same glance shows what critics gave it, what players gave it, how many of each there were, and whether they agree.

## Capabilities and Constraints

What the data allows today is recorded in `docs/research/game-data-sources.md`. In short:

- **We have:** cover, platforms, genres, themes, release date, companies, the IGDB critic average and IGDB player rating (each with its count), Steam review totals, and similar games with the traits they share.
- **We don't have:** review text, quotes, OpenCritic or Metacritic scores, prices, and which critics are behind the IGDB critic average. Never show or imply any of these.
- **Covers are portrait, 3:4.** They are the only picture a game is sure to have, and some games have none.
- **Many games have few votes or none.** Most of a full catalog will be like this, so it is a normal state and not an error.
- **Not every game is on Steam.** Console and mobile games have fewer sources.
- **Goodplay is non-commercial.** The data is used on that basis. Showing a blended score still needs the go-ahead described in the research, and IGDB has to be credited and linked.
- **The first version** is the catalog, the combined score, links to reviews, similar games, finding by feel, and games for somebody's own taste. No accounts and no prices: nothing may depend on signing in.
- **A taste belongs to the person.** What they say about games stays in their browser, and Goodplay neither stores nor logs it. They can save it as a file, open that file elsewhere, correct what was learned and forget everything. How well a game fits them is said in words, so that nobody takes it for the score.

Terms to use the same way everywhere:

- **Score:** Goodplay's combined number, 0 to 100. Never "rating".
- **Critics:** the IGDB critic average. **Players:** the IGDB player rating and the Steam review totals.
- **Too few votes:** some votes exist, but not enough for a score. **No score yet:** there are no votes.

## Brand Commitments

- The name is Goodplay. GoodWatch is the sibling brand, and the two should look related without Goodplay being a recolored copy.
- Goodplay is a modern, polished, high-resolution website. Typefaces are well drawn and very readable, icons are crisp vectors, surfaces are clean. No pixel fonts, no dithered or checkered backgrounds, no stepped borders.
- **The look is a wall of covers.** The better a game's score, the bigger its cover. Cover art is the color of every page, and the interface around it stays dark and quiet. The user chose this over two other directions in December 2026. [`docs/look.md`](docs/look.md) has its rules.
- [pixelfx](https://github.com/patch-gg/pixelfx) effects are the only pixel element: a few short accents at moments that matter, such as a score landing or an empty result. They use the interface's own colors, light and timing, so they feel like part of it.
- Motion follows the principles in [emilkowalski/skills](https://github.com/emilkowalski/skills). They decide whether something moves, how long and how often.
- The interface is in English.

## Evidence on Hand

- `docs/research/game-data-sources.md`: sources, terms, limits.
- There are no users, testimonials, press or usage numbers yet. Don't invent them. Scores in mockups are examples and have to say so.

## Product Principles

1. **A choice beats a catalog.** Every page moves the person toward one game. A longer list is not a better answer.
2. **The score shows its work.** The number never appears on a game page without its sources and their counts. When critics and players disagree, that is worth seeing, so don't average it away.
3. **Not knowing is a fine answer.** Too few votes, no score yet, no cover and not on Steam are said plainly and look intended. A guess is never dressed up as a score.
4. **Every suggestion has a reason.** A similar game says what it shares with this one. A game for somebody names the games they loved that speak for it, and what may put them off.
5. **Small games get the same shelf.** An old, odd or unknown game gets the same page and the same care as a blockbuster.

## What it must not become

- **A store.** No prices, deals, countdowns or "buy now". Links out go to reviews and sources.
- **A news site or a review site.** Goodplay writes no verdicts of its own and copies nobody else's.
- **A hype machine.** No trending badges, "must play" shouting or pre-order pushing. A game that isn't out has no score.
- **A gamer costume, or a site that could sell anything.** Goodplay should feel made by and for people who play. That comes from the game art and from how today's games handle depth, light, materials, focus and reward. It stays modern, high-resolution and very readable: no low-res retro look, no hard-to-read type, no stock neon on black, no controller icons as decoration, no achievement language. It still welcomes people who would never call themselves gamers. The opposite failure is just as bad: a page that reads like a magazine, or one that is ordinary and has no identity.
- **A backlog manager.** What somebody says about a game is there to find the next one. "Want to play" is a short list to choose from, without progress, hours or dates.

## Accessibility & Inclusion

- WCAG 2.2 AA for contrast, keyboard use and touch targets.
- A score, and the difference between critics and players, must be readable without telling colors apart.
- Moving elements stop when the person's system asks for less motion.

## Still open

- How many votes are enough for a score, and how exactly the sources are combined.
- Whether and when accounts come. What a browser keeps today has a version and the time of each verdict, so that an account could take it over.
