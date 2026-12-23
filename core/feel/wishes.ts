import { HIGHEST_SCORE } from "../fingerprint/definition.ts";

/** One thing that was asked for. */
export interface Wish {
  column: number;
  turn: "more" | "less";
  /** How much of it the start games have, or null without any. */
  before: number | null;
}

/** From this score on it is one of the main things in a game. */
const PLENTY = 7;
/** How far a wish is granted with plenty of it. The rest is for even more. */
const WITH_PLENTY = 0.85;
/** A change that one notices, in points of a score. */
const STEP = 3;
/** How far a wish for a change is granted when nothing changes. */
const UNCHANGED = 0.35;

/** How far a score grants a wish, from 0 to 1. With start games, half of it is about the change from there. */
export function granted({ turn, before }: Wish, score: number): number {
  const itself = turn === "more" ? enough(score) : (1 - score / HIGHEST_SCORE) ** 1.5;
  if (before === null) return itself;
  const change = turn === "more" ? changed(score, before) : changed(HIGHEST_SCORE - score, HIGHEST_SCORE - before);
  return (itself + change) / 2;
}

function enough(score: number): number {
  if (score < PLENTY) return WITH_PLENTY * (score / PLENTY) ** 1.5;
  return WITH_PLENTY + (1 - WITH_PLENTY) * ((score - PLENTY) / (HIGHEST_SCORE - PLENTY));
}

function changed(score: number, before: number): number {
  if (score <= before) return before === 0 ? UNCHANGED : (UNCHANGED * score) / before;
  return UNCHANGED + (1 - UNCHANGED) * Math.min(1, (score - before) / Math.min(STEP, HIGHEST_SCORE - before));
}
