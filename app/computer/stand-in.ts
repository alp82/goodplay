// Prototype only. Replace this file with the real parts, quick choices and answer.
import type { Fingerprints } from "../../core/feel/memory.ts";

export type Hint = "well" | "enough" | "short" | null;
export const fields = ["Graphics card", "Processor", "Memory"];
const parts = [
  [
    ["Intel HD 4000", "Intel UHD 620", "GeForce GT 730"],
    ["Intel Iris Xe", "Intel Iris Plus", "GeForce GTX 960", "GeForce GTX 1050 Ti", "Apple M1"],
    ["GeForce GTX 1060 6 GB", "GeForce GTX 1060 3 GB", "Radeon RX 580", "GeForce GTX 1650", "Apple M2"],
    ["GeForce RTX 2060", "GeForce GTX 1080", "Apple M2 Pro", "Apple M3"],
    ["GeForce RTX 3060", "Radeon RX 6600", "Apple M2 Max", "Apple M4"],
    ["GeForce RTX 4070", "GeForce RTX 4080", "Radeon RX 7800 XT"],
    ["GeForce RTX 4090", "GeForce RTX 5090", "Radeon RX 7900 XTX"],
  ],
  [
    ["Intel Core i5-5200U", "Intel Core i3-2100"],
    ["Intel Core i5-8265U", "Ryzen 3 1200"],
    ["Intel Core i5-8400", "Intel Core i7-6700"],
    ["Ryzen 5 3600", "Intel Core i7-8700", "Apple M1"],
    ["Ryzen 5 5600", "Intel Core i5-12400", "Apple M2", "Apple M3"],
    ["Ryzen 5 7600", "Intel Core i5-13600K", "Apple M2 Pro", "Apple M2 Max", "Apple M4"],
    ["Ryzen 7 7800X3D", "Intel Core i9-14900K"],
  ],
  [["4 GB"], ["8 GB"], ["12 GB"], ["16 GB"], ["24 GB"], ["32 GB"], ["48 GB", "64 GB", "96 GB", "128 GB"]],
];
export const choices = (field: number) => parts[field]!.flat();
export const quick = [
  { name: "Old laptop", parts: ["Intel HD 4000", "Intel Core i5-5200U", "4 GB"] },
  { name: "Everyday computer", parts: ["Intel Iris Xe", "Intel Core i5-8265U", "8 GB"] },
  { name: "Gaming PC", parts: ["GeForce RTX 3060", "Ryzen 5 5600", "16 GB"] },
  { name: "Strong gaming PC", parts: ["GeForce RTX 4070", "Ryzen 7 7800X3D", "32 GB"] },
];
export const steps = (names: string[]) => parts.map((groups, i) => groups.findIndex((group) => group.includes(names[i]!)));
export function valid(values: unknown): values is number[] {
  return Array.isArray(values) && values.length === parts.length && values.every((n, i) => Number.isInteger(n) && !!parts[i]![n]);
}

// A single trait can only give a rough floor. An absent choice has no answer.
const needs = [
  ["any", [0, 0, 0]],
  ["old_laptop", [1, 0, 1]],
  ["average", [2, 2, 2]],
  ["strong", [4, 3, 3]],
] as const;
export function answers(prints: Fingerprints | undefined, machine: number[]) {
  const columns = needs.map(([key, minimum]) => ({ column: prints?.column.get("asks.computer." + key), minimum }));
  return (id: number): Hint => {
    const row = prints?.row.get(id);
    if (!prints || row === undefined) return null;
    const need = columns.find(({ column }) => column !== undefined && prints.value(row, column));
    if (!need) return null;
    const margin = Math.min(...need.minimum.map((n, i) => machine[i]! - n));
    return margin < 0 ? "short" : margin === 0 ? "enough" : "well";
  };
}
