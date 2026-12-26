import type { Database } from "../../core/db/client.ts";

// Temporary estimates until the catalog has a minimum and a comfortable setup.
export interface Computer { graphics: number; processor: number; memory: number }
export interface Part { name: string; step: number; kind: "desktop" | "integrated" | "laptop"; aliases: string[] }
export type Verdict = "well" | "enough" | "short" | null;
interface Needs { just: Computer; comfortable: Computer }

function parts(prefix: string, rows: string[], kind: Part["kind"] = "desktop"): Part[] {
  return rows.flatMap((row, i) => row ? row.split(", ").map((model) => ({ name: prefix + " " + model, step: i + 1, kind, aliases: [model] })) : []);
}

const apple = parts("Apple", ["", "M1", "M2, M2 Pro, M3", "M2 Max, M4"], "integrated");
export const graphicsCards = [
  ...parts("NVIDIA GeForce RTX", ["", "", "3050", "2060, 2070, 2080, 3060, 3060 Ti, 3070", "3080, 3090, 4050 Laptop, 4060, 4060 Ti, 4070, 4070 SUPER", "4070 Ti, 4080, 4090, 5080, 5090"]),
  ...parts("NVIDIA GeForce GTX", ["", "960, 1050, 1050 Ti", "1060, 1070, 1080, 1650, 1660, 1660 Ti"]),
  ...parts("NVIDIA GeForce GTX", ["", "1060 Laptop", "1650 Laptop"], "laptop"),
  ...parts("AMD Radeon RX", ["", "560", "580, 590", "5500 XT, 5600 XT, 5700 XT, 6400, 6500 XT, 6600", "6700 XT, 6800, 6900 XT, 7600, 7800 XT"]),
  ...parts("Intel", ["HD Graphics 4000, UHD Graphics 620, UHD Graphics 630", "Iris Plus, Iris Xe, Iris Xe 80EU, Iris Xe 96EU"], "integrated"),
  ...apple,
];
export const processors = [
  ...parts("Intel Core", ["i3-2100, i5-5200U", "i5-8265U, i7-6700, i7-7700", "i5-8400, i7-8700, i5-10300H, i5-1135G7, i7-1165G7", "i5-12400, i7-12700, i9-12900K, i5-13600K, i7-13700K, i9-13900K, i9-14900K"]),
  ...parts("AMD Ryzen", ["", "3 1200", "5 2600, 5 3600, 5 3600X, 7 3700X", "5 5600, 7 5700X, 7 5800X3D, 5 7600, 5 7600X, 7 7700X, 7 7800X3D, 9 7900X, 9 7950X, 7 9800X3D"]),
  ...apple,
];
export const findPart = (list: Part[], name: string) => list.find((part) => part.name === name || part.aliases.includes(name)) ?? null;
function example(name: string, card: string, cpu: string, memory: number) {
  const graphics = findPart(graphicsCards, card);
  const processor = findPart(processors, cpu);
  if (!graphics || !processor) throw new Error("Missing preset part");
  return { name, graphics, processor, computer: { graphics: graphics.step, processor: processor.step, memory } };
}
export const presets = [
  example("Old laptop", "UHD Graphics 620", "i5-8265U", 4),
  example("Everyday computer", "Iris Xe", "i5-1135G7", 8),
  example("Gaming PC", "1660", "5 3600", 16),
  example("Strong gaming PC", "4070", "7 7800X3D", 32),
];
export function readComputer(value: unknown): Computer | null {
  const { graphics, processor, memory } = (value ?? {}) as Computer;
  if (!graphicsCards.some((p) => p.step === graphics) || !processors.some((p) => p.step === processor)) return null;
  return Number.isFinite(memory) && memory > 0 && memory <= 1024 ? { graphics, processor, memory } : null;
}

const floor = (graphics: number, processor: number, memory: number) => ({ graphics, processor, memory });
const estimates = new Map<string, Needs>([
  ["any", { just: floor(1, 1, 2), comfortable: floor(1, 1, 4) }],
  ["old_laptop", { just: floor(1, 1, 4), comfortable: floor(2, 2, 8) }],
  ["average", { just: floor(2, 2, 8), comfortable: floor(3, 3, 16) }],
  ["strong", { just: floor(4, 3, 16), comfortable: floor(5, 4, 24) }],
]);
export function compareNeeds(need: Needs | undefined, pc: Computer): Verdict {
  if (!need) return null;
  const fits = (n: Computer) => pc.graphics >= n.graphics && pc.processor >= n.processor && pc.memory >= n.memory;
  return fits(need.comfortable) ? "well" : fits(need.just) ? "enough" : "short";
}

const known = new WeakMap<Database, ReadonlyMap<number, Needs>>();
export async function readNeeds(sql: Database): Promise<ReadonlyMap<number, Needs>> {
  const cached = known.get(sql);
  if (cached) return cached;
  const rows = await sql<{id: number; level: string}[]>`
    select distinct on (f.game_id) f.game_id as id, f.traits->'asks.computer'->>0 as level
    from fingerprints f join catalog c using(game_id)
    where 6 = any(c.platform_ids) order by f.game_id, f.calculated_at desc`;
  const result = new Map<number, Needs>();
  for (const { id, level } of rows) {
    const need = estimates.get(level);
    if (need) result.set(id, need);
  }
  known.set(sql, result);
  return result;
}
