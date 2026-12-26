import { useSyncExternalStore } from "react";
import { askCatalog } from "../components/line/ask.ts";
import { quick, steps, valid } from "./stand-in.ts";

export interface Computer {
  kind: number;
  parts: string[];
}

const key = "goodplay.computer.prototype";
const listeners = /* @__PURE__ */ new Set<() => void>();
function load(): Computer | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? "null");
    if (quick[value?.kind] && Array.isArray(value.parts) && valid(steps(value.parts))) return value;
  } catch {
    // When storage is off the choice lasts until reload.
  }
  return null;
}
let current = import.meta.env.DEV && typeof window !== "undefined" ? load() : null;
function change(value: Computer | null) {
  current = value;
  for (const hear of listeners) hear();
}
if (import.meta.env.DEV && typeof window !== "undefined") window.addEventListener("storage", (e) => {
  if (!e.key || e.key === key) change(load());
});
export function choose(value: Computer | null) {
  change(value);
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch {
    // Still available in this tab.
  }
}
function subscribe(hear: () => void) {
  listeners.add(hear);
  return () => void listeners.delete(hear);
}
export const useComputer = import.meta.env.DEV ? function useChoice() { return useSyncExternalStore(subscribe, () => current, () => null); } : () => null;

export async function ask<T>(path: string, computer: Computer, signal: AbortSignal): Promise<T> {
  return askCatalog<T>("/computer" + path, {
    method: "POST", cache: "no-store", credentials: "omit", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(steps(computer.parts)),
  });
}
