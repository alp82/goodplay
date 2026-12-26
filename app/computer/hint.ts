import type { Verdict } from "./data.ts";
export const words = (hint: Verdict) => hint === "well" ? "Should run well" : hint === "enough" ? "Just about" : hint === "short" ? "Probably too demanding" : "Not sure";
