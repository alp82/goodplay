# Something that moves, and pixel effects

**Copy from:** `.own-sign` and `said` in [`app/corners/corners.css`](../../app/corners/corners.css) for something small that answers a press, and `.corners-clip` in [the open menu](../../app/corners/open.css) for a row that unfolds without `width` or `clip-path`. [`regrow.ts`](../../app/wall/regrow.ts) for things that go from place to place. The table [Motion](../look.md#motion) has every moment that moves today.

## When something may move

- **It answers a person**, or a score lands. The [Gameplay illustration](../../app/atlas/entrance.tsx) is the exception. It changes only while the section is in view, has a pause button, and stands still with reduced motion.
- **It says where something went:** a cover flies to its page, a loved game to the others.
- **Nobody waits for it.** The next press works while it is still moving.

## Steps

1. **Look for the moment in the table.** If a similar one exists, use its time and its curve.
2. **Move only `transform`, `translate`, `scale`, `rotate` and `opacity`.** The browser needn't lay out the page again for those.
3. **Take a curve that exists:** `--ease-out` for what comes, `--ease-in-out` for what goes from place to place. In a script they are in [`motion.ts`](../../app/wall/motion.ts). A press answers in 140 ms, something small comes in 160 to 260, something that crosses the page takes 420 to 460.
4. **Do what the keyboard does at once.** `noteHand` says whether a mouse or a finger was used.
5. **Write the version without motion** into the block `prefers-reduced-motion: reduce` at the end of the same style file: a fade, or nothing. *Done when* the page still makes sense with it.
6. **Look at it slowly**, at a tenth of the speed in the browser's tools, and once on a phone. *Done when* two texts are never readable on top of each other, and pressing twice doesn't jump.
7. **Add a row** to the table in `look.md`.

## A pixel effect

There are four: `burst`, `impact`, `ghost` and `love`. Use one of them through `<Pixels>` before you make a fifth. A new one has to be small, short, at a moment that matters, and in the colors of the ring or in pink.

1. Take an effect from pixelfx, and add it to `sheets` in [`draw.mjs`](../../app/fx/draw.mjs), which says how to run it. One of our own lies beside it, like `heart-burst.js`.
2. Add it to `<Pixels>` and to the styles. Whatever comes from pixelfx is credited in [`NOTICE.md`](../../app/fx/NOTICE.md).
3. *Done when* it is under 30 kB, and still or away with "reduce motion".

Text, controls, frames and covers are never pixels. No pixel fonts.

## A sign for a group on the planet of words

1. Write `app/word-planet/effects/signs/drawn/<name>.js`. Copy one of its neighbors: `area` and `groups` say to whom it belongs, and it draws what it does while it comes, stays, goes and rushes past. Red, green and blue are how much of the area's first color, its second one and white there is.
2. `npm run signs -- <checkout of pixelfx> <name>` draws the sheet and writes it into `sheets.json`.
3. *Done when* `npx vitest run test/planet-effects.test.ts` is green, the sheet is under 30 kB, and you have seen it on the page: large, on a phone, and while the wheel runs.

## Check

`npx vitest run test/numbers.test.ts test/wall.test.ts`. Everything else here is judged **by eye**.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| A large picture behind the page cost frames while a cover flew | Let the flight end first, or use a smaller picture | By eye, in the browser's recording |
| The words of a cover lay over another one on the way | Hide them until it has landed | By eye |
| Menus placed by CSS stayed invisible in Safari 26 | Place them by script | By eye, in Safari |
| Arrow keys on a list started the same flight again and again | Wait until the keys rest, and don't move | By eye |
| In Firefox a link opened with Enter looks like one opened with the mouse | Listen to what was pressed | By eye |
| Something important showed only when the pointer was over it | A phone has no pointer | By eye, on a phone |
