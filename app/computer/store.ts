import { useSyncExternalStore } from "react";
import { askCatalog } from "../components/line/ask.ts";
import type { Choice } from "./parts.ts";

const key = "goodplay.computer";
const listeners = new Set<() => void>();
let current: Choice | null = null;
let revision = 0;

function change(value: Choice | null) {
  revision++;
  current = value;
  // See early.tsx.
  if (!value) delete document.documentElement.dataset.pc;
  for (const hear of listeners) hear();
}

async function load() {
  const before = ++revision;
  try {
    const saved = localStorage.getItem(key);
    const value = saved && (await import("./parts.ts")).readChoice(JSON.parse(saved));
    if (revision === before) change(value || null);
  } catch {
    // When storage is off the choice lasts until reload.
    if (!current) delete document.documentElement.dataset.pc;
  }
}
if (typeof window !== "undefined") {
  void load();
  window.addEventListener("storage", (e) => {
    if (!e.key || e.key === key) void load();
  });
}

export function choose(value: Choice | null) {
  change(value);
  try {
    if (value) localStorage.setItem(key, JSON.stringify({ kind: value.kind, parts: value.parts }));
    else localStorage.removeItem(key);
  } catch {
    // Still available in this tab.
  }
}
function subscribe(hear: () => void) {
  listeners.add(hear);
  return () => void listeners.delete(hear);
}
export const useComputer = () => useSyncExternalStore(subscribe, () => current, () => null);

export function ask<T>(path: string, choice: Choice, signal: AbortSignal): Promise<T> {
  const { graphics, processor, memory } = choice.computer;
  return askCatalog<T>("/computer" + path, {
    method: "POST", cache: "no-store", credentials: "omit", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ graphics, processor, memory }),
  });
}
