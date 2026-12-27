import type { Verdict } from "../../core/computer/index.ts";
import { hints } from "../texts/computer.ts";
export const words = (hint: Verdict) => (hint === "well" || hint === "enough" || hint === "short" ? hints[hint] : null);
