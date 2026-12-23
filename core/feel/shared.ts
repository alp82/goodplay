import { pickTelling } from "./correlation.ts";
import type { Feel } from "./memory.ts";
import { traitOf } from "./weights.ts";

/** A shared aspect is only worth naming when both games have a good deal of it. */
const WORTH_NAMING = 5;
/** Of the many choices that two games share, one is a nice detail and more are trivia. Most traits have nothing but trivia. */
const MOST_CHOICES = 1;
export const NAMED_CHOICES = new Set([
  "kind.names", "world.places", "world.periods", "story.kind_of_story", "lead.role", "make.in_charge_of", "play.sports", "theme.subjects",
]);
/** Below their group these labels are clear, and alone nobody knows what is flat, reduced or handmade. */
const UNCLEAR = new Set(["view.flat", "look.minimal", "look.handmade"]);
const LOOKED_AT = 30;

/**
 * The few aspects that make a game more like the start games than any other
 * game is, by column. No two of them say nearly the same.
 */
export function tellShared({ prints, likeness }: Feel, starts: number[], row: number, options: { count: number; said?: number[]; without?: number[] }): number[] {
  const { count, said = [], without = [] } = options;
  const weights = new Map<number, number>();
  for (const start of starts) {
    for (const { column, weight } of likeness.shared(start, row)) {
      const least = Math.min(prints.value(start, column)!, prints.value(row, column)!);
      if (least >= WORTH_NAMING && !without.includes(column)) weights.set(column, (weights.get(column) ?? 0) + weight);
    }
  }
  const isNamed = (column: number) => {
    const { kind, address } = prints.aspects[column]!;
    return kind === "choice" ? NAMED_CHOICES.has(traitOf(address)) : !UNCLEAR.has(address);
  };
  const candidates = [...weights].flatMap(([column, weight]) => (isNamed(column) ? [{ column, weight }] : [])).toSorted((a, b) => b.weight - a.weight).slice(0, LOOKED_AT);
  const isChoice = ({ column }: { column: number }) => prints.aspects[column]!.kind !== "score";
  const picked = pickTelling(prints, candidates, { count, perGroup: 1, said });
  if (picked.filter(isChoice).length <= MOST_CHOICES) return picked.map(({ column }) => column);
  const choice = picked.find(isChoice)!;
  return pickTelling(prints, candidates.filter((one) => one === choice || !isChoice(one)), { count, perGroup: 1, said }).map(({ column }) => column);
}
