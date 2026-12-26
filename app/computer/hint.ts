import type { Verdict } from "../../core/computer/index.ts";
export const words = (hint: Verdict) => hint === "well" ? "Should run well" : hint === "enough" ? "Just about" : hint === "short" ? "Probably too demanding" : null;
