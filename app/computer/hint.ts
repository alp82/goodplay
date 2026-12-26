import type { Hint } from "./stand-in.ts";
export const words = (hint: Hint) => hint === "well" ? "Should run well" : hint === "enough" ? "Just about" : hint === "short" ? "Probably too demanding" : "Not sure";
