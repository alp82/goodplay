# A wall of covers, and why each game hangs there

**Copy from:** the similar games in [`app/routes/game.tsx`](../../app/routes/game.tsx), where the page chooses the games and each says why. [`app/routes/charts.tsx`](../../app/routes/charts.tsx) is the wall for a list that somebody asked for.

## Steps

1. **Get the games as `GameCard`s**, with `cardColumns` from [`core/catalog/search.ts`](../../core/catalog/search.ts). What is special about each one, such as a reason, comes along as a field. *Done when* a test in `test/` names the games and their order.
2. **Hang them with `<Wall>`** ([`wall.tsx`](../../app/components/wall.tsx) explains every prop). Four to decide on:
   - `name`: its own on every page. "Back" finds the cover by it
   - `inOrder`: only when somebody asked for this order. Otherwise a game may move a little for a wall without gaps
   - `first`: only for the wall on the first screen. Its covers load at once
   - `isShut`: only where a cover can be hidden, because it gives a story away. Such a cover has no signs in its corners
3. **Where the page chooses the games, choose how many.** `fillWall` in [`layout.ts`](../../app/wall/layout.ts) ends the list where the last row is full. Ask for a few more than have to hang. It may also skip one near the end. In a ranking nothing may be missing, so set `keep` to all of them. *Done when* the lower edge is straight on a computer.
4. **Say why in one line**, as `note`. It is about the game and not about how it was found: "Melancholy, like Silent Hill 2". It has to work in two lines under the smallest cover, so give small covers a shorter one. *Done when* a test reads the reason of a known game.
5. **Test the words** beside the function that writes them, not through the page.

## The rules of every wall

- **A big cover means a high score**, on every wall. What fits best comes first, and never bigger. `sizeOf` is only for lists where all covers are as big.
- **Nobody has scored these games yet?** Then all covers are equal by themselves. `sizeOf={() => 2}` makes them larger, six in a row on a computer, as in "Want to play". Take the same for every wall of the page.
- **Where the page chooses the games**, none hangs twice, no two editions of one hang together, and at most two or three are of one series. A list that somebody asked for has them all.
- **A reason is short, true and worth reading.** No reason is better than "both are games with a story". `note` may give nothing.
- **Order never depends on chance.** End every `order by` with `c.game_id`.

## Check

`npx vitest run test/wall.test.ts` and the page's own test. Then look at it with 3 games, with 24, and with names in Japanese.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| The size of a cover meant "fits you" on one wall and "high score" on all others | One look, one meaning | By eye |
| Covers changed their place and width when one point changed | Give the wall for one side the columns of the one for both: `forBoth` | wall |
| One long reason made all rows of the wall higher | `noteLines`, and a shorter note for small covers | By eye |
| Small covers with a reason below them made a phone's page wider | Look at 390 points after every change to `.caption` | By eye |
| Type sizes changed in the styles and not in `caption.ts`, so words were cut | Change both. The server has to know the height before the browser does | By eye |
| A game hung in two lists of one page | Take out of the second list what is in the first | The page's test, if you write it |
| Gaps in the last row, as if games hadn't loaded | `fillWall` | wall |
