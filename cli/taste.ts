import { type Found, proveTaste, type TasteProof } from "../core/taste/proof.ts";
import { run } from "./run.ts";

const percent = (share: number) => `${Math.round(100 * share)}%`.padStart(4);
const WAYS: Record<keyof TasteProof["players"][number]["ways"], string> = {
  taste: "Their taste", wall: "The same as it hangs on the wall", likeness: "Most like the loved games", bestKnown: "Best known", bestScored: "Best scored", both: "Known and scored well",
};

await run(async ({ sql, log }) => {
  const proof = await proveTaste(sql);
  if (!proof) throw new Error("There are no fingerprints yet. `npm run fingerprint` shows how to get some.");
  for (const line of describe(proof)) log(line);
});

function describe({ games, players, leftOut, learning, kinds }: TasteProof): string[] {
  const line = (name: string, { first24, first100, order, overDisliked }: Found) => `  ${name.padEnd(34)} ${percent(first24)}  ${percent(first100)}  ${order.toFixed(3)}  ${percent(overDisliked)}`;
  const head = `  ${"".padEnd(34)}  24   100  order  over what wasn't for them`;
  return [
    `${games} games with a fingerprint. A quarter of each player's loved games was hidden, four times.`,
    ...players.flatMap(({ invented, ways, each }) => [
      `${invented === "blind" ? `${each.length} players that nobody looked at while the numbers were tuned. This is what counts` : `${each.length} players that the numbers were tuned with`}:`,
      head,
      ...Object.entries(WAYS).map(([way, name]) => line(name, ways[way as keyof typeof ways])),
      "  Each of them, and in brackets what the best scored games find:",
      ...each.map(({ key, taste, bestScored }) =>
        `    ${key.padEnd(32)} ${percent(taste.first100)} (${percent(bestScored.first100).trim()}) among the first 100, order ${taste.order.toFixed(3)} (${bestScored.order.toFixed(3)})`),
    ]),
    ...(leftOut.length > 0 ? [`Left out, because hardly any of their games have a fingerprint yet: ${leftOut.join(", ")}`] : []),
    "With only a few loved games, and nothing else said:",
    ...learning.map(({ loved, found }) => line(`${loved} loved`, found)),
    `Players with several tastes: ${kinds.with.toFixed(1)} kinds of games found on average, and ${percent(kinds.share).trim()} of them hang among the first 24.`,
    "24 and 100: the share of the hidden games among so many. Order: how often a hidden game comes before any other. 0.5 is a coin toss and 1 is perfect.",
  ];
}
