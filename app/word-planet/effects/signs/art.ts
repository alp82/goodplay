import type { Place } from "../../groups.ts";
import list from "./sheets.json";

/** What a sign does: it comes, stays and goes. */
export type Part = "come" | "stay" | "go";
/** One sheet as `draw.mjs` made it: how large a picture is, where its foot lies on it, from which step to which one each part goes, and which picture a step shows. */
export interface Sheet {
  area: Place;
  groups: string[];
  w: number;
  h: number;
  x: number;
  y: number;
  cols: number;
  fps: number;
  parts: Record<Part, readonly [first: number, last: number]>;
  order: number[];
}
export const SHEETS = list as unknown as Record<string, Sheet>;
export const FILES = import.meta.glob<string>("./*.webp", { eager: true, query: "?url&no-inline", import: "default" });
