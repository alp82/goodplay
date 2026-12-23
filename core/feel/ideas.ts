import type { Aspect } from "./aspects.ts";
import { pickTelling } from "./correlation.ts";
import { PLENTY } from "./fingerprints.ts";
import type { Feel } from "./memory.ts";
import { traitOf } from "./weights.ts";
import type { FoundAspect } from "./words.ts";

/** An aspect that is worth asking for next. */
export interface FeelIdea extends FoundAspect {
  /** Which way it leads somewhere new from here. The other one is no mistake. */
  turn: FoundAspect["turn"];
}

/** How readily people ask for something of this group, from 0 to 1. Other groups count in full. */
const READINESS: Record<string, number> = {
  any: 0.7,
  fight: 0.8, move: 0.8, think: 0.9, make: 0.8, people: 0.8, play: 0.6, survive: 0.6, controls: 0.4, challenge: 0.9,
  growth: 0.4, shape: 0.5, freedom: 0.5, together: 0.8, view: 0.3, asks: 0.4, warnings: 0, story: 0.8, lead: 0.4,
  theme: 0.6, world: 0.7, look: 0.6, sound: 0.4,
};
/** Most choices are too special to be offered to somebody who didn't type them. These traits have some that aren't. */
export const OFFERED_CHOICES = new Set(["world.places", "world.periods", "world.beings", "kind.names", "look.technique", "shape.sitting"]);
/** Whoever cares about these looks for them, mostly to avoid them. */
const NOT_OFFERED = new Set(["any.animals_hurt", "any.self_harm", "any.paid_luck", "any.spiders", "any.mental_health", "any.insects"]);
/** A choice has to divide the games better than a score does. */
const CHOICE = 0.5;
const PER_GROUP = 2;
const HARDLY_THERE = 2;
/** At most this share of the ideas turns something down. Whoever starts from a game they like mostly wants something added. */
const MOST_LESS = 0.375;
/** Of the results only the best are looked at. */
const LOOKED_AT = 100;

/**
 * What to ask for next. Good ideas divide the games at hand: some have a lot
 * of it and others nothing. No two of them say nearly the same, and nothing is
 * offered that was asked for already. With start games, what these have a lot
 * of can also be turned down.
 */
export function ideasFor(feel: Feel, rows: number[], options: { starts: number[]; asked: number[]; count: number }): FeelIdea[] {
  const { prints, common, likeness } = feel;
  const { starts, asked, count } = options;
  const looked = rows.slice(0, LOOKED_AT);
  if (looked.length === 0) return [];
  const readiness = ({ group, kind }: Aspect) => (READINESS[group.key] ?? 1) * (kind === "score" ? 1 : CHOICE);
  const dividing: Candidate[] = [];
  const defining: Candidate[] = [];
  prints.aspects.forEach((aspect, column) => {
    if (asked.includes(column) || NOT_OFFERED.has(aspect.address) || (aspect.kind === "choice" && !OFFERED_CHOICES.has(traitOf(aspect.address)))) return;
    const own = starts.map((row) => prints.value(row, column) ?? 0);
    if (own.some((value) => value >= PLENTY)) {
      const weight = own.reduce((sum, _, index) => sum + likeness.standsOut(starts[index]!, column), 0) * readiness(aspect);
      if (aspect.kind === "score") defining.push({ column, weight, turn: "less" });
      return;
    }
    let many = 0;
    let few = 0;
    for (const row of looked) {
      const value = prints.value(row, column) ?? 0;
      if (value >= PLENTY) many += 1;
      else if (value <= HARDLY_THERE) few += 1;
    }
    // When most of them have it anyway, only the way down leads somewhere new. The start itself has no such way.
    const isUsual = many > few && asked.length + starts.length > 0;
    if (isUsual && aspect.kind === "choice") return;
    dividing.push({ column, weight: Math.min(many, few) * readiness(aspect), turn: isUsual ? "less" : "more" });
  });
  const down = pickTelling(prints, defining, { count: Math.floor(count * MOST_LESS), perGroup: 1, said: asked });
  const others = pickTelling(prints, dividing, { count: count - down.length, perGroup: PER_GROUP, said: [...asked, ...down.map(({ column }) => column)] });
  return [...others, ...down].map(({ column, turn }) => ({ ...prints.aspects[column]!, games: common.games[column]!, matched: null, turn }));
}

interface Candidate {
  column: number;
  weight: number;
  turn: FeelIdea["turn"];
}
