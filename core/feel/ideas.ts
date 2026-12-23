import type { FoundAspect } from "./words.ts";
import type { Feel } from "./memory.ts";

/** An aspect that is worth asking for next. */
export interface FeelIdea extends FoundAspect {
  /** Which way it leads somewhere new from here. The other one is no mistake. */
  turn: FoundAspect["turn"];
}

/** How readily people ask for something of this group, from 0 to 1. Other groups count in full. */
const READINESS: Record<string, number> = {
  any: 0.8,
  fight: 0.8, move: 0.8, think: 0.9, make: 0.8, people: 0.8, play: 0.6, survive: 0.6, controls: 0.4, challenge: 0.9,
  growth: 0.4, shape: 0.5, freedom: 0.5, together: 0.8, view: 0.3, asks: 0.4, warnings: 0, story: 0.8, lead: 0.4,
  theme: 0.6, world: 0.7, look: 0.6, sound: 0.4,
};
/** Most choices are too special to be offered to somebody who didn't type them. These traits have some that aren't. */
const OFFERED_CHOICES = new Set(["world.places", "world.periods", "world.beings", "kind.names", "look.technique", "shape.sitting"]);
/** Whoever cares about these looks for them, mostly to avoid them. */
const NOT_OFFERED = new Set(["any.animals_hurt", "any.self_harm", "any.paid_luck", "any.spiders", "any.mental_health", "any.insects"]);
/** A choice has to divide the games better than a score does. */
const CHOICE = 0.5;
const PER_GROUP = 2;
const CLEARLY_THERE = 6;
const HARDLY_THERE = 2;
/** Of the results only the best are looked at. */
const LOOKED_AT = 100;

/**
 * What to ask for next. Good ideas divide the games at hand: some have a lot
 * of it and others nothing. No two of them say nearly the same, and nothing is
 * offered that was asked for already. With start games, what these have a lot
 * of can also be turned down.
 */
export function ideasFor(feel: Feel, rows: number[], options: { starts: number[]; asked: number[]; count: number }): FeelIdea[] {
  const { prints, games } = feel;
  const { starts, asked, count } = options;
  const looked = rows.slice(0, LOOKED_AT);
  if (looked.length === 0) return [];
  const columnOf = (column: number) => looked.map((row) => prints.value(row, column) ?? 0);
  const candidates = prints.aspects.flatMap((aspect, column) => {
    if (asked.includes(column) || NOT_OFFERED.has(aspect.address) || (aspect.kind === "choice" && !OFFERED_CHOICES.has(aspect.address.replace(/\.[^.]+$/, "")))) return [];
    const values = columnOf(column);
    const many = values.filter((value) => value >= CLEARLY_THERE).length / values.length;
    const few = values.filter((value) => value <= HARDLY_THERE).length / values.length;
    const own = starts.length === 0 ? 0 : starts.reduce((sum, row) => sum + (prints.value(row, column) ?? 0), 0) / starts.length;
    const readiness = (READINESS[aspect.group.key] ?? 1) * (aspect.kind === "score" ? 1 : CHOICE);
    const quality = Math.max(2 * Math.min(many, few), own >= CLEARLY_THERE ? own / 20 : 0) * readiness;
    return quality > 0 ? [{ aspect, column, values, quality, turn: own >= CLEARLY_THERE || (rows.length < prints.size && many > 0.5) ? "less" as const : "more" as const }] : [];
  });
  const chosen: typeof candidates = [];
  const before = asked.map(columnOf);
  while (chosen.length < count) {
    let best: (typeof candidates)[number] | null = null;
    for (const candidate of candidates) {
      if (chosen.filter(({ aspect }) => aspect.group.key === candidate.aspect.group.key).length >= PER_GROUP) candidate.quality = 0;
      // Somebody who starts from a game they like mostly wants something added.
      if (candidate.turn === "less" && chosen.filter(({ turn }) => turn === "less").length >= count / 2) candidate.quality = 0;
      if (candidate.quality > (best?.quality ?? 0)) best = candidate;
    }
    if (!best) break;
    const taken = best;
    chosen.push(taken);
    taken.quality = 0;
    const said = chosen.length === 1 ? [...before, taken.values] : [taken.values];
    for (const candidate of candidates) {
      for (const values of said) candidate.quality *= 1 - Math.abs(correlation(values, candidate.values));
    }
  }
  return chosen.map(({ aspect, column, turn }) => ({ ...aspect, games: games[column]!, matched: null, turn }));
}

/** From -1 to 1. 0 when one of them is the same everywhere. */
function correlation(a: number[], b: number[]): number {
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const [meanA, meanB] = [mean(a), mean(b)];
  let both = 0;
  let onlyA = 0;
  let onlyB = 0;
  for (let index = 0; index < a.length; index += 1) {
    const [x, y] = [a[index]! - meanA, b[index]! - meanB];
    both += x * y;
    onlyA += x * x;
    onlyB += y * y;
  }
  return onlyA > 0 && onlyB > 0 ? both / Math.sqrt(onlyA * onlyB) : 0;
}
