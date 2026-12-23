import { type Proof, proveLikeness } from "../core/feel/proof.ts";
import { run } from "./run.ts";

const percent = (share: number) => `${Math.round(100 * share)}%`;

await run(async ({ sql, log }) => {
  const proof = await proveLikeness(sql);
  if (!proof) throw new Error("There are no fingerprints yet. `npm run fingerprint` shows how to get some.");
  for (const line of describe(proof)) log(line);
});

function describe({ games, series, neighbours, sense, lost }: Proof): string[] {
  return [
    `${games} games with a fingerprint`,
    `Series, which likeness knows nothing about: of ${series.asked} games, ${percent(series.first)} have another of their series in first place and ${percent(series.amongTen)} among the first ten. Order ${series.order.toFixed(3)}`,
    `IGDB's similar games, without those of the same series or franchise: ${neighbours.asked} games. Order ${neighbours.order.toFixed(3)}`,
    `Common sense: ${percent(sense.right)} of ${sense.asked} comparisons are right`,
    ...sense.wrong.map(({ game, near, far }) => `  Wrong: ${game} should be more like ${near} than like ${far}`),
    "Order is how often a game that belongs comes before one that doesn't. 0.5 is a coin toss and 1 is perfect.",
    ...(lost.length > 0 ? [`The code in core/feel names ${lost.length} addresses that the list doesn't have: ${lost.join(", ")}`] : []),
  ];
}
