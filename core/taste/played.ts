import type { Verdict } from "./verdicts.ts";

/** Whether somebody has played a game. This is the only place that decides it, so another thing to say about a game is added here and nowhere else. */
export const isPlayed = (verdict: Verdict | undefined): boolean => verdict === "loved" || verdict === "fine" || verdict === "no";
