import { steps } from "./scale.ts";

export { steps, SCALE } from "./scale.ts";
export { graphicsCards, processors, presets, findPart, type Part } from "./parts.ts";

/** Only these numbers cross the boundary from a visitor's device. */
export interface Computer {
  graphics: number;
  processor: number;
  memory: number;
}

export type Requirement = { [K in keyof Computer]: number | null };
export interface Needs {
  just: Requirement;
  comfortable: Requirement;
  ssd: boolean | null;
  vr: boolean | null;
  knows: "well" | "partly" | "barely";
}
export type Verdict = "well" | "enough" | "short" | null;

const isStep = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= steps.length;

/** Drop names and other fields. This is separate from the shareable catalog query. */
export function readComputer(value: unknown): Computer | null {
  if (!value || typeof value !== "object") return null;
  const { graphics, processor, memory } = value as Partial<Computer>;
  return isStep(graphics) && isStep(processor) && typeof memory === "number" && Number.isFinite(memory) && memory > 0 && memory <= 1024
    ? { graphics, processor, memory }
    : null;
}

function meets(pc: Computer, need: Requirement) {
  const { graphics, processor, memory } = need;
  if ((graphics !== null && graphics > pc.graphics) || (processor !== null && processor > pc.processor) || (memory !== null && memory > pc.memory))
    return false;
  return graphics !== null && processor !== null && memory !== null ? true : null;
}

/** SSD and headset are separate cautions. Neither can be inferred from these three numbers. */
export function compareNeeds(needs: Needs | null | undefined, computer: Computer): Verdict {
  if (!needs || needs.knows === "barely" || !readComputer(computer)) return null;
  const minimum = meets(computer, needs.just);
  if (minimum === false) return "short";
  if (meets(computer, needs.comfortable)) return "well";
  return minimum ? "enough" : null;
}
export { readNeeds } from "./read.ts";
